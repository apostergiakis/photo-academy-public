import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  enqueueSpin, nextDelay, pendingSpins, postSpin, RATE_LIMIT_HOLD_MS, syncSpins,
} from '@/domains/challenges/client/spin-queue'
import { spinBodySchema } from '@/domains/challenges/domain/spin-body'
import { ANN, BOB, body, fakeFetch, memorySpinStore, offline, res } from './support'

// Red first: src/domains/challenges/client/spin-queue.ts does not exist yet (S7), so this file fails at import
// resolution; every test turns green once the module exports the names below. Rulings: s7-contract.md 1, 8, 10.
const NOW = 1_800_000_000_000
let store = memorySpinStore()
beforeEach(() => { store = memorySpinStore() })
const sync = (f: ReturnType<typeof fakeFetch>, over: Partial<Parameters<typeof syncSpins>[0]> = {}) =>
  syncSpins({ store, owner: ANN, fetch: f.fetch, now: () => NOW, ...over })

describe('nextDelay: own copy of the shots backoff', () => {
  it.each([[0, 5_000], [1, 10_000], [6, 300_000], [30, 300_000]])('attempt %i waits %i ms', (n, ms) => expect(nextDelay(n)).toBe(ms))
})

describe('enqueueSpin', () => {
  it('stores a valid body under its id, tagged with its owner', async () => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    expect(store.map.get(b.id)).toMatchObject({ body: b, owner: ANN, queuedAt: NOW, attempts: 0 })
  })

  it('validates with the same schema the route uses: a stored body always passes spinBodySchema', async () => {
    const b = body({ modifierRef: 'modifiers/ground', modifierText: 'Shoot from ground level' })
    await enqueueSpin(store, b, NOW)
    const [q] = await pendingSpins(store, ANN)
    expect(spinBodySchema.safeParse(q?.body).success).toBe(true)
    // and the module reuses S4's schema instead of a copy that could drift
    const src = readFileSync(join(process.cwd(), 'src/domains/challenges/client/spin-queue.ts'), 'utf8')
    expect(src).toMatch(/spinBodySchema/)
    expect(readFileSync(join(process.cwd(), 'src/domains/challenges/server/spins.ts'), 'utf8')).toMatch(/spinBodySchema/)
  })

  it.each([
    ['an extra field (gear_profile=hacker)', { gear_profile: 'hacker' }],
    ['a non-uuid id', { id: 'not-a-uuid' }],
    ['a non-uuid owner', { owner: 'ann' }],
    ['an empty prompt text', { promptText: '   ' }],
    ['a twist ref without its text', { modifierRef: 'modifiers/ground' }],
    ['a prompt ref that is not a Prompt ref', { promptRef: 'nonsense' }],
    ['a timer that ends before the spin', { timerEndsAt: '2026-10-17T09:00:00.000Z' }],
    ['a wrong-typed spunAt', { spunAt: 12345 }],
    ['an oversized prompt text', { promptText: 'x'.repeat(5_000) }],
  ])('throws on %s and stores nothing', async (_n, over) => {
    await expect(enqueueSpin(store, body(over), NOW)).rejects.toThrow()
    expect(store.map.size).toBe(0)
  })

  it('throws on a non-object and stores nothing', async () => {
    await expect(enqueueSpin(store, 'nope', NOW)).rejects.toThrow()
    expect(store.map.size).toBe(0)
  })

  it('keeps one item when the same id is queued twice', async () => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    await enqueueSpin(store, b, NOW + 5_000)
    expect(store.map.size).toBe(1)
  })
})

describe('pendingSpins', () => {
  it("returns only that owner's items, oldest first", async () => {
    const [a2, a1, b1] = [body(), body(), body({ owner: BOB })]
    await enqueueSpin(store, a2, NOW + 20)
    await enqueueSpin(store, a1, NOW + 10)
    await enqueueSpin(store, b1, NOW)
    expect((await pendingSpins(store, ANN)).map((q) => q.body.id)).toEqual([a1.id, a2.id])
    expect((await pendingSpins(store, BOB)).map((q) => q.body.id)).toEqual([b1.id])
    expect(await pendingSpins(store, '00000000-0000-4000-8000-0000000000cc')).toEqual([])
  })

  it('survives a reload: a fresh module instance over the same store sees the queue', async () => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    vi.resetModules()
    const again = await import('@/domains/challenges/client/spin-queue')
    expect((await again.pendingSpins(store, ANN)).map((q) => q.body.id)).toEqual([b.id])
  })
})

