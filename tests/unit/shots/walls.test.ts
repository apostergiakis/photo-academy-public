import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { extraName, fillSlots, lessonThumbName, mergeWall, shotDate, slotName, wallShotTitle, type WallShot } from '@/domains/shots/domain/walls'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// L6: pure wall rules, then the RLS-scoped wall queries with Supabase and R2 mocked at the boundary (ADR 0009:
// a signed GET exists only for a row the caller's own select returned).

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { assignmentWall, lessonWall, shotDetail } = await import('@/domains/shots')

const shot = (id: string, createdAt = '2026-10-12T10:00:00Z', takenAt: string | null = null, assignmentSlugs: string[] = []): WallShot => ({ id, createdAt, takenAt, assignmentSlugs, thumbUrl: null })
const ids = (xs: (WallShot | null)[]) => xs.map((x) => x?.id ?? null)

describe('fillSlots', () => {
  it('fills slot n with shot n in the given order and pads the rest with null', () => {
    const r = fillSlots([shot('a'), shot('b')], 3)
    expect(ids(r.slots)).toEqual(['a', 'b', null])
    expect(r.extras).toEqual([])
    expect(r.progressLabel).toBe('2 of 3 shots')
  })
  it('gives an empty wall required null slots and "0 of 3 shots"', () => {
    const r = fillSlots([], 3)
    expect(r.slots).toEqual([null, null, null])
    expect(r.progressLabel).toBe('0 of 3 shots')
  })
  it('uses the singular for one required shot, filled or not', () => {
    expect(fillSlots([], 1).progressLabel).toBe('0 of 1 shot')
    expect(fillSlots([shot('a')], 1).progressLabel).toBe('1 of 1 shot')
  })
  it('keeps slots at the required length when every slot is filled and extras are empty', () => {
    const r = fillSlots([shot('a'), shot('b'), shot('c')], 3)
    expect(ids(r.slots)).toEqual(['a', 'b', 'c'])
    expect(r.extras).toEqual([])
    expect(r.progressLabel).toBe('3 of 3 shots')
  })
  it('sends shots beyond the required count to extras and caps the progress at the required count', () => {
    const r = fillSlots([shot('a'), shot('b'), shot('c'), shot('d'), shot('e')], 3)
    expect(r.slots).toHaveLength(3)
    expect(ids(r.slots)).toEqual(['a', 'b', 'c'])
    expect(ids(r.extras)).toEqual(['d', 'e'])
    expect(r.progressLabel).toBe('3 of 3 shots')
    expect(r.progressLabel).not.toContain('5 of')
  })
})

describe('mergeWall', () => {
  it('dedupes by id and sorts by createdAt, then id', () => {
    const early = shot('b', '2026-10-10T09:00:00Z')
    const tieLow = shot('a', '2026-10-12T10:00:00Z')
    const tieHigh = shot('c', '2026-10-12T10:00:00Z')
    const merged = mergeWall([tieHigh, early], [tieLow, { ...early }])
    expect(merged.map((s) => s.id)).toEqual(['b', 'a', 'c'])
  })
  it('keeps distinct ids distinct and returns an empty list for two empty walls', () => {
    expect(mergeWall([shot('a')], [shot('b', '2026-10-13T00:00:00Z')])).toHaveLength(2)
    expect(mergeWall([], [])).toEqual([])
  })
})

describe('wall names (spec §5)', () => {
  it('shotDate uses taken_at when present, else created_at, formatted day month year', () => {
    expect(shotDate({ takenAt: '2026-10-11T08:00:00Z', createdAt: '2026-10-12T10:00:00Z' })).toBe('11 October 2026')
    expect(shotDate({ takenAt: null, createdAt: '2026-10-12T10:00:00Z' })).toBe('12 October 2026')
  })
  it('slotName is "Shot n of M, date"', () => {
    expect(slotName(1, 3, '12 October 2026')).toBe('Shot 1 of 3, 12 October 2026')
    expect(slotName(3, 3, '1 January 2027')).toBe('Shot 3 of 3, 1 January 2027')
  })
  it('extraName is "Shot n, date" with n continuing past the required count', () => {
    expect(extraName(4, '12 October 2026')).toBe('Shot 4, 12 October 2026')
  })
  it('lessonThumbName is "<Assignment title>, date"', () => {
    expect(lessonThumbName('Follow me', '12 October 2026')).toBe('Follow me, 12 October 2026')
  })
})

