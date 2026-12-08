import { beforeEach, describe, expect, it } from 'vitest'
import { flush, nextDelay } from '@/domains/shots/client/flush'
import type { QueueItem } from '@/domains/shots/client/queue'
import { fakeServer, item, json, memoryStore, put } from './support'

// Red first (S7, ruling 9). QueueItem gains `spinPending?: number`: how many confirm answers were 503 spin_pending.
// The 503 spin_pending tests fail now because flush treats it as a generic 503: it stops the run with
// 'stopped:unavailable' and sets no `spinPending`. The generic-503 and old-item tests are characterisation: they pass today.
const SHOT = '00000000-0000-4000-8000-0000000000aa'
const SPIN = '11111111-1111-4111-8111-111111111111'
const NOW = 1_800_000_000_000
let store = memoryStore()
let server = fakeServer()
const run = () => flush({ store, owner: 'ann', fetch: server.fetch, now: () => NOW, withLock: (r) => r() })
const use = (h: Parameters<typeof fakeServer>[0]) => { server = fakeServer(h) }
const stored = (it: QueueItem) => store.map.get(it.id) as (QueueItem & { spinPending?: number }) | undefined
const uploaded = (over: Record<string, unknown> = {}) =>
  put(store, item({ state: 'put', shotId: SHOT, links: [{ spinId: SPIN }], ...over } as Partial<QueueItem>))
const pendingAnswer = () => json(503, { error: 'spin_pending' })
beforeEach(() => { store = memoryStore(); use({}) })

describe('confirm answers 503 spin_pending', () => {
  it('backs that item off, keeps it put (no re-sign, same Shot id), counts it, and does not stop the run', async () => {
    const a = await uploaded()
    use({ confirm: pendingAnswer })
    expect(await run()).toBe('idle') // NOT 'stopped:unavailable': no "Uploads aren't working" banner
    expect(stored(a)).toMatchObject({ state: 'put', shotId: SHOT, attempts: 1, nextAttemptAt: NOW + nextDelay(0), spinPending: 1 })
    expect(server.of('sign')).toHaveLength(0)
  })

  it('carries on with the next item in the same run', async () => {
    const a = await uploaded()
    const b = await put(store, item({ state: 'put', shotId: '00000000-0000-4000-8000-0000000000bb', links: [{ assignmentSlug: 'c1/drill-a', techniques: [] }], createdAt: 5_000_000 }))
    use({ confirm: (c) => ((c.body as { shotId: string }).shotId === SHOT ? pendingAnswer() : json(200, {})) })
    expect(await run()).toBe('idle')
    expect(server.of('confirm')).toHaveLength(2)
    expect(store.map.has(b.id)).toBe(false) // the second item posted
    expect(store.map.has(a.id)).toBe(true) // the first waits
  })

  it('counts up across runs: the second answer leaves it queued, the third fails it with error spin_pending', async () => {
    const a = await uploaded({ spinPending: 1 })
    use({ confirm: pendingAnswer })
    await run()
    expect(stored(a)).toMatchObject({ state: 'put', spinPending: 2 })
    store.map.set(a.id, { ...stored(a)!, nextAttemptAt: undefined })
    expect(await run()).toBe('idle')
    expect(stored(a)).toMatchObject({ state: 'failed', error: 'spin_pending' })
    expect(stored(a)?.nextAttemptAt).toBeUndefined()
  })

  it('a failed spin_pending item is left alone by later runs (Retry and Discard are the user\'s)', async () => {
    const a = await uploaded({ state: 'failed', error: 'spin_pending', spinPending: 3 })
    use({ confirm: pendingAnswer })
    expect(await run()).toBe('idle')
    expect(server.calls).toHaveLength(0)
    expect(stored(a)).toMatchObject({ state: 'failed', error: 'spin_pending' })
  })

  it('an old queue item without spinPending still flows and starts counting at 1', async () => {
    const a = await uploaded()
    expect(stored(a)).not.toHaveProperty('spinPending')
    use({ confirm: pendingAnswer })
    await run()
    expect(stored(a)?.spinPending).toBe(1)
  })

  it('an old queue item without spinPending still posts when confirm answers 200', async () => {
    const a = await uploaded()
    expect(await run()).toBe('idle')
    expect(store.map.has(a.id)).toBe(false)
  })

  it('a successful confirm after one spin_pending still deletes the item', async () => {
    const a = await uploaded({ spinPending: 1 })
    expect(await run()).toBe('idle')
    expect(store.map.has(a.id)).toBe(false)
  })
})

describe('generic 503 is unchanged', () => {
  it('stops the run with stopped:unavailable, backs the item off and does not count spinPending', async () => {
    const a = await uploaded()
    use({ confirm: () => json(503, { error: 'r2_unavailable' }) })
    expect(await run()).toBe('stopped:unavailable')
    expect(stored(a)).toMatchObject({ state: 'put', attempts: 1, nextAttemptAt: NOW + nextDelay(0) })
    expect(stored(a)?.spinPending).toBeUndefined()
  })

  it('a bare 503 with no body also stops the run', async () => {
    await uploaded()
    use({ confirm: () => new Response(null, { status: 503 }) })
    expect(await run()).toBe('stopped:unavailable')
  })
})