describe('syncSpins: the request', () => {
  it('posts the exact stored body to /api/spins as JSON, then deletes it on 200', async () => {
    const b = body({ modifierRef: 'modifiers/ground', modifierText: 'Shoot from ground level' })
    await enqueueSpin(store, b, NOW)
    const stored = (await pendingSpins(store, ANN))[0]!.body
    const f = fakeFetch(() => res(200, { id: b.id }))
    expect(await sync(f)).toBe('idle')
    expect(f.sent).toHaveLength(1)
    expect(f.sent[0]!.url).toBe('/api/spins')
    expect(f.sent[0]!.init.method).toBe('POST')
    expect(new Headers(f.sent[0]!.init.headers).get('content-type')).toBe('application/json')
    expect(f.sent[0]!.init.body).toBe(JSON.stringify(stored))
    expect(store.map.size).toBe(0)
  })

  it('posts oldest first, one at a time', async () => {
    const [newer, older] = [body(), body()]
    await enqueueSpin(store, newer, NOW + 10)
    await enqueueSpin(store, older, NOW)
    const f = fakeFetch(() => res(200))
    await sync(f)
    expect(f.bodies().map((x) => x.id)).toEqual([older.id, newer.id])
  })

  it('does nothing and answers idle on an empty queue', async () => {
    const f = fakeFetch()
    expect(await sync(f)).toBe('idle')
    expect(f.sent).toHaveLength(0)
  })

  it("never sends another owner's items, and leaves them untouched", async () => {
    const [mine, theirs] = [body(), body({ owner: BOB })]
    await enqueueSpin(store, mine, NOW)
    await enqueueSpin(store, theirs, NOW)
    const before = JSON.stringify(store.map.get(theirs.id))
    const f = fakeFetch(() => res(200))
    await sync(f)
    expect(f.bodies().map((x) => x.id)).toEqual([mine.id])
    expect(JSON.stringify(store.map.get(theirs.id))).toBe(before)
  })

  it('sends nothing when the signed-in owner has no items, even if others do', async () => {
    await enqueueSpin(store, body({ owner: BOB }), NOW)
    const f = fakeFetch()
    expect(await sync(f)).toBe('idle')
    expect(f.sent).toHaveLength(0)
  })
})

describe('syncSpins: replay after a lost response (contract 10)', () => {
  it('posts the same body twice, removes the one item, and never duplicates it locally', async () => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    const f = fakeFetch(offline, () => res(200)) // request reached the server, the response was lost
    let t = NOW
    expect(await syncSpins({ store, owner: ANN, fetch: f.fetch, now: () => t })).toBe('stopped:offline')
    expect(store.map.size).toBe(1)
    await enqueueSpin(store, b, t) // the UI re-queues the same draw: still one item
    expect(store.map.size).toBe(1)
    t += nextDelay(0)
    expect(await syncSpins({ store, owner: ANN, fetch: f.fetch, now: () => t })).toBe('idle')
    expect(f.sent).toHaveLength(2)
    expect(f.sent[1]!.init.body).toBe(f.sent[0]!.init.body)
    expect(store.map.size).toBe(0)
  })

  it('an already-saved spin that meets the hourly cap on replay (429) is held 10 minutes, then goes through', async () => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    const f = fakeFetch(() => res(429, { error: 'rate_limited' }), () => res(200))
    expect(await sync(f)).toBe('stopped:rate_limited')
    expect(await sync(f, { now: () => NOW + RATE_LIMIT_HOLD_MS })).toBe('idle')
    expect(store.map.size).toBe(0)
  })
})

