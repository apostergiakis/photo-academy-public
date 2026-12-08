import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flush, runOnce, type FlushResult } from '@/domains/shots/client/flush'
import type { QueueItem } from '@/domains/shots/client/queue'
import { fakeServer, item, memoryStore, put } from '../../shots/client/support'

// Red first (S7, contract 2, ruling 4 and 9). Two new seams in shots/client/flush.ts, both injected so shots never
// imports challenges:
//   runOnce(deps: { syncSpins: (signal: AbortSignal) => Promise<unknown>; flush: () => Promise<FlushResult>; timeoutMs?: number }): Promise<FlushResult>
//     awaits syncSpins (never throws; bounded by AbortSignal.timeout(timeoutMs), default 15 000), then flush; resolves flush's result.
//   FlushDeps.queuedSpinIds?: () => Promise<ReadonlySet<string>>   (optional: absent = nothing is queued)
// The runOnce tests fail now because runOnce is not exported ("is not a function"); the flush tests fail because
// flush ignores queuedSpinIds and posts the item.
const tick = () => new Promise((r) => setTimeout(r, 5))

describe('runOnce: spins sync before uploads', () => {
  it('awaits syncSpins to completion before flush starts', async () => {
    const order: string[] = []
    const result = await runOnce({
      syncSpins: async () => { order.push('sync:start'); await tick(); order.push('sync:end') },
      flush: async (): Promise<FlushResult> => { order.push('flush'); return 'idle' },
    })
    expect(order).toEqual(['sync:start', 'sync:end', 'flush'])
    expect(result).toBe('idle')
  })

  it("resolves flush's own result", async () => {
    expect(await runOnce({ syncSpins: async () => {}, flush: async () => 'stopped:offline' })).toBe('stopped:offline')
  })

  it('still runs flush when syncSpins throws', async () => {
    const f = vi.fn(async (): Promise<FlushResult> => 'idle')
    await expect(runOnce({ syncSpins: async () => { throw new Error('IndexedDB gone') }, flush: f })).resolves.toBe('idle')
    expect(f).toHaveBeenCalledOnce()
  })

  it('still runs flush when syncSpins throws synchronously', async () => {
    const f = vi.fn(async (): Promise<FlushResult> => 'idle')
    await runOnce({ syncSpins: () => { throw new Error('boom') }, flush: f })
    expect(f).toHaveBeenCalledOnce()
  })

  it('still runs flush when syncSpins hangs, after the timeout, and aborts its signal', async () => {
    let signal: AbortSignal | undefined
    const f = vi.fn(async (): Promise<FlushResult> => 'idle')
    await runOnce({ syncSpins: (s) => { signal = s; return new Promise(() => {}) }, flush: f, timeoutMs: 25 })
    expect(f).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(signal?.aborted).toBe(true))
  })

  it('does not call flush before the sync settled even when it takes a while (no early start)', async () => {
    const f = vi.fn(async (): Promise<FlushResult> => 'idle')
    const p = runOnce({ syncSpins: () => tick().then(tick), flush: f })
    await Promise.resolve()
    expect(f).not.toHaveBeenCalled()
    await p
  })
})

const SPIN = '11111111-1111-4111-8111-111111111111'
const SHOT = '00000000-0000-4000-8000-0000000000aa'
const NOW = 1_800_000_000_000
let store = memoryStore()
let server = fakeServer()
beforeEach(() => { store = memoryStore(); server = fakeServer() })
const run = (queued: string[] | null) =>
  flush({
    store, owner: 'ann', fetch: server.fetch, now: () => NOW, withLock: (r) => r(),
    ...(queued ? { queuedSpinIds: async () => new Set(queued) as ReadonlySet<string> } : {}),
  })
const stored = (it: QueueItem) => store.map.get(it.id)

describe('flush: an upload linked to a spin still in the local spin queue waits', () => {
  it('skips it: no request at all, attempts and backoff untouched, run ends idle', async () => {
    const a = await put(store, item({ links: [{ spinId: SPIN }] }))
    const before = structuredClone({ ...a, full: undefined, thumb: undefined })
    expect(await run([SPIN])).toBe('idle')
    expect(server.calls).toHaveLength(0)
    expect({ ...stored(a), full: undefined, thumb: undefined }).toEqual(before)
  })

  it('also holds an item whose blobs are already PUT (no confirm before the spin exists)', async () => {
    const a = await put(store, item({ state: 'put', shotId: SHOT, links: [{ spinId: SPIN }] }))
    expect(await run([SPIN])).toBe('idle')
    expect(server.calls).toHaveLength(0)
    expect(stored(a)).toMatchObject({ state: 'put', attempts: 0 })
  })

  it('carries on: a later item with no queued spin posts normally', async () => {
    const waiting = await put(store, item({ links: [{ spinId: SPIN }] }))
    const free = await put(store, item({ links: [{ assignmentSlug: 'c1/drill-a', techniques: [] }] }))
    expect(await run([SPIN])).toBe('idle')
    expect(store.map.has(free.id)).toBe(false)
    expect(store.map.has(waiting.id)).toBe(true)
    expect(server.of('confirm')).toHaveLength(1)
  })

  it('an item linked to a different spin that is not queued is not held', async () => {
    const a = await put(store, item({ links: [{ spinId: SPIN }] }))
    expect(await run(['22222222-2222-4222-8222-222222222222'])).toBe('idle')
    expect(store.map.has(a.id)).toBe(false)
    expect(server.of('confirm')).toHaveLength(1)
  })

  it('posts once the spin has left the queue', async () => {
    const a = await put(store, item({ links: [{ spinId: SPIN }] }))
    await run([SPIN])
    expect(store.map.has(a.id)).toBe(true)
    expect(await run([])).toBe('idle')
    expect(store.map.has(a.id)).toBe(false)
    expect(server.of('confirm')[0]?.body).toMatchObject({ links: [{ spinId: SPIN }] })
  })

  it('without queuedSpinIds (no spin queue) an item with a spin link posts as before', async () => {
    const a = await put(store, item({ links: [{ spinId: SPIN }] }))
    expect(await run(null)).toBe('idle')
    expect(store.map.has(a.id)).toBe(false)
  })
})

describe('shots/client/flush.ts keeps contexts apart', () => {
  it('imports nothing from the challenges context (the spin sync is injected)', () => {
    const src = readFileSync(join(process.cwd(), 'src/domains/shots/client/flush.ts'), 'utf8')
    expect(src).not.toMatch(/domains\/challenges|challenges\/client/)
  })
})
