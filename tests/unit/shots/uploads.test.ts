import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, r2, resetR2, SHOT_A } from './support'

// E1 confirm contract (client queue <-> confirm route <-> create_shot). confirmUpload parses the queue's body, and
// `isShared` (boolean, default false) travels to the database as p_is_shared. The server never sets is_hidden, and a
// client-sent owner or sharing column cannot reach the RPC. The rest of confirmUpload is in confirm-upload.test.ts.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { confirmUpload } = await import('@/domains/shots')

const exif = { deviceType: 'camera', takenAt: '2026-10-01T08:30:00Z', aperture: 1.8, shutter: '1/250', iso: 200, focalMm: 35, lens: 'Nikkor Z DX 16-50' }
const links = [{ assignmentSlug: 'c/framing', techniques: [] }]
/** The body flush posted before E1: no isShared. */
const preE1 = { shotId: SHOT_A, exif, links }
const rpcArgs = () => db.rpcs.filter((r) => r.fn === 'create_shot').map((r) => r.args as Record<string, unknown>)

beforeEach(() => {
  db.reset()
  resetR2()
  db.results['upload_grants.select'] = { rows: [{ shot_id: SHOT_A }] }
  db.results['shots.select'] = { rows: [] }
})

describe('confirmUpload: isShared reaches create_shot as p_is_shared', () => {
  it('isShared true passes p_is_shared true', async () => {
    expect(await confirmUpload({ ...preE1, isShared: true })).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcArgs()).toHaveLength(1)
    expect(rpcArgs()[0]).toHaveProperty('p_is_shared', true)
    expect(rpcArgs()[0]).toMatchObject({ p_id: SHOT_A, p_device_type: 'camera' })
  })

  it('isShared false passes p_is_shared false', async () => {
    expect(await confirmUpload({ ...preE1, isShared: false })).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcArgs()[0]).toHaveProperty('p_is_shared', false)
  })

  it('a pre-E1 queue body without isShared parses and posts private (p_is_shared false, never absent or null)', async () => {
    expect(await confirmUpload(preE1)).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcArgs()[0]).toHaveProperty('p_is_shared', false)
  })

  it.each([['the string "true"', 'true'], ['the number 1', 1], ['null', null], ['an object', {}], ['an array', [true]]])(
    'rejects isShared as %s with invalid and touches neither the database nor R2',
    async (_name, isShared) => {
      expect(await confirmUpload({ ...preE1, isShared })).toEqual({ ok: false, error: 'invalid' })
      expect(rpcArgs()).toHaveLength(0)
      expect(db.calls).toHaveLength(0)
      expect(r2.head).not.toHaveBeenCalled()
    },
  )
})

describe('confirmUpload: nothing but p_is_shared is added to the RPC', () => {
  it('drops isHidden, is_hidden, owner and owner_id from the body: no hidden or owner key reaches create_shot', async () => {
    expect(await confirmUpload({ ...preE1, isShared: true, isHidden: true, is_hidden: true, owner_id: 'x', ownerId: 'x', owner: 'x' })).toEqual({ ok: true, shotId: SHOT_A })
    const args = rpcArgs()[0]!
    expect(Object.keys(args).filter((k) => /hidden|owner/i.test(k))).toEqual([])
    expect(args).toHaveProperty('p_is_shared', true)
  })

  it('does not read the snake_case is_shared: only the queue field isShared counts', async () => {
    await confirmUpload({ ...preE1, is_shared: true })
    expect(rpcArgs()[0]).toHaveProperty('p_is_shared', false)
  })

  it('sends exactly the whitelist, the links and p_is_shared', async () => {
    await confirmUpload({ ...preE1, isShared: true })
    expect(Object.keys(rpcArgs()[0]!).sort()).toEqual(
      ['p_aperture', 'p_device_type', 'p_focal_mm', 'p_id', 'p_is_shared', 'p_iso', 'p_lens', 'p_links', 'p_shutter', 'p_taken_at'],
    )
  })

  it('an existing Shot answers ok without a second create_shot, so a retry cannot flip the first isShared', async () => {
    db.results['shots.select'] = { rows: [{ id: SHOT_A }] }
    expect(await confirmUpload({ ...preE1, isShared: true })).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcArgs()).toHaveLength(0)
  })
})
