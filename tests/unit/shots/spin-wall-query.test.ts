import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// S5 red-first: `spinWall(spinId)` (shots/server/walls.ts) and the spin links `shotDetail` exposes. Same Supabase and
// R2 mocks as walls.test.ts. Rulings: a non-uuid returns [] (like a signed-out caller) without any query; the spin
// wall is oldest first (spec §3, ruling 6); `shotDetail` returns `spinIds` (owner only, [] for anyone else) and the
// lightbox route asks challenges' `spinPrompts` for their prompts (shot-detail-spin-route.test.ts).
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { spinWall, shotDetail } = await import('@/domains/shots')

const SPIN = '00000000-0000-4000-8000-0000000000a1'
type Chain = { chain: [string, ...unknown[]][] }
const chainOf = (c: Chain, m: string) => c.chain.filter(([name]) => name === m)
const wallQueries = () => db.of('shots', 'select').filter((c) => chainOf(c, 'select').some(([, cols]) => String(cols).includes('shot_links')))
const row = (id: string, createdAt = '2026-10-12T10:00:00Z', takenAt: string | null = null) => ({
  id, owner_id: USER_ID, created_at: createdAt, taken_at: takenAt, is_shared: false, is_hidden: false, shot_links: [{ spin_id: SPIN }],
})

