import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// E3: the Everyone wall and its count. Contract the implementer must match (src/domains/shots/server/everyone.ts,
// both re-exported from `@/domains/shots`):
//   everyoneWall(assignmentSlug: string, device: 'all' | 'camera' | 'phone'): Promise<EveryoneShot[]>
//   EveryoneShot = WallShot & { deviceType: 'camera' | 'phone'; aperture: number | null; shutter: string | null; focalMm: number | null }
//   (camelCase, nullable as in the DB; they feed settingsCaption in shots/domain/everyone.ts. Whitelisted columns only:
//   the select never names lens, iso or any other EXIF column, and taken_at only as WallShot already does.)
//   everyoneCount(assignmentSlug: string): Promise<number>                                           (for the lesson rail link)
// Query shape on top of RLS: shots inner-joined to shot_links on the slug, .eq('is_shared', true).eq('is_hidden', false)
// .neq('owner_id', user.id); device_type filtered only for 'camera' or 'phone' (anything else is 'all'); newest first
// (created_at desc, then id desc). Signed out: [] / 0 with no query. A query error throws from the wall (code-only log) and
// degrades to 0 for the count, so the lesson page never breaks on a rail number.
// Supabase and R2 are mocked at the boundary; this fake has no RLS, so only the explicit filters are proven here.
// tests/db/{everyone,walls}-rls.test.ts prove the same functions against the real stack.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { everyoneWall, everyoneCount } = await import('@/domains/shots')

const SLUG = 'composition/follow-me'
const row = (id: string, ownerId = OTHER_ID, createdAt = '2026-10-12T10:00:00Z') => ({
  id,
  owner_id: ownerId,
  created_at: createdAt,
  taken_at: null,
  is_shared: true,
  is_hidden: false,
  device_type: 'camera',
  aperture: 11,
  shutter: '1/250',
  focal_mm: 18,
  shot_links: [{ assignment_slug: SLUG, techniques: [] as string[] }],
})
type Chain = { chain: [string, ...unknown[]][] }
const chainOf = (c: Chain, m: string) => c.chain.filter(([name]) => name === m)
const wallQueries = () => db.of('shots', 'select').filter((c) => chainOf(c, 'select').some(([, cols]) => String(cols).includes('shot_links')))
const hasFilter = (c: Chain, m: string, col: string, value: unknown) => c.chain.some(([name, k, v]) => name === m && k === col && v === value)

