import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFlushRunner, flush, nextDelay, nextWake, startFlushing, type FlushEvent, type FlushResult } from '@/domains/shots/client/flush'
import { idbStore, type QueueItem, type QueueStore } from '@/domains/shots/client/queue'
import { fakeServer, item, json, memoryStore, put } from './support'

// startFlushing builds its store with idbStore(); swap just that for the Map store (no IndexedDB in node).
vi.mock('@/domains/shots/client/queue', async (orig) => ({ ...(await orig<typeof import('@/domains/shots/client/queue')>()), idbStore: vi.fn() }))

const WHITELIST = ['deviceType', 'takenAt', 'aperture', 'shutter', 'iso', 'focalMm', 'lens']
const NOW = 1_800_000_000_000
const SHOT = '00000000-0000-4000-8000-0000000000aa'
const timeout = 540_000
const offline = () => { throw new TypeError('Failed to fetch') }

let store = memoryStore()
let t = NOW
let server = fakeServer()
const run = (over: Partial<Parameters<typeof flush>[0]> = {}) =>
  flush({ store, owner: 'ann', fetch: server.fetch, now: () => t, withLock: (r) => r(), ...over })
const use = (handlers: Parameters<typeof fakeServer>[0] = {}) => { server = fakeServer(handlers) }
const stored = (it: QueueItem) => store.map.get(it.id)
/** An item that already has a signed URL pair, as flush leaves it after sign. */
const signed = (over: Partial<QueueItem> = {}) =>
  put(store, item({ state: 'signed', shotId: SHOT, fullUrl: `https://r2.test/put/${SHOT}/full?sig=OLD`, thumbUrl: `https://r2.test/put/${SHOT}/thumb?sig=OLD`, expiresAt: t + timeout, ...over }))

beforeEach(() => { store = memoryStore(); t = NOW; use() })
afterEach(() => vi.restoreAllMocks())

describe('nextDelay', () => {
  it.each([[0, 5_000], [1, 10_000], [2, 20_000], [3, 40_000], [5, 160_000], [6, 300_000], [10, 300_000], [50, 300_000]])('attempt %i waits %i ms', (n, ms) => {
    expect(nextDelay(n)).toBe(ms)
  })
})

describe('flush: the happy path and its requests', () => {
  it('signs, PUTs full and thumb, confirms, and deletes the item only after confirm 200', async () => {
    const a = await put(store, item())
    expect(await run()).toBe('idle')
    expect(server.calls.map((c) => c.kind)).toEqual(['sign', 'put', 'put', 'confirm'])
    expect(store.map.has(a.id)).toBe(false)
  })

  it('signs one item at a time with image/jpeg and the exact byte sizes', async () => {
    const a = await put(store, item())
    await run()
    expect(server.of('sign')[0]?.body).toEqual({ owner: 'ann', items: [{ contentType: 'image/jpeg', fullBytes: a.full.size, thumbBytes: a.thumb.size }] })
  })

  it('PUTs the stored blobs to the signed URLs with content-type image/jpeg', async () => {
    const a = await put(store, item())
    await run()
    const [full, thumb] = server.of('put')
    expect(full?.url).toContain('/full?')
    expect(thumb?.url).toContain('/thumb?')
    expect((full?.body as Blob).size).toBe(a.full.size)
    expect((thumb?.body as Blob).size).toBe(a.thumb.size)
    for (const c of [full, thumb]) expect(c?.headers.get('content-type')).toBe('image/jpeg')
  })

  it('confirms with exactly { shotId, exif, links, isShared } and whitelist keys only', async () => {
    const a = await put(store, item({ exif: { ...item().exif, Software: 'x' } as QueueItem['exif'], links: [{ assignmentSlug: 'c1/cap', techniques: ['c1/a'] }] }))
    await run()
    const body = server.of('confirm')[0]?.body as { shotId: string; exif: Record<string, unknown>; links: unknown }
    expect(Object.keys(body).sort()).toEqual(['exif', 'isShared', 'links', 'shotId'])
    expect(body.shotId).toMatch(/^[0-9a-f-]{36}$/)
    expect(body.links).toEqual(a.links)
    expect(Object.keys(body.exif).every((k) => WHITELIST.includes(k))).toBe(true)
  })

  // E1: the share choice travels with the queued item; an item queued before E1 has no isShared and posts private.
  it('confirms isShared true for an item queued shared, and the Shot posts the choice it was queued with', async () => {
    const queuedShared = { ...item(), isShared: true } // a variable: QueueItem gains isShared in E1
    await put(store, queuedShared)
    await run()
    expect((server.of('confirm')[0]?.body as { isShared?: unknown }).isShared).toBe(true)
  })

  it.each([['an item queued private', { isShared: false }], ['a pre-E1 item with no isShared', {}]])('confirms isShared false for %s', async (_name, extra) => {
    await put(store, { ...item(), ...extra })
    await run()
    expect((server.of('confirm')[0]?.body as { isShared?: unknown }).isShared).toBe(false)
  })

  it('fails an item whose stored EXIF carries a location key (invalid_exif), sends nothing about it, and still posts the clean one behind it', async () => {
    const bad = await put(store, item({ createdAt: 1, exif: { ...item().exif, GPSLatitude: 48.8588, latitude: 48.8588 } as QueueItem['exif'] }))
    const clean = await put(store, item({ createdAt: 2 }))
    expect(await run()).toBe('idle')
    expect(stored(bad)).toMatchObject({ state: 'failed', error: 'invalid_exif' })
    expect(stored(clean)).toBeUndefined()
    expect(server.of('sign')).toHaveLength(1)
    expect(server.of('confirm')).toHaveLength(1)
    expect(JSON.stringify(server.calls.map((c) => (c.kind === 'put' ? null : c.body)))).not.toMatch(/gps|latitude|48\.85/i)
  })

  it('stores the signed URLs and expiresAt = now + 540 s when the PUT then fails', async () => {
    const a = await put(store, item())
    use({ put: () => json(500) })
    await run()
    expect(stored(a)).toMatchObject({ state: 'signed', shotId: expect.any(String), fullUrl: expect.stringContaining('r2.test'), expiresAt: NOW + timeout })
  })
})