beforeEach(() => {
  db.reset()
  resetR2()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('spinWall', () => {
  it.each([[undefined], [null], [42], [{}], [[SPIN]], [''], ['not-a-uuid'], ["'; drop table shots;--"], [`${SPIN}/../x`], ['composition/follow-me']])(
    'returns [] for the non-uuid input %j without querying or signing',
    async (input) => {
      expect(await spinWall(input)).toEqual([])
      expect(db.calls).toHaveLength(0)
      expect(r2.signGet).not.toHaveBeenCalled()
    },
  )
  it('returns [] without querying shots or signing when nobody is signed in (as assignmentWall does)', async () => {
    db.reset(null)
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    expect(await spinWall(SPIN)).toEqual([])
    expect(db.of('shots', 'select')).toHaveLength(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('queries the user’s own shots, inner-joined to shot_links on this spin, selecting taken_at for the outside-time check', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    await spinWall(SPIN)
    const q = wallQueries()
    expect(q).toHaveLength(1)
    const cols = String(chainOf(q[0]!, 'select')[0]?.[1])
    expect(cols).toContain('shot_links!inner')
    expect(cols).toContain('taken_at')
    expect(q[0]!.chain).toContainEqual(['eq', 'shot_links.spin_id', SPIN])
    expect(q[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
  })
  it('filters owner_id to the id getUser returns, not the session’s', async () => {
    db.reset({ id: OTHER_ID })
    db.results['shots.select'] = { rows: [] }
    await spinWall(SPIN)
    const owners = chainOf(wallQueries()[0]!, 'eq').filter(([, col]) => col === 'owner_id').map(([, , v]) => v)
    expect(owners).toEqual([OTHER_ID])
    expect(JSON.stringify(wallQueries()[0]!.chain)).not.toContain('forged-session-user')
  })
  it('orders oldest first: created_at ascending, then id', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    await spinWall(SPIN)
    const orders = chainOf(wallQueries()[0]!, 'order')
    expect(orders.map(([, col]) => col)).toEqual(['created_at', 'id'])
    for (const [, , opts] of orders) expect(opts).not.toMatchObject({ ascending: false })
  })
  it('maps the RLS rows to WallShots (taken date, share flags, no assignment slugs) with a thumb signed from the returned row’s own key', async () => {
    db.results['shots.select'] = { rows: [{ ...row(SHOT_A, '2026-10-12T10:00:00Z', '2026-10-11T08:00:00Z'), is_shared: true }] }
    expect(await spinWall(SPIN)).toEqual([
      {
        id: SHOT_A, createdAt: '2026-10-12T10:00:00Z', takenAt: '2026-10-11T08:00:00Z', isShared: true, isHidden: false, assignmentSlugs: [],
        thumbUrl: expect.stringContaining(shotKeys(USER_ID, SHOT_A).thumb),
      },
    ])
  })
  it('keeps the row order the query returned and never signs an id the select did not return', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A), row(SHOT_B, '2026-10-13T10:00:00Z')] }
    const wall = await spinWall(SPIN)
    expect(wall.map((s) => s.id)).toEqual([SHOT_A, SHOT_B])
    // shotImageUrls signs full + thumb per returned shot (as assignmentWall does): 2 shots, 4 signed keys, none for another id.
    expect(r2.signGet).toHaveBeenCalledTimes(4)
    const keys = r2.signGet.mock.calls.map(([k]) => String(k))
    expect(keys.filter((k) => k.includes(SHOT_A))).toHaveLength(2)
    expect(keys.filter((k) => k.includes(SHOT_B))).toHaveLength(2)
  })
  it('returns [] and signs nothing for an empty wall', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await spinWall(SPIN)).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('resolves with null thumbUrl when signing fails', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    r2.signGet.mockRejectedValue(new Error('R2 not configured'))
    expect((await spinWall(SPIN)).map((s) => s.thumbUrl)).toEqual([null])
  })
  it('throws, logging only the error code, when the query errors', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await spinWall(SPIN).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(vi.mocked(console.error).mock.calls.some((c) => c.some((a) => JSON.stringify(a) === JSON.stringify({ code: 'XX000' })))).toBe(true)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
})

describe('shotDetail with spin links', () => {
  const detailRow = (shotLinks: unknown[], ownerId = USER_ID) => ({
    id: SHOT_A, owner_id: ownerId, created_at: '2026-10-12T10:00:00Z', taken_at: null, is_shared: true, is_hidden: false,
    device_type: 'phone', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, shot_links: shotLinks,
  })
  const drillLink = { assignment_slug: 'composition/follow-me', techniques: ['composition/leading-lines'], spin_id: null }
  const spinLink = { assignment_slug: null, techniques: [], spin_id: SPIN }

  it('selects spin_id with the links', async () => {
    db.results['shots.select'] = { rows: [] }
    await shotDetail(SHOT_A)
    expect(String(chainOf(db.of('shots', 'select')[0]!, 'select')[0]?.[1])).toContain('spin_id')
  })
  it('gives the owner spinIds, and keeps spin links out of `links` (no null assignment slug)', async () => {
    db.results['shots.select'] = { rows: [detailRow([drillLink, spinLink])] }
    const d = await shotDetail(SHOT_A)
    expect(d).toMatchObject({ isOwner: true, spinIds: [SPIN], links: [{ assignmentSlug: 'composition/follow-me', techniques: ['composition/leading-lines'] }] })
  })
  it('gives a spin-only shot no `links` and its spinIds', async () => {
    db.results['shots.select'] = { rows: [detailRow([spinLink])] }
    expect(await shotDetail(SHOT_A)).toMatchObject({ links: [], spinIds: [SPIN] })
  })
  it('gives an assignment-only shot (rows without a spin_id key) spinIds []', async () => {
    db.results['shots.select'] = { rows: [detailRow([{ assignment_slug: 'composition/follow-me', techniques: [] }])] }
    expect(await shotDetail(SHOT_A)).toMatchObject({ spinIds: [], links: [{ assignmentSlug: 'composition/follow-me', techniques: [] }] })
  })
  it('never names a spin to a signed-in viewer who is not the owner of a shared shot', async () => {
    db.reset({ id: OTHER_ID })
    db.results['shots.select'] = { rows: [detailRow([drillLink, spinLink])] } // what a loose policy could return
    const d = await shotDetail(SHOT_A)
    expect(d).toMatchObject({ isOwner: false, spinIds: [] })
    expect(JSON.stringify(d)).not.toContain(SPIN)
  })
  it('never names a spin to a signed-out viewer', async () => {
    db.reset(null)
    db.results['shots.select'] = { rows: [detailRow([spinLink])] }
    const d = await shotDetail(SHOT_A)
    expect(d).toMatchObject({ isOwner: false, spinIds: [] })
    expect(JSON.stringify(d)).not.toContain(SPIN)
  })
})
