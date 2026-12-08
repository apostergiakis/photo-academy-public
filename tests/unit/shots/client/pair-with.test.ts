import { beforeEach, describe, expect, it } from 'vitest'
import { flush } from '@/domains/shots/client/flush'
import { enqueue, enqueueAll, retry, type QueueItem } from '@/domains/shots/client/queue'
import { EXIF, fakeServer, item, jpeg, json, memoryStore, put } from './support'

// P4 seam 1: offline queue (IndexedDB) -> confirm route. `pairWith` (the older shot of a reshoot) must survive enqueue, retry, every re-sign path and
// the confirm body; an item queued before P4 has no pairWith and must still flush. Independent of the `links` shape (S5 changes it): only pairWith is pinned.
const OLD = '00000000-0000-4000-8000-0000000000bb'
const SHOT = '00000000-0000-4000-8000-0000000000aa'
const NOW = 1_800_000_000_000
const input = (over: Record<string, unknown> = {}) => ({ owner: 'ann', full: jpeg(900), thumb: jpeg(40), exif: { ...EXIF }, links: [{ assignmentSlug: 'c1/drill-a', techniques: [] }], ...over })

let store = memoryStore()
let server = fakeServer()
let t = NOW
const run = () => flush({ store, owner: 'ann', fetch: server.fetch, now: () => t, withLock: (r) => r() })
const only = () => [...store.map.values()][0] as QueueItem | undefined
const confirmBody = () => server.of('confirm')[0]?.body as Record<string, unknown>
beforeEach(() => { store = memoryStore(); server = fakeServer(); t = NOW })

describe('enqueue and enqueueAll: pairWith', () => {
  it('stores the pairWith it was given', async () => {
    await enqueue(store, input({ pairWith: OLD }), 1)
    expect(only()?.pairWith).toBe(OLD)
  })

  it('stores no pairWith key at all when none was given (the pre-P4 shape)', async () => {
    await enqueue(store, input(), 1)
    expect(only()).not.toHaveProperty('pairWith')
  })

  it('enqueueAll keeps pairWith on every input that has it and leaves the others alone', async () => {
    const r = await enqueueAll(store, [input({ pairWith: OLD }), input()], 1)
    expect(r).toEqual({ saved: [0, 1], failed: false })
    const [a, b] = [...store.map.values()]
    expect(a?.pairWith).toBe(OLD)
    expect(b).not.toHaveProperty('pairWith')
  })
})

describe('retry: pairWith', () => {
  it('keeps pairWith when a failed item goes back to processed', async () => {
    const f = await put(store, item({ state: 'failed', pairWith: OLD, shotId: SHOT, error: 'confirm_400', attempts: 3 }))
    await retry(store, f.id)
    expect(store.map.get(f.id)).toMatchObject({ state: 'processed', pairWith: OLD })
    expect(store.map.get(f.id)?.shotId).toBeUndefined()
  })

  it('a failed item without pairWith stays without one', async () => {
    const f = await put(store, item({ state: 'failed', error: 'confirm_400' }))
    await retry(store, f.id)
    expect(store.map.get(f.id)?.pairWith).toBeUndefined()
  })
})

