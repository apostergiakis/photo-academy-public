// Shared fakes for the L5 client tests (not a test file): in-memory queue store, queue items, a fake server behind
// a fetch-shaped function. Nothing here touches IndexedDB, a DOM or a network.
import type { QueueItem, QueueStore } from '@/domains/shots/client/queue'

export const jpeg = (bytes: number) => new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })

/** The QueueStore seam over a Map: what the tests use instead of idb-keyval. */
export function memoryStore(map = new Map<string, QueueItem>()): QueueStore & { map: Map<string, QueueItem> } {
  return {
    map,
    get: async (id) => map.get(id),
    set: async (id, item) => void map.set(id, item),
    del: async (id) => void map.delete(id),
    values: async () => [...map.values()],
  }
}

export const EXIF = { deviceType: 'camera', takenAt: '2026-10-01T08:30:00.000Z', aperture: 1.8, shutter: '1/250', iso: 200, focalMm: 35, lens: 'Nikkor Z DX 16-50' } as const

let seq = 0
/** A queue item as the processing step leaves it. Override any field, e.g. state, shotId, expiresAt. */
export function item(over: Partial<QueueItem> = {}): QueueItem {
  seq += 1
  return {
    id: `local-${seq}`, owner: 'ann', createdAt: 1_000 + seq, full: jpeg(1000 + seq), thumb: jpeg(50 + seq), exif: { ...EXIF },
    links: [{ assignmentSlug: 'c1/drill-a', techniques: [] }], state: 'processed', attempts: 0, ...over,
  }
}
export const put = async (store: QueueStore, it: QueueItem) => (await store.set(it.id, it), it)

export type Call = { kind: 'sign' | 'put' | 'confirm'; url: string; body: unknown; headers: Headers }
type Handler = (call: Call, n: number) => Response | Promise<Response>
export const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`

/** A fake server for POST /api/uploads (sign), PUT to R2 URLs and POST /api/uploads/confirm. Handlers may throw to simulate a network failure. */
export function fakeServer(handlers: Partial<Record<Call['kind'], Handler>> = {}) {
  const calls: Call[] = []
  const seen = { sign: 0, put: 0, confirm: 0 }
  const defaults: Record<Call['kind'], Handler> = {
    sign: (_c, n) => json(200, {
      uploads: [{ shotId: uuid(n), fullUrl: `https://r2.test/put/${uuid(n)}/full?sig=SECRET${n}`, thumbUrl: `https://r2.test/put/${uuid(n)}/thumb?sig=SECRET${n}` }],
      quota: { used: 1, limit: 2000, warn: false },
    }),
    put: () => new Response(null, { status: 200 }),
    confirm: (c) => json(200, { shotId: (c.body as { shotId: string }).shotId }),
  }
  const fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(input, 'http://localhost:3000')
    const kind: Call['kind'] | null = u.host === 'r2.test' ? 'put' : u.pathname === '/api/uploads' ? 'sign' : u.pathname === '/api/uploads/confirm' ? 'confirm' : null
    if (!kind) throw new Error(`unexpected request to ${u.host}${u.pathname}`)
    const body = kind === 'put' ? init.body : JSON.parse(String(init.body))
    const call: Call = { kind, url: input, body, headers: new Headers(init.headers) }
    calls.push(call)
    return (handlers[kind] ?? defaults[kind])(call, seen[kind]++)
  }
  const of = (kind: Call['kind']) => calls.filter((c) => c.kind === kind)
  return { fetch, calls, of }
}