describe('wallShotTitle (rework 2): lesson thumb title', () => {
  const titles = new Map([
    ['c/a', 'Title A'],
    ['c/b', 'Title B'],
  ])
  it('uses the title of the first slug that is one of this lesson’s assignments, in slug order', () => {
    expect(wallShotTitle(['c/a', 'c/b'], titles, 'Lesson')).toBe('Title A')
    expect(wallShotTitle(['c/b', 'c/a'], titles, 'Lesson')).toBe('Title B')
  })
  it('skips slugs that are not this lesson’s assignments, even when they come first', () => {
    expect(wallShotTitle(['other/x', 'c/b'], titles, 'Lesson')).toBe('Title B')
  })
  it('falls back to the lesson title for a shot with no link slugs', () => {
    expect(wallShotTitle([], titles, 'Lesson')).toBe('Lesson')
  })
  it('falls back to the lesson title when no slug is one of this lesson’s assignments', () => {
    expect(wallShotTitle(['other/x', 'other/y'], titles, 'Lesson')).toBe('Lesson')
    expect(wallShotTitle(['c/a'], new Map(), 'Lesson')).toBe('Lesson')
  })
})

describe('mergeWall (rework)', () => {
  it('unions the link slugs of a shot found by both lesson queries, without duplicates', () => {
    const merged = mergeWall([shot('a', '2026-10-12T10:00:00Z', null, ['c/x', 'c/y'])], [shot('a', '2026-10-12T10:00:00Z', null, ['c/y', 'c/z'])])
    expect(merged).toHaveLength(1)
    expect([...merged[0]!.assignmentSlugs].sort()).toEqual(['c/x', 'c/y', 'c/z'])
  })
  it('keeps takenAt and still orders by createdAt, not by takenAt', () => {
    const late = shot('a', '2026-10-13T10:00:00Z', '2026-01-01T00:00:00Z')
    const early = shot('b', '2026-10-12T10:00:00Z', '2026-12-31T00:00:00Z')
    const merged = mergeWall([late], [early])
    expect(merged.map((s) => s.id)).toEqual(['b', 'a'])
    expect(merged.map((s) => s.takenAt)).toEqual(['2026-12-31T00:00:00Z', '2026-01-01T00:00:00Z'])
  })
})

// Contract change (L6 rework): wall rows carry taken_at and the shot's link slugs.
const row = (id: string, ownerId = USER_ID, createdAt = '2026-10-12T10:00:00Z', takenAt: string | null = null, slugs = ['composition/follow-me']) => ({
  id,
  owner_id: ownerId,
  created_at: createdAt,
  taken_at: takenAt,
  shot_links: slugs.map((assignment_slug) => ({ assignment_slug, techniques: [] as string[] })),
})
const chainOf = (c: { chain: [string, ...unknown[]][] }, m: string) => c.chain.filter(([name]) => name === m)
const wallQueries = () => db.of('shots', 'select').filter((c) => chainOf(c, 'select').some(([, cols]) => String(cols).includes('shot_links')))

beforeEach(() => {
  db.reset()
  resetR2()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('assignmentWall', () => {
  it('queries shots through the user’s client, inner-joined to shot_links on the assignment slug, ordered created_at then id', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    await assignmentWall('composition/follow-me')
    const q = wallQueries()
    expect(q).toHaveLength(1)
    expect(String(chainOf(q[0]!, 'select')[0]?.[1])).toContain('shot_links!inner')
    expect(q[0]!.chain).toContainEqual(['eq', 'shot_links.assignment_slug', 'composition/follow-me'])
    expect(chainOf(q[0]!, 'order').map(([, col]) => col)).toEqual(['created_at', 'id'])
  })
  it('returns the RLS rows as WallShots with a thumb signed from the returned row’s own keys', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    const wall = await assignmentWall('composition/follow-me')
    expect(wall).toEqual([{ id: SHOT_A, createdAt: '2026-10-12T10:00:00Z', takenAt: null, assignmentSlugs: ['composition/follow-me'], thumbUrl: expect.stringContaining(shotKeys(USER_ID, SHOT_A).thumb) }])
  })
  it('never signs a key for an id the RLS select did not return, and the foreign id is absent', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] } // B is another user's: RLS hides it
    const wall = await assignmentWall('composition/follow-me')
    expect(wall.map((s) => s.id)).toEqual([SHOT_A])
    for (const [k] of r2.signGet.mock.calls) {
      expect(String(k)).toContain(SHOT_A)
      expect(String(k)).not.toContain(SHOT_B)
      expect(String(k)).not.toContain(OTHER_ID)
    }
  })
  it('returns [] and signs nothing for an empty wall', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await assignmentWall('composition/follow-me')).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('resolves with null thumbUrl when signing fails, including "R2 not configured"', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    r2.signGet.mockRejectedValue(new Error('R2 not configured'))
    const wall = await assignmentWall('composition/follow-me')
    expect(wall).toEqual([{ id: SHOT_A, createdAt: '2026-10-12T10:00:00Z', takenAt: null, assignmentSlugs: ['composition/follow-me'], thumbUrl: null }])
  })
  it('throws, logging only the error code, when the query errors', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await assignmentWall('composition/follow-me').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(vi.mocked(console.error).mock.calls.some((c) => c.some((a) => JSON.stringify(a) === JSON.stringify({ code: 'XX000' })))).toBe(true)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
})