describe('syncSpins: answers', () => {
  it.each([400, 403])('%i deletes the item (never re-posted, never failed) and carries on with the next', async (status) => {
    const [a, c] = [body(), body()]
    await enqueueSpin(store, a, NOW)
    await enqueueSpin(store, c, NOW + 1)
    const f = fakeFetch(() => res(status, { error: 'x' }), () => res(200))
    expect(await sync(f)).toBe('idle')
    expect(f.bodies().map((x) => x.id)).toEqual([a.id, c.id])
    expect(store.map.size).toBe(0)
  })

  // Rework 1: any other 4xx is a final refusal too (a 404 or 413 never becomes valid); a stuck head would block the queue.
  it.each([404, 413, 422])('%i is a final refusal: deletes the item and carries on with the next', async (status) => {
    const [a, c] = [body(), body()]
    await enqueueSpin(store, a, NOW)
    await enqueueSpin(store, c, NOW + 1)
    const f = fakeFetch(() => res(status, { error: 'x' }), () => res(200))
    expect(await sync(f)).toBe('idle')
    expect(f.bodies().map((x) => x.id)).toEqual([a.id, c.id])
    expect(store.map.size).toBe(0)
  })

  it('408 is transient: backs off, stops as unavailable, keeps the item and sends nothing after it', async () => {
    const [a, c] = [body(), body()]
    await enqueueSpin(store, a, NOW)
    await enqueueSpin(store, c, NOW + 1)
    const f = fakeFetch(() => res(408, { error: 'timeout' }))
    expect(await sync(f)).toBe('stopped:unavailable')
    expect(f.sent).toHaveLength(1)
    expect(store.map.get(a.id)).toMatchObject({ attempts: 1, nextAttemptAt: NOW + nextDelay(0) })
    expect(store.map.has(c.id)).toBe(true)
  })

  it('401 stops with stopped:unauthenticated, leaves the item byte-for-byte unchanged, and sends nothing after it', async () => {
    const [a, c] = [body(), body()]
    await enqueueSpin(store, a, NOW)
    await enqueueSpin(store, c, NOW + 1)
    const before = JSON.stringify([...store.map.values()])
    const f = fakeFetch(() => res(401, { error: 'unauthenticated' }))
    expect(await sync(f)).toBe('stopped:unauthenticated')
    expect(f.sent).toHaveLength(1)
    expect(JSON.stringify([...store.map.values()])).toBe(before)
  })

  it('a signed-out sync keeps the whole queue, and a later signed-in sync posts it', async () => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    await sync(fakeFetch(() => res(401)))
    expect(store.map.size).toBe(1)
    const f = fakeFetch(() => res(200))
    expect(await sync(f)).toBe('idle')
    expect(f.bodies().map((x) => x.id)).toEqual([b.id])
    expect(store.map.size).toBe(0)
  })

  it('429 holds the item for 10 minutes and stops the run; nothing is sent while held', async () => {
    const [a, c] = [body(), body()]
    await enqueueSpin(store, a, NOW)
    await enqueueSpin(store, c, NOW + 1)
    const f = fakeFetch(() => res(429, { error: 'rate_limited' }))
    expect(await sync(f)).toBe('stopped:rate_limited')
    expect(f.sent).toHaveLength(1)
    expect(store.map.get(a.id)?.nextAttemptAt).toBe(NOW + RATE_LIMIT_HOLD_MS)
    await sync(f, { now: () => NOW + RATE_LIMIT_HOLD_MS - 1 })
    expect(f.bodies().filter((x) => x.id === a.id)).toHaveLength(1) // held: not re-posted before the 10 minutes are up
    expect(store.map.has(a.id)).toBe(true)
  })

  it('a thrown fetch backs off 5 s, stops with stopped:offline, and keeps the item', async () => {
    const [a, c] = [body(), body()]
    await enqueueSpin(store, a, NOW)
    await enqueueSpin(store, c, NOW + 1)
    const f = fakeFetch(offline)
    expect(await sync(f)).toBe('stopped:offline')
    expect(f.sent).toHaveLength(1) // the run stopped: the second item was not tried
    expect(store.map.get(a.id)?.nextAttemptAt).toBe(NOW + nextDelay(0))
    await sync(f, { now: () => NOW + nextDelay(0) - 1 })
    expect(f.bodies().filter((x) => x.id === a.id)).toHaveLength(1) // still backing off: not due
  })

  it('a thrown fetch is never turned into a failure, however many times it repeats', async () => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    const f = fakeFetch(offline)
    let t = NOW
    let wait = 0
    for (let i = 0; i < 25; i++) {
      expect(await syncSpins({ store, owner: ANN, fetch: f.fetch, now: () => t })).toBe('stopped:offline')
      wait = store.map.get(b.id)!.nextAttemptAt! - t
      t += wait
    }
    expect(store.map.get(b.id)?.body).toEqual(b)
    expect(store.map.get(b.id)).not.toHaveProperty('state')
    expect(store.map.get(b.id)).not.toHaveProperty('error')
    expect(wait).toBe(300_000) // doubling, capped at 5 minutes
  })

  it.each([500, 502, 503])('%i backs off and stops with stopped:unavailable, keeping the item', async (status) => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    const f = fakeFetch(() => res(status))
    expect(await sync(f)).toBe('stopped:unavailable')
    expect(store.map.get(b.id)?.nextAttemptAt).toBe(NOW + nextDelay(0))
  })

  it('has no give-up cap: after many 5xx answers the item is still queued and still retried', async () => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    const f = fakeFetch(() => res(503))
    let t = NOW
    for (let i = 0; i < 12; i++) {
      await syncSpins({ store, owner: ANN, fetch: f.fetch, now: () => t })
      t = store.map.get(b.id)!.nextAttemptAt!
    }
    expect(store.map.has(b.id)).toBe(true)
    const ok = fakeFetch(() => res(200))
    expect(await syncSpins({ store, owner: ANN, fetch: ok.fetch, now: () => t })).toBe('idle')
    expect(store.map.size).toBe(0)
  })
})

