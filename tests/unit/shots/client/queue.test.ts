import { beforeEach, describe, expect, it, vi } from 'vitest'
import { discard, enqueue, enqueueAll, pending, retry } from '@/domains/shots/client/queue'
import { EXIF, item, jpeg, memoryStore, put } from './support'

const input = (over: Record<string, unknown> = {}) => ({
  owner: 'ann', full: jpeg(900), thumb: jpeg(40), exif: { ...EXIF }, links: [{ assignmentSlug: 'c1/drill-a', techniques: ['c1/a'] }], ...over,
})
let store = memoryStore()
beforeEach(() => { store = memoryStore() })

describe('enqueue', () => {
  it('stores the processed full, thumb, parsed EXIF and links as a "processed" item for the owner', async () => {
    const i = input()
    await enqueue(store, i, 5_000)
    const [it1] = [...store.map.values()]
    expect(it1).toMatchObject({ owner: 'ann', createdAt: 5_000, state: 'processed', attempts: 0, exif: EXIF, links: i.links })
    expect(it1?.full).toBe(i.full)
    expect(it1?.thumb).toBe(i.thumb)
    expect(it1?.id).toEqual(expect.any(String))
    expect(it1?.shotId).toBeUndefined()
  })

  // E1: the sheet's "Share to Everyone" choice is stored on the item, so a Shot queued offline keeps it (DL-0035).
  it('stores isShared true when the sheet had the switch on', async () => {
    await enqueue(store, input({ isShared: true }), 1)
    expect([...store.map.values()][0]).toMatchObject({ isShared: true })
  })

  it.each([['off', { isShared: false }], ['absent', {}]])('stores a private item (isShared falsy) when the switch is %s', async (_n, extra) => {
    await enqueue(store, input(extra), 1)
    expect(([...store.map.values()][0] as { isShared?: boolean } | undefined)?.isShared ?? false).toBe(false)
  })

  it('never keeps the original File, or any other extra field, in the store', async () => {
    const original = new File([new Uint8Array(5000)], 'IMG_0001.jpg', { type: 'image/jpeg' })
    await enqueue(store, input({ file: original, original, name: 'IMG_0001.jpg', raw: new Uint8Array(10) }), 1)
    const stored = [...store.map.values()][0] as Record<string, unknown>
    const allowed = ['id', 'owner', 'createdAt', 'full', 'thumb', 'exif', 'links', 'state', 'attempts']
    expect(Object.keys(stored).every((k) => allowed.includes(k))).toBe(true)
    expect(Object.values(stored).some((v) => v instanceof File)).toBe(false)
    expect(JSON.stringify(stored.exif)).not.toContain('IMG_0001')
  })

  it('strips non-whitelist EXIF keys', async () => {
    await enqueue(store, input({ exif: { ...EXIF, Software: 'x', SerialNumber: '123' } }), 1)
    expect([...store.map.values()][0]?.exif).toEqual(EXIF)
  })

  it.each([['GPSLatitude', [48, 51, 24]], ['latitude', 48.85], ['GPSLongitude', [2, 21, 8]], ['longitude', 2.35], ['GPSAltitude', 35]])(
    'rejects EXIF carrying %s and stores nothing',
    async (key, value) => {
      await enqueue(store, input(), 1) // the same input without the location key is accepted
      await expect(enqueue(store, input({ exif: { ...EXIF, [key]: value } }), 2)).rejects.toThrow()
      expect(store.map.size).toBe(1)
    },
  )

  it('rejects EXIF that is not an object, or a bad deviceType, and stores nothing', async () => {
    await enqueue(store, input(), 1)
    await expect(enqueue(store, input({ exif: null }), 2)).rejects.toThrow()
    await expect(enqueue(store, input({ exif: { deviceType: 'hacker' } }), 3)).rejects.toThrow()
    expect(store.map.size).toBe(1)
  })

  it('gives every item its own local id (not a shotId)', async () => {
    await enqueue(store, input(), 1)
    await enqueue(store, input(), 2)
    const ids = [...store.map.values()].map((x) => x.id)
    expect(new Set(ids).size).toBe(2)
    expect([...store.map.keys()].sort()).toEqual([...ids].sort())
  })
})