describe('lessonWall', () => {
  it('runs a drill query (in on assignment slugs) and a capstone query (contains the lesson slug as technique)', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    await lessonWall('composition/leading-lines', ['composition/drill-a', 'composition/drill-b'])
    const q = wallQueries()
    expect(q).toHaveLength(2)
    expect(q.some((c) => c.chain.some(([m, col, v]) => m === 'in' && col === 'shot_links.assignment_slug' && JSON.stringify(v) === JSON.stringify(['composition/drill-a', 'composition/drill-b'])))).toBe(true)
    expect(q.some((c) => c.chain.some(([m, col, v]) => m === 'contains' && col === 'shot_links.techniques' && JSON.stringify(v) === JSON.stringify(['composition/leading-lines'])))).toBe(true)
  })
  it('skips the assignment-slug query when the lesson has no assignments, keeping the technique query', async () => {
    db.results['shots.select'] = { rows: [] }
    await lessonWall('composition/leading-lines', [])
    const q = wallQueries()
    expect(q).toHaveLength(1)
    expect(q[0]!.chain.some(([m]) => m === 'contains')).toBe(true)
    expect(q.some((c) => c.chain.some(([m, col]) => m === 'in' && col === 'shot_links.assignment_slug'))).toBe(false)
  })
  it('merges both queries: a shot found by both appears once, in createdAt then id order', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_B, USER_ID, '2026-10-13T10:00:00Z'), row(SHOT_A, USER_ID, '2026-10-12T10:00:00Z')] }
    const wall = await lessonWall('composition/leading-lines', ['composition/drill-a'])
    expect(wall.map((s) => s.id)).toEqual([SHOT_A, SHOT_B])
  })
  it('returns [] and signs nothing when neither query returns a row', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await lessonWall('composition/leading-lines', ['composition/drill-a'])).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('resolves with null thumbUrl when R2 signing throws', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    r2.signGet.mockRejectedValue(new Error('R2 not configured'))
    const wall = await lessonWall('composition/leading-lines', ['composition/drill-a'])
    expect(wall.map((s) => s.thumbUrl)).toEqual([null])
  })
  it('throws when a query errors, without leaking the database text', async () => {
    db.results['shots.select'] = { error: { code: '42501', message: 'secret-db-text' } }
    const err = await lessonWall('composition/leading-lines', ['composition/drill-a']).catch((e: unknown) => e)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(vi.mocked(console.error).mock.calls.some((c) => c.some((a) => JSON.stringify(a) === JSON.stringify({ code: '42501' })))).toBe(true)
  })
})

describe('wall rows (rework)', () => {
  it('assignmentWall selects taken_at and the link slug, and maps them to takenAt and assignmentSlugs', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A, USER_ID, '2026-10-12T10:00:00Z', '2026-10-11T08:00:00Z', ['composition/follow-me'])] }
    const wall = await assignmentWall('composition/follow-me')
    const cols = String(chainOf(wallQueries()[0]!, 'select')[0]?.[1])
    expect(cols).toContain('taken_at')
    expect(cols).toContain('assignment_slug')
    expect(wall[0]).toMatchObject({ createdAt: '2026-10-12T10:00:00Z', takenAt: '2026-10-11T08:00:00Z', assignmentSlugs: ['composition/follow-me'] })
  })
  it('lessonWall selects taken_at and the link slug in both queries', async () => {
    db.results['shots.select'] = { rows: [] }
    await lessonWall('composition/leading-lines', ['composition/drill-a'])
    const q = wallQueries()
    expect(q).toHaveLength(2)
    for (const c of q) {
      const cols = String(chainOf(c, 'select')[0]?.[1])
      expect(cols).toContain('taken_at')
      expect(cols).toContain('assignment_slug')
    }
  })
  it('lessonWall keeps ordering by created_at, id even when taken_at differs', async () => {
    db.results['shots.select'] = {
      rows: [row(SHOT_A, USER_ID, '2026-10-13T10:00:00Z', '2026-01-01T00:00:00Z'), row(SHOT_B, USER_ID, '2026-10-12T10:00:00Z', '2026-12-01T00:00:00Z')],
    }
    const wall = await lessonWall('composition/leading-lines', ['composition/drill-a'])
    expect(wall.map((s) => s.id)).toEqual([SHOT_B, SHOT_A])
  })
})