describe('flush: three queued shots, offline then online', () => {
  it('posts nothing while offline, then exactly three confirms, one item at a time, oldest first', async () => {
    const items = [await put(store, item({ createdAt: 30, full: new Blob([new Uint8Array(3000)], { type: 'image/jpeg' }) })),
      await put(store, item({ createdAt: 10, full: new Blob([new Uint8Array(1000)], { type: 'image/jpeg' }) })),
      await put(store, item({ createdAt: 20, full: new Blob([new Uint8Array(2000)], { type: 'image/jpeg' }) }))]
    use({ sign: offline })
    expect(await run()).toBe('stopped:offline')
    expect(server.of('confirm')).toHaveLength(0)
    expect(store.map.size).toBe(3)

    t += 10 * 60_000
    use()
    expect(await run()).toBe('idle')
    expect(server.of('confirm')).toHaveLength(3)
    expect(server.calls.filter((c) => c.kind !== 'put').map((c) => c.kind)).toEqual(['sign', 'confirm', 'sign', 'confirm', 'sign', 'confirm'])
    for (const c of server.of('sign')) expect((c.body as { items: unknown[] }).items).toHaveLength(1)
    expect(server.of('sign').map((c) => (c.body as { items: { fullBytes: number }[] }).items[0]?.fullBytes)).toEqual([1000, 2000, 3000])
    expect(new Set(server.of('confirm').map((c) => (c.body as { shotId: string }).shotId)).size).toBe(3)
    expect(store.map.size).toBe(0)
    expect(items).toHaveLength(3)
  })
})