describe('flush: the confirm body carries pairWith', () => {
  it('sends pairWith in the confirm body for a queued reshoot, and deletes the item after 200', async () => {
    const a = await put(store, item({ pairWith: OLD }))
    expect(await run()).toBe('idle')
    expect(confirmBody()).toMatchObject({ pairWith: OLD })
    expect(store.map.has(a.id)).toBe(false)
  })

  it('sends no pairWith key for an item without one, and still flushes (an item queued before P4)', async () => {
    const a = await put(store, item())
    expect(a).not.toHaveProperty('pairWith')
    expect(await run()).toBe('idle')
    expect(server.calls.map((c) => c.kind)).toEqual(['sign', 'put', 'put', 'confirm'])
    expect(confirmBody()).not.toHaveProperty('pairWith')
    expect(store.map.size).toBe(0)
  })

  it('does not send pairWith to the sign request or the PUTs', async () => {
    await put(store, item({ pairWith: OLD }))
    await run()
    expect(JSON.stringify(server.of('sign')[0]?.body)).not.toContain(OLD)
    expect(server.of('put').every((c) => !String(c.url).includes(OLD))).toBe(true)
  })

  it('an item with and one without pairWith, in one pass, each confirm carries only its own', async () => {
    await put(store, item({ pairWith: OLD, createdAt: 1 }))
    await put(store, item({ createdAt: 2 }))
    await run()
    const bodies = server.of('confirm').map((c) => c.body as Record<string, unknown>)
    expect(bodies).toHaveLength(2)
    expect(bodies[0]).toMatchObject({ pairWith: OLD })
    expect(bodies[1]).not.toHaveProperty('pairWith')
  })

  it('a saved-not-paired 200 (the server swallowed 42501 or 23503) completes the item like any other 200', async () => {
    const a = await put(store, item({ pairWith: OLD }))
    server = fakeServer({ confirm: (c) => json(200, { shotId: (c.body as { shotId: string }).shotId, paired: false }) })
    expect(await run()).toBe('idle')
    expect(store.map.has(a.id)).toBe(false)
  })
})

describe('flush: pairWith survives every path that rewrites the item', () => {
  const signedPair = (over: Partial<QueueItem> = {}) =>
    put(store, item({ state: 'signed', pairWith: OLD, shotId: SHOT, fullUrl: `https://r2.test/put/${SHOT}/full?sig=OLD`, thumbUrl: `https://r2.test/put/${SHOT}/thumb?sig=OLD`, expiresAt: NOW + 540_000, ...over }))

  it('after the signed URL expired and the item was signed again for a new Shot id', async () => {
    await signedPair({ expiresAt: NOW - 1 })
    await run()
    expect(server.of('sign')).toHaveLength(1)
    expect(confirmBody()).toMatchObject({ pairWith: OLD })
  })

  it('after a refused PUT sends the item back to unsigned with a backoff', async () => {
    const a = await signedPair()
    server = fakeServer({ put: () => new Response(null, { status: 403 }) })
    await run()
    expect(store.map.get(a.id)).toMatchObject({ state: 'processed', pairWith: OLD })
  })

  it('after confirm said invalid_object once and the item was re-processed', async () => {
    const a = await put(store, item({ state: 'put', pairWith: OLD, shotId: SHOT }))
    server = fakeServer({ confirm: () => json(400, { error: 'invalid_object' }) })
    await run()
    expect(store.map.get(a.id)).toMatchObject({ state: 'processed', invalidObject: true, pairWith: OLD })
  })

  it('after a transient confirm failure (500) the item stays queued with pairWith for the next attempt', async () => {
    const a = await put(store, item({ pairWith: OLD }))
    server = fakeServer({ confirm: () => json(500) })
    expect(await run()).toBe('stopped:unavailable')
    expect(store.map.get(a.id)?.pairWith).toBe(OLD)
  })

  it('after the network dropped on confirm (offline queue flush later): the retry confirms with pairWith', async () => {
    const a = await put(store, item({ pairWith: OLD }))
    let first = true
    server = fakeServer({
      confirm: (c) => {
        if (first) { first = false; throw new TypeError('Failed to fetch') }
        return json(200, { shotId: (c.body as { shotId: string }).shotId })
      },
    })
    expect(await run()).toBe('stopped:offline')
    expect(store.map.get(a.id)?.pairWith).toBe(OLD)
    t += 10 * 60_000
    expect(await run()).toBe('idle')
    expect(server.of('confirm').map((c) => (c.body as { pairWith?: string }).pairWith)).toEqual([OLD, OLD])
    expect(store.map.size).toBe(0)
  })
})
