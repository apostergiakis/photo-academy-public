import { createStore, del, get, set, values } from 'idb-keyval'
import { spinBodySchema, type SpinBody } from '../domain/spin-body'

/** A spin saved on this device while offline, waiting for POST /api/spins. Tagged with the account that made it. */
export type QueuedSpin = { body: SpinBody; owner: string; queuedAt: number; attempts: number; nextAttemptAt?: number }

/** The storage seam: IndexedDB in the browser, a Map in tests. */
export type SpinQueueStore = {
  get(id: string): Promise<QueuedSpin | undefined>
  set(id: string, item: QueuedSpin): Promise<void>
  del(id: string): Promise<void>
  values(): Promise<QueuedSpin[]>
}

/** Fired on `window` after every write to the IndexedDB spin queue; `detail.kind` says what changed. */
export const SPIN_QUEUE_EVENT = 'pa-spin-queue-change'
export type SpinQueueChange = { kind: 'enqueued' | 'updated' | 'removed' }

export type SyncResult = 'idle' | 'stopped:offline' | 'stopped:unavailable' | 'stopped:unauthenticated' | 'stopped:rate_limited'

export const RATE_LIMIT_HOLD_MS = 10 * 60_000

/** Backoff after `attempts` failures: 5 s, doubling, capped at 5 minutes (own copy: contexts do not import each other's internals). */
export const nextDelay = (attempts: number): number => Math.min(5_000 * 2 ** attempts, 300_000)

/** A 4xx the server will never answer differently (not 401, 408 or 429, which can pass on a retry): the item is dropped. */
const isFinalRefusal = (status: number): boolean => status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429

const spinInit = (body: SpinBody): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
  redirect: 'manual', // proxy.ts 307s a signed-out POST to /login; following it would return a 200 login page
})

/**
 * Reads an answer to POST /api/spins as the route meant it. A redirect is a signed-out 401; a 2xx whose JSON has no string
 * `id` is not a save (a 502), because only the route answers `{ id }`. Everything else passes through untouched.
 */
async function verified(res: Response): Promise<Response> {
  if (res.type === 'opaqueredirect' || res.redirected) return new Response(null, { status: 401 })
  if (!res.ok) return res
  const saved = await res.clone().json().then((j: unknown) => typeof (j as { id?: unknown } | null)?.id === 'string', () => false)
  return saved ? res : new Response(null, { status: 502 })
}

/** One POST /api/spins, the same request the queue replays. */
export const postSpin = (body: SpinBody): Promise<Response> => fetch('/api/spins', spinInit(body)).then(verified)

/** The queue in IndexedDB (database `photo-academy-spins`). Browser only: call it from an effect or handler. */
export function idbSpinStore(): SpinQueueStore {
  const db = createStore('photo-academy-spins', 'queue')
  const changed = (kind: SpinQueueChange['kind']) => void window.dispatchEvent(new CustomEvent<SpinQueueChange>(SPIN_QUEUE_EVENT, { detail: { kind } }))
  return {
    get: (id) => get<QueuedSpin>(id, db),
    // Only a new key is "enqueued": a backoff write on an existing item must not make the flusher run again.
    set: async (id, item) => {
      const existed = (await get(id, db)) !== undefined
      await set(id, item, db)
      changed(existed ? 'updated' : 'enqueued')
    },
    del: async (id) => (await del(id, db), changed('removed')),
    values: () => values<QueuedSpin>(db),
  }
}

/**
 * Saves a spin body for a later sync. The body is parsed with the schema the route uses, so anything stored will pass
 * the server's validation; an invalid body throws and nothing is stored. Queuing the same id twice keeps one item.
 */
export async function enqueueSpin(store: SpinQueueStore, body: unknown, now: number): Promise<void> {
  const parsed = spinBodySchema.parse(body)
  if (await store.get(parsed.id)) return
  await store.set(parsed.id, { body: parsed, owner: parsed.owner, queuedAt: now, attempts: 0 })
}

/** This owner's items, oldest first. */
export async function pendingSpins(store: SpinQueueStore, owner: string): Promise<QueuedSpin[]> {
  return (await store.values()).filter((i) => i.owner === owner).sort((a, b) => a.queuedAt - b.queuedAt)
}

/**
 * Posts this owner's due spins one at a time, oldest first. 200 and the server's final refusals (any 4xx but 401, 408, 429) remove
 * the item; a missing connection, a 408 or a 5xx backs it off and stops (never dropped); 401 stops with the item unchanged; 429
 * holds it 10 minutes. Another owner's items are never read, sent or changed.
 */
export async function syncSpins(deps: {
  store: SpinQueueStore
  owner: string
  fetch: (url: string, init?: RequestInit) => Promise<Response>
  now: () => number
}): Promise<SyncResult> {
  const { store, owner } = deps
  const due = (await pendingSpins(store, owner)).filter((i) => (i.nextAttemptAt ?? 0) <= deps.now())
  for (const item of due) {
    const res = await deps
      .fetch('/api/spins', spinInit(item.body))
      .then(verified)
      .catch(() => null) // a thrown fetch (no network, a lost response) is transient
    if (res && (res.ok || isFinalRefusal(res.status))) {
      await store.del(item.body.id)
      continue
    }
    if (res?.status === 401) return 'stopped:unauthenticated'
    if (res?.status === 429) {
      await store.set(item.body.id, { ...item, nextAttemptAt: deps.now() + RATE_LIMIT_HOLD_MS })
      return 'stopped:rate_limited'
    }
    await store.set(item.body.id, { ...item, attempts: item.attempts + 1, nextAttemptAt: deps.now() + nextDelay(item.attempts) })
    return res ? 'stopped:unavailable' : 'stopped:offline'
  }
  return 'idle'
}