describe('pending', () => {
  it('survives a page reload: a fresh module instance over the same store still lists all three queued items', async () => {
    for (const t of [1, 2, 3]) await enqueue(store, input(), t)
    vi.resetModules()
    const fresh = await import('@/domains/shots/client/queue')
    expect(await fresh.pending(store, 'ann')).toHaveLength(3)
    expect((await fresh.pending(store, 'ann')).every((x) => x.state === 'processed')).toBe(true)
  })

  it('returns only the given owner’s items (a shared device)', async () => {
    await enqueue(store, input({ owner: 'ann' }), 1)
    await enqueue(store, input({ owner: 'bob' }), 2)
    expect((await pending(store, 'ann')).map((x) => x.owner)).toEqual(['ann'])
    expect((await pending(store, 'bob')).map((x) => x.owner)).toEqual(['bob'])
    expect(await pending(store, 'nobody')).toEqual([])
  })

  it('orders oldest first, whatever order they were written in', async () => {
    await enqueue(store, input({ full: jpeg(3) }), 30)
    await enqueue(store, input({ full: jpeg(1) }), 10)
    await enqueue(store, input({ full: jpeg(2) }), 20)
    expect((await pending(store, 'ann')).map((x) => x.full.size)).toEqual([1, 2, 3])
  })

  it('includes failed items, so the Posting list can show Retry and Discard', async () => {
    await put(store, item({ state: 'failed', error: 'x' }))
    expect(await pending(store, 'ann')).toHaveLength(1)
  })
})

describe('retry', () => {
  it('puts a failed item back to processed and clears its signing fields and backoff', async () => {
    const f = await put(store, item({
      state: 'failed', shotId: '00000000-0000-4000-8000-000000000009', fullUrl: 'https://r2.test/a', thumbUrl: 'https://r2.test/b',
      expiresAt: 99, nextAttemptAt: 50, attempts: 4, error: 'invalid_object',
    }))
    await retry(store, f.id)
    const after = store.map.get(f.id)
    expect(after).toMatchObject({ state: 'processed', id: f.id, owner: 'ann' })
    for (const k of ['shotId', 'fullUrl', 'thumbUrl', 'expiresAt', 'nextAttemptAt'] as const) expect(after?.[k]).toBeUndefined()
    expect(after?.full).toBe(f.full)
    expect(after?.thumb).toBe(f.thumb)
  })

  it.each(['processed', 'signed', 'put'] as const)('leaves a %s item alone (only failed items retry)', async (state) => {
    const it1 = await put(store, item({ state, shotId: '00000000-0000-4000-8000-000000000009', fullUrl: 'https://r2.test/a', expiresAt: 99 }))
    const before = structuredClone({ ...it1, full: null, thumb: null })
    await retry(store, it1.id)
    expect({ ...store.map.get(it1.id), full: null, thumb: null }).toEqual(before)
  })

  it('does nothing for an unknown id', async () => {
    await expect(retry(store, 'nope')).resolves.toBeUndefined()
    expect(store.map.size).toBe(0)
  })
})

describe('discard', () => {
  it('deletes only the chosen item', async () => {
    const [a, b] = [await put(store, item()), await put(store, item())]
    await discard(store, a.id)
    expect([...store.map.keys()]).toEqual([b.id])
  })
  it('does nothing for an unknown id', async () => {
    await put(store, item())
    await discard(store, 'nope')
    expect(store.map.size).toBe(1)
  })
})

describe('enqueueAll', () => {
  /** A store whose nth `set` (1-based) throws, as a full disk or a blocked IndexedDB would. */
  const failingOn = (n: number) => {
    const s = memoryStore()
    let calls = 0
    const set = s.set
    s.set = async (id, it) => {
      calls += 1
      if (calls === n) throw new Error('QuotaExceededError')
      return set(id, it)
    }
    return s
  }
  const three = () => [input({ full: jpeg(1) }), input({ full: jpeg(2) }), input({ full: jpeg(3) })]

  it('saves every input and reports their indices with failed=false', async () => {
    expect(await enqueueAll(store, three(), 1)).toEqual({ saved: [0, 1, 2], failed: false })
    expect(store.map.size).toBe(3)
  })

  it('stops at the first failed write: saved=[0], failed=true, exactly one item stored, no throw-through', async () => {
    store = failingOn(2)
    expect(await enqueueAll(store, three(), 1)).toEqual({ saved: [0], failed: true })
    expect(store.map.size).toBe(1)
    expect([...store.map.values()][0]?.full.size).toBe(1)
  })

  it('a retry with only the unsaved inputs leaves three items in total, none twice', async () => {
    store = failingOn(2)
    const inputs = three()
    const first = await enqueueAll(store, inputs, 1)
    const rest = inputs.filter((_, i) => !first.saved.includes(i))
    expect(await enqueueAll(store, rest, 2)).toEqual({ saved: [0, 1], failed: false })
    expect(store.map.size).toBe(3)
    expect([...store.map.values()].map((x) => x.full.size).sort()).toEqual([1, 2, 3])
  })

  it('treats EXIF with a location key as a failed write: earlier inputs stay saved, later ones are not written', async () => {
    const inputs = [input({ full: jpeg(1) }), input({ full: jpeg(2), exif: { ...EXIF, GPSLatitude: [48, 51, 24] } }), input({ full: jpeg(3) })]
    expect(await enqueueAll(store, inputs, 1)).toEqual({ saved: [0], failed: true })
    expect([...store.map.values()].map((x) => x.full.size)).toEqual([1])
  })

  it('does nothing for an empty batch', async () => {
    expect(await enqueueAll(store, [], 1)).toEqual({ saved: [], failed: false })
  })
})