describe('flush: response handling (contract status table)', () => {
  it.each([[401], [403]])('sign %i stops as unauthenticated and leaves the item untouched', async (status) => {
    const a = await put(store, item())
    const before = { ...a }
    use({ sign: () => json(status, { error: 'unauthenticated' }) })
    expect(await run()).toBe('stopped:unauthenticated')
    expect(stored(a)).toEqual(before)
  })

  it('confirm 401 stops as unauthenticated and keeps the put state and shotId', async () => {
    const a = await signed({ state: 'put' })
    use({ confirm: () => json(401) })
    expect(await run()).toBe('stopped:unauthenticated')
    expect(stored(a)).toMatchObject({ state: 'put', shotId: SHOT })
  })

  it('sign 400 fails that item and moves on to the next', async () => {
    const [a, b] = [await put(store, item({ createdAt: 1 })), await put(store, item({ createdAt: 2 }))]
    use({ sign: (_c, n) => (n === 0 ? json(400, { error: 'invalid' }) : fakeServer().fetch('/api/uploads', { method: 'POST', body: '{}' })) })
    expect(await run()).toBe('idle')
    expect(stored(a)?.state).toBe('failed')
    expect(stored(b)).toBeUndefined() // b was posted, so it was confirmed and deleted
    expect(server.of('confirm')).toHaveLength(1)
  })

  it('sign 409 stops as quota and keeps the item processed', async () => {
    const a = await put(store, item())
    use({ sign: () => json(409, { error: 'quota_exceeded' }) })
    expect(await run()).toBe('stopped:quota')
    expect(stored(a)?.state).toBe('processed')
  })

  it('confirm 409 stops as quota and keeps the put state', async () => {
    const a = await signed({ state: 'put' })
    use({ confirm: () => json(409, { error: 'quota_exceeded' }) })
    expect(await run()).toBe('stopped:quota')
    expect(stored(a)).toMatchObject({ state: 'put', shotId: SHOT })
  })

  it('sign 429 stops as rate limited and holds the item for 10 minutes', async () => {
    const a = await put(store, item())
    use({ sign: () => json(429, { error: 'rate_limited' }) })
    expect(await run()).toBe('stopped:rate_limited')
    expect(stored(a)).toMatchObject({ state: 'processed', nextAttemptAt: NOW + 10 * 60_000 })
  })

  it.each([[500], [502], [503]])('sign %i is transient: attempts + 1, a backoff, same state, run ends', async (status) => {
    const [a, b] = [await put(store, item({ createdAt: 1 })), await put(store, item({ createdAt: 2 }))]
    use({ sign: () => json(status, { error: 'r2_error' }) })
    expect(await run()).toBe('stopped:unavailable')
    expect(stored(a)).toMatchObject({ state: 'processed', attempts: 1 })
    expect(stored(a)?.nextAttemptAt).toBeGreaterThanOrEqual(NOW + nextDelay(0))
    expect(stored(a)?.nextAttemptAt).toBeLessThanOrEqual(NOW + nextDelay(1))
    expect(server.of('sign')).toHaveLength(1) // the run ended; b was not tried
    expect(stored(b)?.attempts).toBe(0)
  })

  it('a network failure on sign is transient too', async () => {
    const a = await put(store, item())
    use({ sign: offline })
    expect(await run()).toBe('stopped:offline')
    expect(stored(a)).toMatchObject({ state: 'processed', attempts: 1 })
    expect(stored(a)?.nextAttemptAt).toBeGreaterThan(NOW)
  })

  it('does not touch an item whose backoff has not elapsed, and tries it once it has', async () => {
    const a = await put(store, item({ nextAttemptAt: NOW + 60_000, attempts: 2 }))
    expect(await run()).toBe('idle')
    expect(server.calls).toHaveLength(0)
    t = NOW + 60_001
    await run()
    expect(server.of('sign')).toHaveLength(1)
    expect(stored(a)).toBeUndefined()
  })

  describe('PUT', () => {
    it('re-signs with a NEW shot id when the URL has expired, and never PUTs to the old URL', async () => {
      const a = await signed({ expiresAt: NOW - 1 })
      expect(await run()).toBe('idle')
      expect(server.of('sign')).toHaveLength(1)
      expect(server.of('put').every((c) => !c.url.includes(SHOT))).toBe(true)
      const confirmed = (server.of('confirm')[0]?.body as { shotId: string }).shotId
      expect(confirmed).not.toBe(SHOT)
      expect(stored(a)).toBeUndefined()
    })

    it('still uses a URL on the very second it expires (now === expiresAt)', async () => {
      await signed({ expiresAt: NOW })
      await run()
      expect(server.of('sign')).toHaveLength(0)
      expect(server.of('put')[0]?.url).toContain('sig=OLD')
    })

    it('does not re-sign an item whose PUTs already succeeded, even past expiresAt: it confirms the same shotId', async () => {
      await signed({ state: 'put', expiresAt: NOW - 1_000_000 })
      await run()
      expect(server.of('sign')).toHaveLength(0)
      expect(server.of('put')).toHaveLength(0)
      expect((server.of('confirm')[0]?.body as { shotId: string }).shotId).toBe(SHOT)
    })

    it('moves to "put" only after both PUTs succeed', async () => {
      const a = await put(store, item())
      use({ put: (_c, n) => (n === 0 ? json(200) : json(500)) })
      await run()
      expect(stored(a)?.state).toBe('signed')
      expect(server.of('confirm')).toHaveLength(0)
    })

    it.each([[500], [503]])('a %i or a network error backs off and retries the SAME URL, signing once', async (status) => {
      const a = await put(store, item())
      use({ put: (_c, n) => (n < 2 ? (status === 503 ? offline() : json(status)) : json(200)) })
      await run()
      const first = stored(a)
      expect(first).toMatchObject({ state: 'signed', attempts: 1 })
      t += 60_000
      expect(await run()).toBe('idle')
      expect(server.of('sign')).toHaveLength(1)
      expect(new Set(server.of('put').map((c) => c.url)).size).toBe(2)
      expect(server.of('confirm')).toHaveLength(1)
      expect(stored(a)).toBeUndefined()
    })

    it('PUT 403 sends the item back to processed (new id next time)', async () => {
      const a = await put(store, item())
      use({ put: () => json(403) })
      await run()
      expect(stored(a)?.state).toBe('processed')
      expect(stored(a)?.shotId).toBeUndefined()
      expect(stored(a)?.fullUrl).toBeUndefined()
      expect(server.of('confirm')).toHaveLength(0)
    })

    it('the third consecutive PUT 403 fails the item', async () => {
      const a = await put(store, item())
      use({ put: () => json(403) })
      for (let i = 0; i < 6 && stored(a)?.state !== 'failed'; i++) {
        await run()
        t += 24 * 3_600_000
      }
      expect(stored(a)?.state).toBe('failed')
      expect(server.of('sign')).toHaveLength(3)
      expect(server.of('put').filter((c) => c.url.includes('/full?'))).toHaveLength(3)
    })
  })

  describe('confirm', () => {
    it('200 deletes the item', async () => {
      const a = await signed({ state: 'put' })
      await run()
      expect(stored(a)).toBeUndefined()
    })

    it('400 invalid_object re-processes once (new id), then fails', async () => {
      const a = await put(store, item())
      use({ confirm: () => json(400, { error: 'invalid_object' }) })
      for (let i = 0; i < 6 && stored(a)?.state !== 'failed'; i++) {
        await run()
        t += 24 * 3_600_000
      }
      expect(stored(a)?.state).toBe('failed')
      expect(server.of('confirm')).toHaveLength(2)
      expect(server.of('sign')).toHaveLength(2)
    })

    it.each([[400, { error: 'invalid' }], [404, { error: 'not_found' }]])('%i fails the item at once, no retry', async (status, body) => {
      const a = await signed({ state: 'put' })
      use({ confirm: () => json(status, body) })
      expect(await run()).toBe('idle')
      expect(stored(a)?.state).toBe('failed')
      expect(server.of('confirm')).toHaveLength(1)
    })

    it.each([[500], [503], ['network']])('%s is transient: the item stays put with its shotId', async (how) => {
      const a = await signed({ state: 'put' })
      use({ confirm: () => (how === 'network' ? offline() : json(how as number)) })
      expect(await run()).toBe(how === 'network' ? 'stopped:offline' : 'stopped:unavailable')
      expect(stored(a)).toMatchObject({ state: 'put', shotId: SHOT, attempts: 1 })
    })
  })
})

