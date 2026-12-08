import { describe, expect, it, vi } from 'vitest'
import { clearOnSignOut } from '@/domains/challenges/client/deck-cache'

// Red first: clearOnSignOut does not exist yet (S7, ruling 7). Assumed signature, exported from deck-cache.ts:
//   clearOnSignOut(deps: { clearDecks: () => Promise<unknown>; forgetOwner: () => Promise<unknown>; timeoutMs?: number }): Promise<void>
// It never rejects and never waits longer than timeoutMs (default 1000), so the Log out form always submits.
const never = () => new Promise<never>(() => {})

describe('clearOnSignOut', () => {
  it('runs both clears before it resolves', async () => {
    const done: string[] = []
    await clearOnSignOut({ clearDecks: async () => void done.push('decks'), forgetOwner: async () => void done.push('owner') })
    expect(done.sort()).toEqual(['decks', 'owner'])
  })

  it('resolves within the timeout when clearing hangs', async () => {
    const t0 = Date.now()
    await clearOnSignOut({ clearDecks: never, forgetOwner: never, timeoutMs: 30 })
    expect(Date.now() - t0).toBeLessThan(500)
  })

  it('resolves when one clear hangs and the other works (the working one still ran)', async () => {
    const forget = vi.fn(async () => {})
    await clearOnSignOut({ clearDecks: never, forgetOwner: forget, timeoutMs: 30 })
    expect(forget).toHaveBeenCalledOnce()
  })

  it('resolves, not rejects, when a clear throws, and still runs the other', async () => {
    const forget = vi.fn(async () => {})
    await expect(clearOnSignOut({ clearDecks: async () => { throw new Error('IndexedDB blocked') }, forgetOwner: forget })).resolves.toBeUndefined()
    expect(forget).toHaveBeenCalledOnce()
  })

  it('resolves, not rejects, when a clear throws synchronously', async () => {
    await expect(clearOnSignOut({ clearDecks: () => { throw new Error('no indexedDB') }, forgetOwner: async () => {} })).resolves.toBeUndefined()
  })
})