describe('owner scope (rework): walls ask for the signed-in user’s own shots, whatever RLS would also allow', () => {
  const ownerEqs = (c: { chain: [string, ...unknown[]][] }) => chainOf(c, 'eq').filter(([, col]) => col === 'owner_id').map(([, , v]) => v)

  it('assignmentWall filters owner_id to the getUser id', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    await assignmentWall('composition/follow-me')
    expect(ownerEqs(wallQueries()[0]!)).toEqual([USER_ID])
  })
  it('assignmentWall uses the id getUser returns, not the session’s or a constant', async () => {
    db.reset({ id: OTHER_ID })
    db.results['shots.select'] = { rows: [] }
    await assignmentWall('composition/follow-me')
    expect(ownerEqs(wallQueries()[0]!)).toEqual([OTHER_ID])
    expect(JSON.stringify(wallQueries()[0]!.chain)).not.toContain('forged-session-user')
  })
  it('lessonWall filters owner_id on both queries', async () => {
    db.results['shots.select'] = { rows: [] }
    await lessonWall('composition/leading-lines', ['composition/drill-a'])
    const q = wallQueries()
    expect(q).toHaveLength(2)
    for (const c of q) expect(ownerEqs(c)).toEqual([USER_ID])
  })
  it('lessonWall filters owner_id on the technique query when there are no assignments', async () => {
    db.reset({ id: OTHER_ID })
    db.results['shots.select'] = { rows: [] }
    await lessonWall('composition/leading-lines', [])
    expect(ownerEqs(wallQueries()[0]!)).toEqual([OTHER_ID])
  })
  it('assignmentWall returns [] without querying shots or signing when nobody is signed in', async () => {
    db.reset(null)
    db.results['shots.select'] = { rows: [row(SHOT_A, OTHER_ID)] }
    expect(await assignmentWall('composition/follow-me')).toEqual([])
    expect(db.of('shots', 'select')).toHaveLength(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('lessonWall returns [] without querying shots or signing when nobody is signed in', async () => {
    db.reset(null)
    db.results['shots.select'] = { rows: [row(SHOT_A, OTHER_ID)] }
    expect(await lessonWall('composition/leading-lines', ['composition/drill-a'])).toEqual([])
    expect(db.of('shots', 'select')).toHaveLength(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('shotDetail stays RLS-only: it adds no owner_id filter', async () => {
    db.results['shots.select'] = { rows: [] }
    await shotDetail(SHOT_A)
    expect(ownerEqs(db.of('shots', 'select')[0]!)).toEqual([])
  })
})

describe('shotDetail', () => {
  const detailRow = {
    ...row(SHOT_A),
    taken_at: '2026-10-11T08:00:00Z',
    device_type: 'camera',
    aperture: 2.8,
    shutter: '1/320',
    iso: 100,
    focal_mm: 50,
    lens: 'Nikkor 50',
    shot_links: [{ assignment_slug: 'composition/follow-me', techniques: ['composition/leading-lines'] }],
  }

  it.each([[undefined], [null], [42], [{}], [[SHOT_A]], [''], ['not-a-uuid'], ["'; drop table shots;--"], [`${SHOT_A}/../x`]])(
    'returns null for the non-uuid input %j without touching the database or signing',
    async (input) => {
      expect(await shotDetail(input)).toBeNull()
      expect(db.calls).toHaveLength(0)
      expect(r2.signGet).not.toHaveBeenCalled()
    },
  )
  it('returns the shot columns, its links and a full URL signed from the returned row', async () => {
    db.results['shots.select'] = { rows: [detailRow] }
    const d = await shotDetail(SHOT_A)
    expect(d).toMatchObject({
      id: SHOT_A,
      taken_at: '2026-10-11T08:00:00Z',
      device_type: 'camera',
      aperture: 2.8,
      shutter: '1/320',
      iso: 100,
      focal_mm: 50,
      lens: 'Nikkor 50',
      links: [{ assignmentSlug: 'composition/follow-me', techniques: ['composition/leading-lines'] }],
      fullUrl: expect.stringContaining(shotKeys(USER_ID, SHOT_A).full),
    })
    expect(db.of('shots', 'select')[0]?.chain).toContainEqual(['eq', 'id', SHOT_A])
  })
  it('returns null and signs nothing when RLS returns no row (other user’s or unknown id)', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await shotDetail(SHOT_B)).toBeNull()
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('resolves with a null fullUrl and the details intact when R2 signing throws', async () => {
    db.results['shots.select'] = { rows: [detailRow] }
    r2.signGet.mockRejectedValue(new Error('R2 not configured'))
    const d = await shotDetail(SHOT_A)
    expect(d).toMatchObject({ id: SHOT_A, iso: 100, fullUrl: null })
  })
  it('throws, logging only the error code, when the select errors', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await shotDetail(SHOT_A).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(vi.mocked(console.error).mock.calls.some((c) => c.some((a) => JSON.stringify(a) === JSON.stringify({ code: 'XX000' })))).toBe(true)
  })
})