// Round 3: proxy.ts 307s a signed-out POST to /login; a followed redirect is a 200 HTML page, not a saved spin.
const opaqueRedirect = () => ({ ok: false, status: 0, type: 'opaqueredirect', redirected: false, json: async () => { throw new Error('opaque') } }) as unknown as Response
const followedLogin = () => {
  const r = new Response('<html>login</html>', { status: 200, headers: { 'content-type': 'text/html' } })
  Object.defineProperty(r, 'redirected', { value: true })
  return r
}

describe('syncSpins: signed-out redirects are not saves', () => {
  it("sends redirect: 'manual' so a redirect is never followed", async () => {
    await enqueueSpin(store, body(), NOW)
    const f = fakeFetch(() => res(200))
    await sync(f)
    expect(f.sent[0]!.init.redirect).toBe('manual')
  })

  it.each([['an opaque redirect (status 0)', opaqueRedirect], ['a followed redirect (200, redirected)', followedLogin]])(
    '%s stops with stopped:unauthenticated and keeps the item unchanged, like a 401',
    async (_n, answer) => {
      const b = body()
      await enqueueSpin(store, b, NOW)
      const before = structuredClone(store.map.get(b.id))
      const f = fakeFetch(answer)
      expect(await sync(f)).toBe('stopped:unauthenticated')
      expect(store.map.get(b.id)).toEqual(before)
      expect(f.sent).toHaveLength(1)
    },
  )

  it.each([
    ['an HTML body', () => new Response('<html>ok</html>', { status: 200, headers: { 'content-type': 'text/html' } })],
    ['JSON without an id', () => res(200, { ok: true })],
    ['an id that is not a string', () => res(200, { id: 7 })],
  ])('a 200 with %s is not a save: backs off with stopped:unavailable and keeps the item', async (_n, answer) => {
    const b = body()
    await enqueueSpin(store, b, NOW)
    expect(await sync(fakeFetch(answer))).toBe('stopped:unavailable')
    expect(store.map.get(b.id)).toMatchObject({ attempts: 1, nextAttemptAt: NOW + nextDelay(0) })
  })

  it('a 200 { id } still deletes the item (positive control)', async () => {
    await enqueueSpin(store, body(), NOW)
    expect(await sync(fakeFetch(() => res(200, { id: 'abc' })))).toBe('idle')
    expect(store.map.size).toBe(0)
  })
})

describe('postSpin: the warm online save', () => {
  afterEach(() => vi.unstubAllGlobals())
  const stub = (answer: () => Response) => {
    const spy = vi.fn(async (_u: string, _i?: RequestInit) => answer())
    vi.stubGlobal('fetch', spy)
    return spy
  }

  it("posts /api/spins with redirect: 'manual'", async () => {
    const spy = stub(() => res(200))
    await postSpin(body())
    expect(spy.mock.calls[0]![0]).toBe('/api/spins')
    expect(spy.mock.calls[0]![1]!.redirect).toBe('manual')
  })

  it.each([['an opaque redirect', opaqueRedirect], ['a followed redirect', followedLogin]])(
    '%s answers { status: 401 }, so shootSpin shows unauthenticated and never reports saved',
    async (_n, answer) => {
      stub(answer)
      expect((await postSpin(body())).status).toBe(401)
    },
  )

  it('a 200 whose body has no id string is not a 2xx', async () => {
    stub(() => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }))
    const { status } = await postSpin(body())
    expect(status < 200 || status >= 300).toBe(true)
  })

  it('a 200 { id } passes through as 200', async () => {
    stub(() => res(200, { id: 'abc' }))
    expect((await postSpin(body())).status).toBe(200)
  })
})