describe('flush: idempotency (no duplicate Shots)', () => {
  it.each(['503', 'lost response'])('a confirm failure (%s) then a retry reuses the same shotId and confirms once', async (how) => {
    const a = await put(store, item())
    use({ confirm: (c, n) => (n === 0 ? (how === '503' ? json(503) : offline()) : json(200, { shotId: (c.body as { shotId: string }).shotId })) })
    await run()
    t += 60_000
    expect(await run()).toBe('idle')
    expect(server.of('sign')).toHaveLength(1)
    expect(server.of('put')).toHaveLength(2)
    const ids = server.of('confirm').map((c) => (c.body as { shotId: string }).shotId)
    expect(ids).toHaveLength(2)
    expect(ids[0]).toBe(ids[1])
    expect(stored(a)).toBeUndefined()
    const calls = server.calls.length
    await run()
    expect(server.calls).toHaveLength(calls) // a confirmed item is gone: nothing more is sent
  })
})

describe('flush: two tabs and shared devices', () => {
  it('does nothing when another tab holds the lock', async () => {
    const a = await put(store, item())
    const before = { ...a }
    expect(await run({ withLock: async () => undefined })).toBe('idle')
    expect(server.calls).toHaveLength(0)
    expect(stored(a)).toEqual(before)
  })

  it('runs its work inside withLock', async () => {
    await put(store, item())
    let inside = false
    await run({ withLock: async (r) => { inside = true; const out = await r(); inside = false; return out } })
    expect(server.calls.length).toBeGreaterThan(0)
    expect(inside).toBe(false)
  })

  it('only posts the signed-in owner’s items, and leaves another user’s untouched', async () => {
    const [mine, theirs] = [await put(store, item({ owner: 'ann' })), await put(store, item({ owner: 'bob', full: new Blob([new Uint8Array(777)], { type: 'image/jpeg' }) }))]
    const before = { ...theirs }
    await run({ owner: 'ann' })
    expect(stored(mine)).toBeUndefined()
    expect(stored(theirs)).toEqual(before)
    expect(server.of('confirm')).toHaveLength(1)
    expect(JSON.stringify(server.of('sign').map((c) => c.body))).not.toContain('777')
  })
})

describe('flush: the sign request names its owner (cross-user flush)', () => {
  // Scenario: ann queued shots, signs out; bob signs in on the same browser. The tab still holds ann's owner id, so the
  // sign request carries it and the server (whose session is bob) must answer 401 before granting anything.
  const sessionUser = (id: string) => ({
    sign: (c: { body: unknown }) => ((c.body as { owner?: string }).owner === id ? fakeServer().fetch('/api/uploads', { method: 'POST', body: '{}' }) : json(401, { error: 'unauthenticated' })),
  })

  it('sends owner equal to the flush owner on every sign request', async () => {
    await put(store, item({ createdAt: 1 }))
    await put(store, item({ createdAt: 2 }))
    await run({ owner: 'ann' })
    const owners = server.of('sign').map((c) => (c.body as { owner?: string }).owner)
    expect(owners).toEqual(['ann', 'ann'])
  })

  it('takes the owner from the flush owner, not from the item', async () => {
    await put(store, item({ owner: 'u-1' }))
    await run({ owner: 'u-1' })
    expect((server.of('sign')[0]?.body as { owner?: string }).owner).toBe('u-1')
  })

  it('a server 401 for an owner mismatch PUTs nothing and leaves the item exactly as queued', async () => {
    const a = await put(store, item({ owner: 'ann' }))
    const before = { ...a }
    use({ sign: sessionUser('bob').sign })
    expect(await run({ owner: 'ann' })).toBe('stopped:unauthenticated')
    expect((server.of('sign')[0]?.body as { owner?: string }).owner).toBe('ann')
    expect(server.of('put')).toHaveLength(0)
    expect(server.of('confirm')).toHaveLength(0)
    expect(stored(a)).toEqual(before)
  })

  it('when the signed-in user matches the owner the same server lets the item through', async () => {
    const a = await put(store, item({ owner: 'ann' }))
    use({ sign: sessionUser('ann').sign })
    expect(await run({ owner: 'ann' })).toBe('idle')
    expect(stored(a)).toBeUndefined()
  })
})

