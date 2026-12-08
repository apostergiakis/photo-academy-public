import { z } from 'zod'
import { exifSchema } from '../domain/exif'
import { idbStore, pending, type QueueItem, type QueueStore } from './queue'

/** Why a flush ended: `idle` means it did all it could; `stopped:*` means the rest waits for the user or the network. */
export type FlushResult = 'idle' | 'stopped:unauthenticated' | 'stopped:quota' | 'stopped:rate_limited' | 'stopped:unavailable' | 'stopped:offline'
export type FlushDeps = {
  store: QueueStore
  owner: string
  fetch: (url: string, init?: RequestInit) => Promise<Response>
  now: () => number
  /** Called once an item that lost its Board link (G9) has posted without it. */
  onBoardDropped?: (id: string) => void
  /** Runs `run` if no other tab is flushing; resolves undefined when another tab holds the lock. */
  withLock: (run: () => Promise<FlushResult>) => Promise<FlushResult | undefined>
  /** Ids of spins still waiting in the device's spin queue: a Shot linked to one is left alone until it syncs. Absent: none. */
  queuedSpinIds?: () => Promise<ReadonlySet<string>>
}

const SIGNED_URL_MS = 540_000 // signed PUTs live 10 minutes (ADR 0020); stop using them a minute early
export const RATE_LIMIT_HOLD_MS = 10 * 60_000
const MAX_PUT_REFUSALS = 3
const MAX_SPIN_PENDING = 3
const JSON_HEADERS = { 'content-type': 'application/json' }

const https = z.string().startsWith('https://')
const signResponse = z.object({ uploads: z.tuple([z.object({ shotId: z.uuid(), fullUrl: https, thumbUrl: https })]) })
const errorBody = z.object({ error: z.string() })

/** Backoff after `attempts` failures: 5 s, doubling, capped at 5 minutes. */
export const nextDelay = (attempts: number): number => Math.min(5_000 * 2 ** attempts, 300_000)

// A thrown fetch (no network, DNS, a lost response) is null: callers treat it as transient.
const send = (deps: FlushDeps, url: string, init: RequestInit) => deps.fetch(url, init).catch(() => null)
const isClientError = (res: Response) => res.status >= 400 && res.status < 500

// The item as it was before signing: no Shot id, no URLs. Backoff and refusal counters stay.
const unsigned = (i: QueueItem): QueueItem => ({
  id: i.id, owner: i.owner, createdAt: i.createdAt, full: i.full, thumb: i.thumb, exif: i.exif, links: i.links, isShared: i.isShared,
  ...(i.pairWith ? { pairWith: i.pairWith } : {}),
  state: 'processed', attempts: i.attempts, nextAttemptAt: i.nextAttemptAt, putRefused: i.putRefused, invalidObject: i.invalidObject, spinPending: i.spinPending,
})

/**
 * Takes one item as far as it will go: sign, PUT both blobs, confirm. Returns a stop result when the whole run must
 * end, undefined to carry on with the next item. Only status codes are ever stored; URLs are never logged.
 */
