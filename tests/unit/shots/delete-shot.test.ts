import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, r2, resetR2, SHOT_A, USER_ID } from './support'

// Result codes: see the header of request-uploads.test.ts. Success is { ok: true }.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { deleteShot } = await import('@/domains/shots')

const keys = shotKeys(USER_ID, SHOT_A)
const rowDeletes = () => db.of('shots', 'delete')

beforeEach(() => {
  db.reset()
  resetR2()
  db.results['shots.select'] = { rows: [{ id: SHOT_A, owner_id: USER_ID }] }
})

describe('deleteShot', () => {
  it('refuses without a verified user (getUser) and touches nothing', async () => {
    db.user = null
    expect(await deleteShot(SHOT_A)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(r2.remove).not.toHaveBeenCalled()
    expect(db.calls).toHaveLength(0)
  })

  it.each(['nope', '', undefined, null, 42, { id: SHOT_A }])('rejects the shot id %j with invalid and touches nothing', async (id) => {
    expect(await deleteShot(id)).toEqual({ ok: false, error: 'invalid' })
    expect(r2.remove).not.toHaveBeenCalled()
    expect(rowDeletes()).toHaveLength(0)
  })

  it('answers not_found when RLS returns no row (foreign or unknown id), removes no object and deletes no row', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await deleteShot(SHOT_A)).toEqual({ ok: false, error: 'not_found' })
    expect(r2.remove).not.toHaveBeenCalled()
    expect(rowDeletes()).toHaveLength(0)
  })

  it('removes the full and thumb objects, then deletes the row through the user’s client', async () => {
    expect(await deleteShot(SHOT_A)).toEqual({ ok: true })
    expect(r2.remove).toHaveBeenCalledTimes(2)
    expect(rowDeletes()).toHaveLength(1)
    expect(rowDeletes()[0]?.chain).toContainEqual(['eq', 'id', SHOT_A])
    const del = db.order.indexOf('db.delete')
    expect(del).toBeGreaterThan(-1)
    expect(db.order.indexOf(`r2.remove:${keys.full}`)).toBeGreaterThan(-1)
    expect(db.order.indexOf(`r2.remove:${keys.thumb}`)).toBeGreaterThan(-1)
    expect(db.order.indexOf(`r2.remove:${keys.full}`)).toBeLessThan(del)
    expect(db.order.indexOf(`r2.remove:${keys.thumb}`)).toBeLessThan(del)
  })

  it('selects only rows owned by the caller (owner_id filter on top of RLS)', async () => {
    await deleteShot(SHOT_A)
    const chain = db.of('shots', 'select')[0]?.chain
    expect(chain).toContainEqual(['eq', 'id', SHOT_A])
    expect(chain).toContainEqual(['eq', 'owner_id', USER_ID])
  })

  it('answers server_error when the select errors, with no R2 removal, no delete and no database text', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await deleteShot(SHOT_A)
    expect(r).toEqual({ ok: false, error: 'server_error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
    expect(r2.remove).not.toHaveBeenCalled()
    expect(rowDeletes()).toHaveLength(0)
  })

  it('answers server_error when the row delete errors after the objects were removed, with no database text', async () => {
    db.results['shots.delete'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await deleteShot(SHOT_A)
    expect(r).toEqual({ ok: false, error: 'server_error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
  })

  it('derives the keys from the row’s owner and id, never from the request', async () => {
    await deleteShot(SHOT_A.toUpperCase())
    // an uppercase id fails the canonical-uuid rule or is lowercased; either way no foreign key is ever removed
    for (const [k] of r2.remove.mock.calls) expect([keys.full, keys.thumb]).toContain(k)
  })

  it('when R2 removal fails, answers r2_error and leaves the row (no delete) so the user can retry', async () => {
    r2.remove.mockRejectedValue(new Error('R2 DELETE failed: 500'))
    expect(await deleteShot(SHOT_A)).toEqual({ ok: false, error: 'r2_error' })
    expect(rowDeletes()).toHaveLength(0)
  })

  it('when the thumb removal fails after the full succeeded, the row is still not deleted', async () => {
    r2.remove.mockImplementation(async (k: string) => {
      if (k === keys.thumb) throw new Error('R2 DELETE failed: 500')
    })
    expect(await deleteShot(SHOT_A)).toMatchObject({ ok: false, error: 'r2_error' })
    expect(rowDeletes()).toHaveLength(0)
  })

  it('R2 not configured answers r2_unavailable and leaves the row', async () => {
    r2.remove.mockRejectedValue(new Error('R2 not configured: R2_BUCKET'))
    expect(await deleteShot(SHOT_A)).toEqual({ ok: false, error: 'r2_unavailable' })
    expect(rowDeletes()).toHaveLength(0)
  })
})
