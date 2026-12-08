import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { shootSpin } from '@/domains/challenges/domain/spin-model'

// S7 rework 1 (code-review MEDIUM 4). The Shoot this glue, extracted from SpinView so it runs in Node. Red first:
// `shootSpin` is not exported yet. Assumed signature, in domain/spin-model.ts (no next/react/idb imports):
//   shootSpin(c: {
//     mode: 'warm' | 'offline'; onLine: boolean; owner: string | null; body: { id: string }
//     post: (body) => Promise<{ status: number } | 'offline'>   // 'offline' or a throw = no connection
//     enqueue: (body) => Promise<void>
//   }): Promise<{ kind: 'saved'; id: string } | { kind: 'queued' } | { kind: 'error'; error: SaveError }>
// Navigation (finishSpinSave) stays in SpinView and runs only on `saved`, so a navigation throw can never queue.
const ID = '00000000-0000-4000-8000-0000000000a1'
const OWNER = '00000000-0000-4000-8000-0000000000aa'
const body = { id: ID, owner: OWNER }

function setup(over: Partial<Parameters<typeof shootSpin>[0]> = {}) {
  const post = vi.fn(async () => ({ status: 200 }) as { status: number } | 'offline')
  const enqueue = vi.fn(async () => {})
  const run = () => shootSpin({ mode: 'warm', onLine: true, owner: OWNER, body, post, enqueue, ...over })
  return { post, enqueue, run }
}

describe('shootSpin: warm and online', () => {
  it('a 200 saves: the outcome carries the spin id and nothing is queued', async () => {
    const t = setup()
    expect(await t.run()).toEqual({ kind: 'saved', id: ID })
    expect(t.post).toHaveBeenCalledWith(body)
    expect(t.enqueue).not.toHaveBeenCalled()
  })
  it('any 2xx saves', async () => {
    expect(await setup({ post: async () => ({ status: 201 }) }).run()).toEqual({ kind: 'saved', id: ID })
  })
  it('a thrown fetch queues the same body (the request may have arrived: the id makes the replay safe)', async () => {
    const t = setup({ post: async () => { throw new TypeError('Failed to fetch') } })
    expect(await t.run()).toEqual({ kind: 'queued' })
    expect(t.enqueue).toHaveBeenCalledWith(body)
  })
  it("a post that answers 'offline' queues", async () => {
    const t = setup({ post: async () => 'offline' })
    expect(await t.run()).toEqual({ kind: 'queued' })
    expect(t.enqueue).toHaveBeenCalledWith(body)
  })
  it('queuing failure after a lost connection is a store_failed error, not a throw', async () => {
    const t = setup({ post: async () => 'offline', enqueue: async () => { throw new Error('quota') } })
    expect(await t.run()).toEqual({ kind: 'error', error: 'store_failed' })
  })
  it.each([
    [400, 'invalid'], [401, 'unauthenticated'], [403, 'forbidden'], [429, 'rate_limited'], [500, 'server_error'], [404, 'server_error'],
  ] as const)('a %i maps through saveErrorFor to %s and never queues', async (status, error) => {
    const t = setup({ post: async () => ({ status }) })
    expect(await t.run()).toEqual({ kind: 'error', error })
    expect(t.enqueue).not.toHaveBeenCalled()
  })
})

describe('shootSpin: warm but the device is offline', () => {
  it('enqueues without posting', async () => {
    const t = setup({ onLine: false })
    expect(await t.run()).toEqual({ kind: 'queued' })
    expect(t.post).not.toHaveBeenCalled()
    expect(t.enqueue).toHaveBeenCalledWith(body)
  })
  it('an enqueue failure is store_failed', async () => {
    const t = setup({ onLine: false, enqueue: async () => { throw new Error('quota') } })
    expect(await t.run()).toEqual({ kind: 'error', error: 'store_failed' })
    expect(t.post).not.toHaveBeenCalled()
  })
})

describe('shootSpin: the offline page', () => {
  it('with a remembered owner it enqueues without posting, even if the browser says online', async () => {
    const t = setup({ mode: 'offline', onLine: true })
    expect(await t.run()).toEqual({ kind: 'queued' })
    expect(t.post).not.toHaveBeenCalled()
    expect(t.enqueue).toHaveBeenCalledWith(body)
  })
  it('with no known account it errors no_owner and enqueues nothing', async () => {
    const t = setup({ mode: 'offline', owner: null })
    expect(await t.run()).toEqual({ kind: 'error', error: 'no_owner' })
    expect(t.enqueue).not.toHaveBeenCalled()
    expect(t.post).not.toHaveBeenCalled()
  })
})

describe('SpinView uses shootSpin', () => {
  const source = readFileSync('src/domains/challenges/ui/SpinView.tsx', 'utf8')
  it('calls shootSpin, so navigation is outside the try that queues', () => {
    expect(source).toMatch(/shootSpin\(/)
  })
  it('no longer has an inline fetch of /api/spins', () => {
    expect(source).not.toMatch(/fetch\('\/api\/spins'/)
  })
})