async function postItem(deps: FlushDeps, start: QueueItem): Promise<FlushResult | undefined> {
  const write = async (i: QueueItem) => (await deps.store.set(i.id, i), i)
  const fail = (i: QueueItem, error: string) => write({ ...i, state: 'failed', error, nextAttemptAt: undefined })
  const backoff = (i: QueueItem): QueueItem => ({ ...i, attempts: i.attempts + 1, nextAttemptAt: deps.now() + nextDelay(i.attempts) })
  const transient = async (i: QueueItem, offline: boolean): Promise<FlushResult> => (
    await write(backoff(i)), offline ? 'stopped:offline' : 'stopped:unavailable'
  )

  const exif = exifSchema.safeParse(start.exif) // a location key stored by mistake fails the item before anything is sent
  if (!exif.success) return void (await fail(start, 'invalid_exif'))

  let item = start
  let boardDropped = false
  for (;;) {
    switch (item.state) {
      case 'failed':
        return undefined

      case 'processed': {
        const res = await send(deps, '/api/uploads', {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ owner: deps.owner, items: [{ contentType: 'image/jpeg', fullBytes: item.full.size, thumbBytes: item.thumb.size }] }),
        })
        if (!res) return transient(item, true)
        if (res.status === 401 || res.status === 403) return 'stopped:unauthenticated'
        if (res.status === 409) return 'stopped:quota'
        if (res.status === 429) {
          await write({ ...item, nextAttemptAt: deps.now() + RATE_LIMIT_HOLD_MS })
          return 'stopped:rate_limited'
        }
        if (isClientError(res)) return void (await fail(item, `sign_${res.status}`))
        const body = res.ok ? signResponse.safeParse(await res.json().catch(() => null)) : null
        if (!body?.success) return transient(item, false)
        const [upload] = body.data.uploads
        item = await write({ ...item, ...upload, state: 'signed', expiresAt: deps.now() + SIGNED_URL_MS })
        continue
      }

      case 'signed': {
        const { fullUrl, thumbUrl } = item
        if (!fullUrl || !thumbUrl || deps.now() > (item.expiresAt ?? 0)) {
          item = unsigned(item) // expired or incomplete: sign again for a new Shot id, never reuse the old URL
          continue
        }
        const put = (url: string, blob: Blob) => send(deps, url, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: blob })
        const results = await Promise.all([put(fullUrl, item.full), put(thumbUrl, item.thumb)])
        if (results.every((r) => r?.ok)) {
          item = await write({ ...item, state: 'put', putRefused: undefined })
          continue
        }
        if (results.some((r) => r && isClientError(r))) {
          const refused = (item.putRefused ?? 0) + 1
          if (refused >= MAX_PUT_REFUSALS) return void (await fail(item, 'put_refused'))
          await write({ ...backoff(unsigned(item)), putRefused: refused })
          return undefined
        }
        return transient(item, results.some((r) => r === null))
      }

      case 'put': {
        if (!item.shotId) return void (await fail(item, 'invalid'))
        const res = await send(deps, '/api/uploads/confirm', {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ shotId: item.shotId, exif: exif.data, links: item.links, isShared: item.isShared ?? false, ...(item.pairWith ? { pairWith: item.pairWith } : {}) }),
        })
        if (!res) return transient(item, true)
        if (res.ok) {
          await deps.store.del(item.id)
          if (boardDropped) deps.onBoardDropped?.(item.id)
          return undefined
        }
        if (res.status === 401 || res.status === 403) return 'stopped:unauthenticated'
        if (res.status === 409) return 'stopped:quota'
        const code = errorBody.safeParse(await res.json().catch(() => null))
        if (res.status === 503 && code.success && code.data.error === 'spin_pending') {
          // The Shot's spin is not on the server yet (a spin sync is still ahead of it). Wait on this item only: the run
          // goes on, and it is not an outage.
          const waits = (item.spinPending ?? 0) + 1
          if (waits >= MAX_SPIN_PENDING) return void (await fail(item, 'spin_pending'))
          await write({ ...backoff(item), spinPending: waits })
          return undefined
        }
        if (!isClientError(res)) return transient(item, false)
        if (res.status === 422 && code.success && code.data.error === 'cell_invalid' && item.links.some((l) => 'cellId' in l)) {
          // The cell is not on the Board: post to the Board without it, once. The Shot stays on the Board, so this is not a G9 drop.
          item = await write({ ...item, links: item.links.map((l) => ('cellId' in l ? { boardId: l.boardId } : l)) })
          continue
        }
        if (res.status === 422 && code.success && code.data.error === 'board_closed' && item.links.some((l) => 'boardId' in l)) {
          // G9: the Board closed (or dropped the poster) while queued. Post to My shots without it, once: the stripped item has no Board link left to refuse.
          boardDropped = true
          item = await write({ ...item, links: item.links.filter((l) => !('boardId' in l)) })
          continue
        }
        if (res.status === 400 && code.success && code.data.error === 'invalid_object' && !item.invalidObject) {
          // The object did not verify: upload once more under a new Shot id, then give up.
          await write({ ...backoff(unsigned(item)), invalidObject: true })
          return undefined
        }
        return void (await fail(item, code.success ? code.data.error : `confirm_${res.status}`))
      }
    }
  }
}

/** One pass over this owner's due items, oldest first, one at a time, under the cross-tab lock. */
export async function flush(deps: FlushDeps): Promise<FlushResult> {
  const run = async (): Promise<FlushResult> => {
    const queuedSpins = (await deps.queuedSpinIds?.()) ?? new Set<string>()
    const waitsOnSpin = (i: QueueItem) => i.links.some((l) => 'spinId' in l && queuedSpins.has(l.spinId))
    const due = (await pending(deps.store, deps.owner)).filter((i) => i.state !== 'failed' && !waitsOnSpin(i) && (i.nextAttemptAt ?? 0) <= deps.now())
    for (const item of due) {
      const stop = await postItem(deps, item)
      if (stop) return stop
    }
    return 'idle'
  }
  return (await deps.withLock(run)) ?? 'idle'
}

/** The earliest backoff still ahead, or null when nothing waits or the stop needs the user (waiting would repeat the 401/409). */
export function nextWake(items: Pick<QueueItem, 'state' | 'nextAttemptAt'>[], now: number, result: FlushResult): number | null {
  if (result === 'stopped:unauthenticated' || result === 'stopped:quota') return null
  const ahead = items.flatMap((i) => (i.state !== 'failed' && i.nextAttemptAt !== undefined && i.nextAttemptAt > now ? [i.nextAttemptAt] : []))
  return ahead.length > 0 ? Math.min(...ahead) : null
}