describe('nextWake', () => {
  const at = (state: QueueItem['state'], nextAttemptAt?: number) => ({ state, nextAttemptAt })

  it('is the earliest nextAttemptAt strictly in the future', () => {
    expect(nextWake([at('processed', NOW + 9_000), at('signed', NOW + 3_000), at('put', NOW + 5_000)], NOW, 'idle')).toBe(NOW + 3_000)
  })
  it('ignores a nextAttemptAt in the past or exactly now (the flush already considered it due)', () => {
    expect(nextWake([at('processed', NOW - 1), at('processed', NOW), at('processed', NOW + 7_000)], NOW, 'idle')).toBe(NOW + 7_000)
    expect(nextWake([at('processed', NOW - 1), at('processed', NOW)], NOW, 'idle')).toBeNull()
  })
  it('ignores failed items', () => {
    expect(nextWake([at('failed', NOW + 1_000), at('processed', NOW + 8_000)], NOW, 'idle')).toBe(NOW + 8_000)
    expect(nextWake([at('failed', NOW + 1_000)], NOW, 'idle')).toBeNull()
  })
  it('is null with no items or no nextAttemptAt', () => {
    expect(nextWake([], NOW, 'idle')).toBeNull()
    expect(nextWake([at('processed'), at('signed')], NOW, 'idle')).toBeNull()
  })
  it.each(['stopped:unauthenticated', 'stopped:quota'] as const)('is null after %s, however soon an item is due: waiting would only repeat the 401/409', (result) => {
    expect(nextWake([at('processed', NOW + 1_000)], NOW, result)).toBeNull()
  })
  it.each(['idle', 'stopped:rate_limited', 'stopped:unavailable', 'stopped:offline'] as const)('still wakes after %s', (result) => {
    expect(nextWake([at('processed', NOW + 1_000)], NOW, result)).toBe(NOW + 1_000)
  })
})