beforeEach(() => {
  db.reset()
  resetR2()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('everyoneWall', () => {
  it('returns [] and makes no query for a signed-out caller', async () => {
    db.reset(null)
    expect(await everyoneWall(SLUG, 'all')).toEqual([])
    expect(db.calls).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('queries shared, not hidden Shots of other users for the slug, on top of RLS', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    await everyoneWall(SLUG, 'all')
    const q = wallQueries()
    expect(q).toHaveLength(1)
    expect(String(chainOf(q[0]!, 'select')[0]?.[1])).toContain('shot_links!inner')
    expect(hasFilter(q[0]!, 'eq', 'shot_links.assignment_slug', SLUG)).toBe(true)
    expect(hasFilter(q[0]!, 'eq', 'is_shared', true)).toBe(true)
    expect(hasFilter(q[0]!, 'eq', 'is_hidden', false)).toBe(true)
    expect(hasFilter(q[0]!, 'neq', 'owner_id', USER_ID)).toBe(true)
    expect(hasFilter(q[0]!, 'eq', 'owner_id', USER_ID)).toBe(false) // never the caller's own Shots
  })

  it('orders newest first: created_at then id, both descending', async () => {
    db.results['shots.select'] = { rows: [] }
    await everyoneWall(SLUG, 'all')
    const orders = chainOf(wallQueries()[0]!, 'order')
    expect(orders.map(([, col]) => col)).toEqual(['created_at', 'id'])
    for (const [, , opts] of orders) expect(opts).toMatchObject({ ascending: false })
  })

  it.each([['camera'], ['phone']] as const)('the %s segment adds a device_type filter', async (device) => {
    db.results['shots.select'] = { rows: [] }
    await everyoneWall(SLUG, device)
    expect(hasFilter(wallQueries()[0]!, 'eq', 'device_type', device)).toBe(true)
  })

  it.each([['all'], ['drone'], [''], ['CAMERA'], ["camera' or 1=1"]])('the %j segment adds no device_type filter and never sends the value', async (device) => {
    db.results['shots.select'] = { rows: [] }
    await everyoneWall(SLUG, device as 'all')
    const q = wallQueries()[0]!
    expect(q.chain.some(([, col]) => col === 'device_type')).toBe(false)
    if (device && device !== 'all') expect(JSON.stringify(q.chain)).not.toContain(device)
  })

  it('returns the WallShot fields plus deviceType, aperture, shutter and focalMm, each thumb signed from the returned row owner key (not the caller)', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A, OTHER_ID)] }
    expect(await everyoneWall(SLUG, 'all')).toEqual([
      {
        id: SHOT_A,
        createdAt: '2026-10-12T10:00:00Z',
        takenAt: null,
        isShared: true,
        isHidden: false,
        assignmentSlugs: [SLUG],
        thumbUrl: expect.stringContaining(shotKeys(OTHER_ID, SHOT_A).thumb),
        deviceType: 'camera',
        aperture: 11,
        shutter: '1/250',
        focalMm: 18,
      },
    ])
  })

  it('keeps the settings nullable as in the DB (a phone Shot with no aperture, shutter or focal length)', async () => {
    db.results['shots.select'] = { rows: [{ ...row(SHOT_A), device_type: 'phone', aperture: null, shutter: null, focal_mm: null }] }
    expect(await everyoneWall(SLUG, 'all')).toEqual([expect.objectContaining({ deviceType: 'phone', aperture: null, shutter: null, focalMm: null })])
  })

  it('selects the caption columns and no other EXIF column (no lens, iso, GPS)', async () => {
    db.results['shots.select'] = { rows: [] }
    await everyoneWall(SLUG, 'all')
    const cols = String(chainOf(wallQueries()[0]!, 'select')[0]?.[1])
    for (const c of ['device_type', 'aperture', 'shutter', 'focal_mm']) expect(cols).toContain(c)
    for (const c of ['lens', 'iso', 'gps', 'latitude', 'longitude', '*']) expect(cols).not.toContain(c)
  })

  it('never signs a key for an id the RLS select did not return', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    const wall = await everyoneWall(SLUG, 'all')
    expect(wall.map((s) => s.id)).toEqual([SHOT_A])
    for (const [k] of r2.signGet.mock.calls) expect(String(k)).not.toContain(SHOT_B)
  })

  it('returns [] and signs nothing for an empty wall', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await everyoneWall(SLUG, 'all')).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('resolves with a null thumbUrl when signing fails', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    r2.signGet.mockRejectedValue(new Error('R2 not configured'))
    expect((await everyoneWall(SLUG, 'all'))[0]).toMatchObject({ id: SHOT_A, thumbUrl: null })
  })

  it('throws, logging only the error code, when the query errors', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await everyoneWall(SLUG, 'all').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(r2.signGet).not.toHaveBeenCalled()
  })
})

describe('everyoneCount (public export of @/domains/shots, for the lesson rail "See what friends shot (N)")', () => {
  it('returns 0 and makes no query for a signed-out caller', async () => {
    db.reset(null)
    expect(await everyoneCount(SLUG)).toBe(0)
    expect(db.calls).toEqual([])
  })

  it('counts, with a head request, the shared, not hidden Shots of other users linked to the slug', async () => {
    db.results['shots.count'] = { count: 3 }
    expect(await everyoneCount(SLUG)).toBe(3)
    const q = db.of('shots', 'count')
    expect(q).toHaveLength(1)
    expect(String(chainOf(q[0]!, 'select')[0]?.[1])).toContain('shot_links!inner')
    expect(chainOf(q[0]!, 'select')[0]?.[2]).toMatchObject({ count: 'exact', head: true })
    expect(hasFilter(q[0]!, 'eq', 'shot_links.assignment_slug', SLUG)).toBe(true)
    expect(hasFilter(q[0]!, 'eq', 'is_shared', true)).toBe(true)
    expect(hasFilter(q[0]!, 'eq', 'is_hidden', false)).toBe(true)
    expect(hasFilter(q[0]!, 'neq', 'owner_id', USER_ID)).toBe(true)
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('returns 0 when the count is null', async () => {
    db.results['shots.count'] = { count: null }
    expect(await everyoneCount(SLUG)).toBe(0)
  })

  it('degrades to 0 on a query error and logs only the code', async () => {
    db.results['shots.count'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    expect(await everyoneCount(SLUG)).toBe(0)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})
