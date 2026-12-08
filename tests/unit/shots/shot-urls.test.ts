import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// secure-coding / ADR 0009: a signed GET exists only for a shot the caller's RLS select returned.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { shotImageUrls } = await import('@/domains/shots')

beforeEach(() => {
  db.reset()
  resetR2()
})

describe('shotImageUrls', () => {
  it('re-selects the ids through the user’s client and signs full and thumb for each returned row', async () => {
    db.results['shots.select'] = { rows: [{ id: SHOT_A, owner_id: USER_ID }] }
    const urls = await shotImageUrls([SHOT_A])
    const keys = shotKeys(USER_ID, SHOT_A)
    expect(db.of('shots', 'select')[0]?.chain).toContainEqual(['in', 'id', [SHOT_A]])
    expect(urls.get(SHOT_A)).toEqual({ full: expect.stringContaining(keys.full), thumb: expect.stringContaining(keys.thumb) })
    expect(r2.signGet).toHaveBeenCalledWith(keys.full)
    expect(r2.signGet).toHaveBeenCalledWith(keys.thumb)
  })

  it('omits an id the RLS select did not return and never signs its key', async () => {
    // B belongs to someone else: RLS hides the row, so only A comes back.
    db.results['shots.select'] = { rows: [{ id: SHOT_A, owner_id: USER_ID }] }
    const urls = await shotImageUrls([SHOT_A, SHOT_B])
    expect([...urls.keys()]).toEqual([SHOT_A])
    expect(urls.has(SHOT_B)).toBe(false)
    const foreign = shotKeys(OTHER_ID, SHOT_B)
    for (const [k] of r2.signGet.mock.calls) expect(String(k)).not.toContain(SHOT_B)
    expect(r2.signGet).not.toHaveBeenCalledWith(foreign.full)
    expect(r2.signGet).not.toHaveBeenCalledWith(foreign.thumb)
    expect(r2.signGet).not.toHaveBeenCalledWith(shotKeys(USER_ID, SHOT_B).full)
  })

  it('returns an empty map and signs nothing when RLS returns no rows', async () => {
    db.results['shots.select'] = { rows: [] }
    expect((await shotImageUrls([SHOT_B])).size).toBe(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('rejects when the shots select errors, and signs nothing', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const err = await shotImageUrls([SHOT_A]).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('returns an empty map for an empty id list and signs nothing', async () => {
    expect((await shotImageUrls([])).size).toBe(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('signs a shot another user may read (shared) with the owner’s keys from the returned row', async () => {
    db.results['shots.select'] = { rows: [{ id: SHOT_B, owner_id: OTHER_ID }] }
    const urls = await shotImageUrls([SHOT_B])
    expect(r2.signGet).toHaveBeenCalledWith(shotKeys(OTHER_ID, SHOT_B).full)
    expect(urls.get(SHOT_B)).toBeDefined()
  })
})