describe('createFlushRunner (one run at a time, a kick during a run is not lost)', () => {
  const deferred = () => {
    let resolve!: (r: FlushResult) => void
    const promise = new Promise<FlushResult>((r) => { resolve = r })
    return { promise, resolve }
  }
  /** run #1 waits on `first`; later runs finish at once. */
  const setup = () => {
    const first = deferred()
    const run = vi.fn<() => Promise<FlushResult>>().mockReturnValueOnce(first.promise).mockResolvedValue('idle')
    return { first, run, runner: createFlushRunner(run) }
  }

  it('runs once for a single kick', async () => {
    const { first, run, runner } = setup()
    const k = runner.kick()
    first.resolve('idle')
    await k
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('a kick during a run re-runs exactly once after it ends', async () => {
    const { first, run, runner } = setup()
    const k1 = runner.kick()
    const k2 = runner.kick()
    expect(run).toHaveBeenCalledTimes(1) // not started in parallel
    first.resolve('idle')
    await Promise.all([k1, k2])
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('two kicks during a run coalesce into one re-run', async () => {
    const { first, run, runner } = setup()
    const ks = [runner.kick(), runner.kick(), runner.kick()]
    first.resolve('idle')
    await Promise.all(ks)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('a kick after everything finished runs again', async () => {
    const { first, run, runner } = setup()
    const k = runner.kick()
    first.resolve('idle')
    await k
    await runner.kick()
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('re-runs even when the current run ended with a stop result', async () => {
    const { first, run, runner } = setup()
    const ks = [runner.kick(), runner.kick()]
    first.resolve('stopped:unavailable')
    await Promise.all(ks)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('still lets a later kick run after a run that threw', async () => {
    const run = vi.fn<() => Promise<FlushResult>>().mockRejectedValueOnce(new Error('boom')).mockResolvedValue('idle')
    const runner = createFlushRunner(run)
    await runner.kick().catch(() => null)
    await runner.kick()
    expect(run).toHaveBeenCalledTimes(2)
  })
})

describe('flush: signed URLs are never logged', () => {
  it.each([
    ['PUT 500', { put: () => json(500) }],
    ['PUT 403', { put: () => json(403) }],
    ['PUT network error naming the URL', { put: (c: { url: string }) => { throw new TypeError(`Failed to fetch ${c.url}`) } }],
    ['confirm 400', { confirm: () => json(400, { error: 'invalid_object' }) }],
    ['sign 503', { sign: () => json(503) }],
  ])('%s: no console output and no stored error contains a URL or signature', async (_name, handlers) => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    const a = await put(store, item())
    use(handlers as Parameters<typeof fakeServer>[0])
    for (let i = 0; i < 3; i++) {
      await run()
      t += 24 * 3_600_000
    }
    const logged = spies.flatMap((s) => s.mock.calls).flat().map((x) => (x instanceof Error ? x.message : String(x))).join(' ')
    expect(logged).not.toMatch(/r2\.test|sig=|SECRET|https?:\/\//)
    expect(stored(a)?.error ?? '').not.toMatch(/r2\.test|sig=|SECRET|https?:\/\//)
  })
})

describe('startFlushing', () => {
  const FUTURE = 60_000
  let events: FlushEvent[]
  let win: { addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn>; dispatchEvent: ReturnType<typeof vi.fn> }
  let doc: { visibilityState: string; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> }
  const settle = () => vi.advanceTimersByTimeAsync(0)
  const start = (s: QueueStore) => {
    vi.mocked(idbStore).mockReturnValue(s)
    return startFlushing('ann', (e) => events.push(e))
  }
  const ends = () => events.filter((e) => e.type === 'end')

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    events = []
    win = { addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }
    doc = { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() }
    vi.stubGlobal('window', win)
    vi.stubGlobal('document', doc)
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('fetch', (u: string, i?: RequestInit) => server.fetch(u, i))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('a store that throws still ends the run with "stopped:unavailable", schedules nothing and rejects nothing', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    const broken: QueueStore = { ...memoryStore(), values: async () => { throw new Error('IndexedDB unavailable') } }
    const stop = start(broken)
    await settle()
    expect(events).toEqual([{ type: 'start' }, { type: 'end', result: 'stopped:unavailable' }])
    expect(vi.getTimerCount()).toBe(0)
    await settle()
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
    stop()
  })

  it('an item backing off into the future schedules exactly one timer, and fires one more run when it is due', async () => {
    await put(store, item({ nextAttemptAt: NOW + FUTURE, attempts: 1 }))
    const stop = start(store)
    await settle()
    expect(ends()).toEqual([{ type: 'end', result: 'idle' }])
    expect(vi.getTimerCount()).toBe(1)
    await vi.advanceTimersByTimeAsync(FUTURE)
    expect(ends()).toHaveLength(2)
    stop()
  })

  it.each([[401, 'stopped:unauthenticated'], [409, 'stopped:quota']])('a sign %i stops with %s and schedules no timer, even with another item backing off', async (status, result) => {
    await put(store, item())
    await put(store, item({ nextAttemptAt: NOW + FUTURE, attempts: 1 }))
    use({ sign: () => json(status) })
    const stop = start(store)
    await settle()
    expect(ends()).toEqual([{ type: 'end', result }])
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(10 * FUTURE)
    expect(ends()).toHaveLength(1)
    stop()
  })

  it('the stop function removes every listener it added and clears the pending timer', async () => {
    await put(store, item({ nextAttemptAt: NOW + FUTURE, attempts: 1 }))
    const stop = start(store)
    await settle()
    expect(vi.getTimerCount()).toBe(1)
    stop()
    expect(vi.getTimerCount()).toBe(0)
    for (const [target, name] of [[win, 'online'], [win, 'pa-upload-kick'], [doc, 'visibilitychange']] as const) {
      const added = target.addEventListener.mock.calls.find((c) => c[0] === name)
      expect(added).toBeDefined()
      expect(target.removeEventListener).toHaveBeenCalledWith(name, added?.[1])
    }
    await vi.advanceTimersByTimeAsync(10 * FUTURE)
    expect(ends()).toHaveLength(1)
  })
})

// B3 red-first (design spec B3-board-destination.md §3.2, §4, §9; Blueprint G9). create_shot raises PB001 for a Board
// that closed, or that removed the poster, while the Shot sat in the queue. The confirm route answers that as
// 422 { error: 'board_closed' } (tests/unit/shots/confirm-links.test.ts, upload-routes.test.ts pin the mapping). The
// flush then re-posts the same Shot id without the Board link (and its cell) and reports the item as board-dropped on
// the `end` FlushEvent as `boardDropped: string[]` (queue item ids). The key is present only when non-empty, so every
// existing `end` assertion above stays exact.
describe('flush: a Board that closed while the shot was queued (PB001, G9)', () => {
  const BOARD = '00000000-0000-4000-8000-0000000000b1'
  const CELL = '00000000-0000-4000-8000-0000000000c1'
  const SPIN = '00000000-0000-4000-8000-0000000000a1'
  const boardClosed = () => json(422, { error: 'board_closed' })
  const confirmBodies = () => server.of('confirm').map((c) => c.body as { shotId: string; links: unknown[] })
  /** Confirm refuses the first call with board_closed and accepts every later one. */
  const refuseOnce = () => server = fakeServer({ confirm: (c, n) => (n === 0 ? boardClosed() : json(200, { shotId: (c.body as { shotId: string }).shotId })) })
  const queued = (links: QueueItem['links'], over: Partial<QueueItem> = {}) => signed({ state: 'put', links, ...over })

  it('re-posts the same Shot id without the Board link and deletes the item on 200', async () => {
    const a = await queued([{ boardId: BOARD }])
    refuseOnce()
    expect(await run()).toBe('idle')
    const [first, second] = confirmBodies()
    expect(first?.links).toEqual([{ boardId: BOARD }])
    expect(second?.links).toEqual([])
    expect(second?.shotId).toBe(first?.shotId)
    expect(server.of('sign')).toHaveLength(0) // not re-signed: the objects are already uploaded
    expect(stored(a)).toBeUndefined()
  })

  it('drops the cell with the Board: the re-post carries neither boardId nor cellId', async () => {
    await queued([{ boardId: BOARD, cellId: CELL }])
    refuseOnce()
    await run()
    const [, second] = confirmBodies()
    expect(JSON.stringify(second?.links)).not.toMatch(/boardId|cellId/)
    expect(JSON.stringify(second?.links)).not.toContain(BOARD)
    expect(JSON.stringify(second?.links)).not.toContain(CELL)
  })

  it('leaves other link types untouched, in order', async () => {
    const links = [{ assignmentSlug: 'c1/cap', techniques: ['c1/a'] }, { boardId: BOARD, cellId: CELL }, { spinId: SPIN }]
    await queued(links)
    refuseOnce()
    await run()
    expect(confirmBodies()[1]?.links).toEqual([links[0], links[2]])
  })

  it('keeps isShared and the exif on the re-post', async () => {
    await queued([{ boardId: BOARD }], { isShared: true })
    refuseOnce()
    await run()
    const bodies = server.of('confirm').map((c) => c.body as { isShared: boolean; exif: unknown })
    expect(bodies[1]?.isShared).toBe(true)
    expect(bodies[1]?.exif).toEqual(bodies[0]?.exif)
  })

  it('the board-less re-post failing makes the item failed, with no Board link kept (Retry posts without the Board)', async () => {
    const a = await queued([{ boardId: BOARD }])
    use({ confirm: (_c, n) => (n === 0 ? boardClosed() : json(400, { error: 'invalid' })) })
    expect(await run()).toBe('idle')
    expect(server.of('confirm')).toHaveLength(2)
    expect(stored(a)).toMatchObject({ state: 'failed', error: 'invalid' })
    expect(stored(a)?.links).toEqual([])
  })

  it('a second board_closed on the board-less re-post is not retried again (no loop)', async () => {
    const a = await queued([{ boardId: BOARD }])
    use({ confirm: boardClosed })
    await run()
    expect(server.of('confirm')).toHaveLength(2)
    expect(stored(a)?.state).toBe('failed')
  })

  it('an item with no Board link that gets board_closed is an ordinary failure: one confirm, failed', async () => {
    const a = await queued([{ assignmentSlug: 'c1/cap', techniques: [] }])
    use({ confirm: boardClosed })
    await run()
    expect(server.of('confirm')).toHaveLength(1)
    expect(stored(a)).toMatchObject({ state: 'failed', error: 'board_closed' })
  })

  it('a non-board 4xx keeps its behaviour on a Board item: fails at once, Board link kept, one confirm', async () => {
    const a = await queued([{ boardId: BOARD }])
    use({ confirm: () => json(400, { error: 'invalid' }) })
    await run()
    expect(server.of('confirm')).toHaveLength(1)
    expect(stored(a)).toMatchObject({ state: 'failed', error: 'invalid' })
    expect(stored(a)?.links).toEqual([{ boardId: BOARD }])
  })

  it('a 503 on a Board item stays transient with the Board link (the Board may be fine)', async () => {
    const a = await queued([{ boardId: BOARD }])
    use({ confirm: () => json(503) })
    expect(await run()).toBe('stopped:unavailable')
    expect(stored(a)?.links).toEqual([{ boardId: BOARD }])
  })

  it('a Board item that confirms 200 first time is untouched by G9: one confirm, link kept in the body', async () => {
    const a = await queued([{ boardId: BOARD, cellId: CELL }])
    await run()
    expect(confirmBodies()).toHaveLength(1)
    expect(confirmBodies()[0]?.links).toEqual([{ boardId: BOARD, cellId: CELL }])
    expect(stored(a)).toBeUndefined()
  })

  it('one board-dropped item does not stop the next item: it posts normally behind it', async () => {
    await queued([{ boardId: BOARD }])
    const b = await put(store, item({ links: [{ assignmentSlug: 'c1/cap', techniques: [] }] }))
    refuseOnce()
    expect(await run()).toBe('idle')
    expect(stored(b)).toBeUndefined()
    expect(store.map.size).toBe(0)
  })

  describe('reported on the end event (the sheet builds its Posted rows from a snapshot taken before the run)', () => {
    let events: FlushEvent[]
    const settle = () => vi.advanceTimersByTimeAsync(0)
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(NOW)
      events = []
      vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() })
      vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() })
      vi.stubGlobal('navigator', {})
      vi.stubGlobal('fetch', (u: string, i?: RequestInit) => server.fetch(u, i))
      vi.mocked(idbStore).mockReturnValue(store)
    })
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    })
    const ends = () => events.filter((e) => e.type === 'end') as Extract<FlushEvent, { type: 'end' }>[]
    const boardDropped = (e: Extract<FlushEvent, { type: 'end' }> | undefined) => e?.boardDropped

    it('lists exactly the ids of the items whose Board link was dropped and which then posted', async () => {
      const a = await queued([{ boardId: BOARD }])
      const b = await put(store, item({ links: [{ assignmentSlug: 'c1/cap', techniques: [] }] }))
      refuseOnce()
      const stop = startFlushing('ann', (e) => events.push(e))
      await settle()
      expect(ends()).toHaveLength(1)
      expect(ends()[0]?.result).toBe('idle')
      expect(boardDropped(ends()[0])).toEqual([a.id])
      expect(boardDropped(ends()[0])).not.toContain(b.id)
      stop()
    })

    it('adds no boardDropped entry for a run that dropped nothing (the end event keeps its old exact shape)', async () => {
      await put(store, item())
      const stop = startFlushing('ann', (e) => events.push(e))
      await settle()
      expect(ends()).toEqual([{ type: 'end', result: 'idle' }])
      stop()
    })

    it('does not list an item whose board-less re-post failed (it is a failed row, not a posted one)', async () => {
      await queued([{ boardId: BOARD }])
      use({ confirm: (_c, n) => (n === 0 ? boardClosed() : json(400, { error: 'invalid' })) })
      const stop = startFlushing('ann', (e) => events.push(e))
      await settle()
      expect(boardDropped(ends()[0]) ?? []).toEqual([])
      stop()
    })
  })
})

// B3 rework round 2: confirm answers 422 { error: 'cell_invalid' } when a queued cellId is not a cell of that Board
// (tests/unit/shots/confirm-links.test.ts, upload-routes.test.ts). The flush strips only cellId from the board link(s)
// and re-confirms the same Shot id once. The Shot stays on the Board, so there is no board-dropped notice.
describe('flush: a cell that is not on the Board (cell_invalid)', () => {
  const BOARD = '00000000-0000-4000-8000-0000000000b1'
  const BOARD_2 = '00000000-0000-4000-8000-0000000000b2'
  const CELL = '00000000-0000-4000-8000-0000000000c1'
  const CELL_2 = '00000000-0000-4000-8000-0000000000c2'
  const SPIN = '00000000-0000-4000-8000-0000000000a1'
  const cellInvalid = () => json(422, { error: 'cell_invalid' })
  const confirmBodies = () => server.of('confirm').map((c) => c.body as { shotId: string; links: unknown[]; isShared: boolean; exif: unknown })
  const refuseOnce = () => server = fakeServer({ confirm: (c, n) => (n === 0 ? cellInvalid() : json(200, { shotId: (c.body as { shotId: string }).shotId })) })
  const queued = (links: QueueItem['links'], over: Partial<QueueItem> = {}) => signed({ state: 'put', links, ...over })

  it('re-confirms the same Shot id with the Board link kept and only cellId removed, then deletes the item', async () => {
    const a = await queued([{ boardId: BOARD, cellId: CELL }])
    refuseOnce()
    expect(await run()).toBe('idle')
    const [first, second] = confirmBodies()
    expect(first?.links).toEqual([{ boardId: BOARD, cellId: CELL }])
    expect(second?.links).toEqual([{ boardId: BOARD }])
    expect(second?.shotId).toBe(first?.shotId)
    expect(server.of('sign')).toHaveLength(0)
    expect(stored(a)).toBeUndefined()
  })

  it('strips cellId from every board link and leaves other links untouched, in order', async () => {
    const links = [{ assignmentSlug: 'c1/cap', techniques: ['c1/a'] }, { boardId: BOARD, cellId: CELL }, { spinId: SPIN }, { boardId: BOARD_2, cellId: CELL_2 }]
    await queued(links)
    refuseOnce()
    await run()
    expect(confirmBodies()[1]?.links).toEqual([links[0], { boardId: BOARD }, links[2], { boardId: BOARD_2 }])
  })

  it('keeps isShared and the exif on the re-confirm', async () => {
    await queued([{ boardId: BOARD, cellId: CELL }], { isShared: true })
    refuseOnce()
    await run()
    const bodies = confirmBodies()
    expect(bodies[1]?.isShared).toBe(true)
    expect(bodies[1]?.exif).toEqual(bodies[0]?.exif)
  })

  it('is not a Board drop: the end event carries no boardDropped, and the item is not marked failed', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const events: FlushEvent[] = []
    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() })
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() })
    vi.stubGlobal('navigator', {})
    try {
      await queued([{ boardId: BOARD, cellId: CELL }])
      refuseOnce()
      vi.stubGlobal('fetch', (u: string, i?: RequestInit) => server.fetch(u, i))
      vi.mocked(idbStore).mockReturnValue(store)
      const stop = startFlushing('ann', (e) => events.push(e))
      await vi.advanceTimersByTimeAsync(0)
      expect(events.filter((e) => e.type === 'end')).toEqual([{ type: 'end', result: 'idle' }])
      stop()
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })

  it('a second cell_invalid on the cell-less re-confirm is not retried again (no loop): two confirms, failed', async () => {
    const a = await queued([{ boardId: BOARD, cellId: CELL }])
    use({ confirm: cellInvalid })
    expect(await run()).toBe('idle')
    expect(server.of('confirm')).toHaveLength(2)
    expect(stored(a)).toMatchObject({ state: 'failed', error: 'cell_invalid' })
  })

  it('a different failure on the re-confirm follows normal handling: invalid fails the item, the Board link kept', async () => {
    const a = await queued([{ boardId: BOARD, cellId: CELL }])
    use({ confirm: (_c, n) => (n === 0 ? cellInvalid() : json(400, { error: 'invalid' })) })
    await run()
    expect(server.of('confirm')).toHaveLength(2)
    expect(stored(a)).toMatchObject({ state: 'failed', error: 'invalid' })
    expect(stored(a)?.links).toEqual([{ boardId: BOARD }])
  })

  it('a 503 on the re-confirm is transient and keeps the cell-less Board link (the Shot stays on the Board)', async () => {
    const a = await queued([{ boardId: BOARD, cellId: CELL }])
    use({ confirm: (_c, n) => (n === 0 ? cellInvalid() : json(503)) })
    expect(await run()).toBe('stopped:unavailable')
    expect(stored(a)?.links).toEqual([{ boardId: BOARD }])
  })

  it('a Board closing after the cell was dropped still follows G9: the Board link goes too', async () => {
    const a = await queued([{ boardId: BOARD, cellId: CELL }])
    use({ confirm: (c, n) => (n === 0 ? cellInvalid() : n === 1 ? json(422, { error: 'board_closed' }) : json(200, { shotId: (c.body as { shotId: string }).shotId })) })
    await run()
    expect(confirmBodies().map((b) => b.links)).toEqual([[{ boardId: BOARD, cellId: CELL }], [{ boardId: BOARD }], []])
    expect(stored(a)).toBeUndefined()
  })

  it('an item whose links carry no cellId gets cell_invalid as an ordinary failure: one confirm, failed, links kept', async () => {
    const a = await queued([{ boardId: BOARD }])
    use({ confirm: cellInvalid })
    await run()
    expect(server.of('confirm')).toHaveLength(1)
    expect(stored(a)).toMatchObject({ state: 'failed', error: 'cell_invalid' })
    expect(stored(a)?.links).toEqual([{ boardId: BOARD }])
  })
})