/** One run at a time; a kick that arrives during a run makes exactly one more run after it, whoever kicked. */
export function createFlushRunner(run: () => Promise<FlushResult>): { kick(): Promise<void> } {
  let active: Promise<void> | null = null
  let again = false
  return {
    kick() {
      if (active) {
        again = true
        return active
      }
      active = (async () => {
        try {
          do {
            again = false
            await run()
          } while (again)
        } finally {
          active = null
        }
      })()
      return active
    },
  }
}

/**
 * One run: the spin sync first (so a Shot never confirms before its spin is saved), then the upload flush. The sync
 * never throws and is cut off after `timeoutMs` (its signal aborts); the flush runs either way.
 */
export async function runOnce(deps: {
  syncSpins: (signal: AbortSignal) => Promise<unknown>
  flush: () => Promise<FlushResult>
  timeoutMs?: number
}): Promise<FlushResult> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), deps.timeoutMs ?? 15_000)
  await Promise.race([
    Promise.resolve().then(() => deps.syncSpins(ctl.signal)).catch(() => {}),
    new Promise((resolve) => ctl.signal.addEventListener('abort', resolve)),
  ])
  clearTimeout(timer)
  return deps.flush()
}

/** `boardDropped` lists the queue item ids that posted without their closed Board (G9); present only when non-empty. */
export type FlushEvent = { type: 'start' } | { type: 'end'; result: FlushResult; boardDropped?: string[] }
const KICK = 'pa-upload-kick'
// Fired by the spin queue (challenges' client entry, which this file must not import); only a new spin kicks a run.
const SPIN_QUEUE = 'pa-spin-queue-change'
let persistAsked = false

/** Asks the running flusher to go again (after an enqueue, Retry or Try now). No-op when none is running. */
export const flushSoon = () => window.dispatchEvent(new Event(KICK))

/**
 * Starts flushing this owner's queue in the browser: now, when the connection returns, when the tab becomes visible,
 * after `flushSoon()`, and when the earliest backoff ends. Returns a stop function. Browser only.
 */
export function startFlushing(
  owner: string,
  onEvent: (e: FlushEvent) => void = () => {},
  spins: { syncSpins: (signal: AbortSignal) => Promise<unknown>; queuedSpinIds: () => Promise<ReadonlySet<string>> } = { syncSpins: async () => {}, queuedSpinIds: async () => new Set() },
): () => void {
  if (!persistAsked) {
    persistAsked = true
    void navigator.storage?.persist?.() // best effort: keeps the queue from being evicted under storage pressure
  }
  const store = idbStore()
  const withLock: FlushDeps['withLock'] = (run) =>
    navigator.locks ? navigator.locks.request('pa-upload-flush', { ifAvailable: true }, (lock) => (lock ? run() : undefined)) : run()
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const runner = createFlushRunner(async () => {
    onEvent({ type: 'start' })
    // A storage failure must not leave the sheet "uploading" or throw into an event handler.
    const dropped: string[] = []
    const result = await runOnce({
      syncSpins: spins.syncSpins,
      flush: () => flush({ store, owner, fetch: (u, i) => fetch(u, i), now: Date.now, withLock, queuedSpinIds: spins.queuedSpinIds, onBoardDropped: (id) => dropped.push(id) }),
    }).catch((): FlushResult => 'stopped:unavailable')
    onEvent({ type: 'end', result, ...(dropped.length > 0 ? { boardDropped: dropped } : {}) })
    clearTimeout(timer)
    const items = await pending(store, owner).catch(() => [])
    const at = nextWake(items, Date.now(), result)
    if (!stopped && at !== null) timer = setTimeout(trigger, at - Date.now())
    return result
  })
  const trigger = () => {
    if (!stopped) void runner.kick()
  }
  const onSpinQueued = (e: Event) => {
    const detail: unknown = e instanceof CustomEvent ? e.detail : null
    if (typeof detail === 'object' && detail !== null && 'kind' in detail && detail.kind === 'enqueued') trigger()
  }
  const onVisible = () => document.visibilityState === 'visible' && trigger()

  window.addEventListener('online', trigger)
  window.addEventListener(KICK, trigger)
  window.addEventListener(SPIN_QUEUE, onSpinQueued)
  document.addEventListener('visibilitychange', onVisible)
  trigger()
  return () => {
    stopped = true
    clearTimeout(timer)
    window.removeEventListener('online', trigger)
    window.removeEventListener(KICK, trigger)
    window.removeEventListener(SPIN_QUEUE, onSpinQueued)
    document.removeEventListener('visibilitychange', onVisible)
  }
}
