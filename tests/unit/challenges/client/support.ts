// Shared fakes for the S7 client tests (not a test file): in-memory spin queue and deck-cache stores, spin bodies and a
// fetch-shaped recorder. Nothing here touches IndexedDB, a DOM or a network.
import type { SpinQueueStore, QueuedSpin } from '@/domains/challenges/client/spin-queue'
import type { DeckCacheStore } from '@/domains/challenges/client/deck-cache'

export const ANN = '00000000-0000-4000-8000-0000000000aa'
export const BOB = '00000000-0000-4000-8000-0000000000bb'

let seq = 0
/** A body that passes spinBodySchema; override any field. Ids are unique per call. */
export const body = (over: Record<string, unknown> = {}) => {
  seq += 1
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    owner: ANN,
    promptRef: 'subjects/red',
    promptText: 'Something red',
    spunAt: '2026-10-17T10:00:00.000Z',
    ...over,
  } as ReturnType<typeof baseBody> & Record<string, unknown>
}
const baseBody = () => ({ id: '', owner: '', promptRef: '', promptText: '', spunAt: '' })

export function memorySpinStore(map = new Map<string, QueuedSpin>()): SpinQueueStore & { map: Map<string, QueuedSpin> } {
  return {
    map,
    get: async (id) => map.get(id),
    set: async (id, item) => void map.set(id, item),
    del: async (id) => void map.delete(id),
    values: async () => [...map.values()],
  }
}

export function memoryDeckStore(map = new Map<string, unknown>()): DeckCacheStore & { map: Map<string, unknown> } {
  return {
    map,
    get: async (key) => map.get(key),
    set: async (key, value) => void map.set(key, value),
    del: async (key) => void map.delete(key),
    keys: async () => [...map.keys()],
  }
}

// A 200 answers like the route does, { id }: syncSpins no longer trusts a bare 200 (a followed login redirect is also a 200).
export const res = (status: number, json: unknown = status === 200 ? { id: 'saved' } : {}) => new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } })

export type Sent = { url: string; init: RequestInit }
/** A fetch that records each call and answers with the next handler (or the last one repeated). A handler may throw to simulate no network. */
export function fakeFetch(...answers: (() => Response)[]) {
  const sent: Sent[] = []
  let n = 0
  const fetch = async (url: string, init: RequestInit = {}) => {
    sent.push({ url, init })
    const answer = answers[Math.min(n++, answers.length - 1)] ?? (() => res(200))
    return answer()
  }
  return { fetch, sent, bodies: () => sent.map((s) => JSON.parse(String(s.init.body)) as { id: string; owner: string }) }
}
export const offline = (): Response => {
  throw new TypeError('Failed to fetch')
}
