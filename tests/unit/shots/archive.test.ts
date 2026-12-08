import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// L8: the My shots queries with Supabase and R2 mocked at the boundary. The user's own client does the reading
// (owner_id filter on top of RLS); a signed GET exists only for rows that query returned (ADR 0009).

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { myShots, shotCount, sharedShotCount } = await import('@/domains/shots/server/archive')

// E1 adds `shared: boolean` to ArchiveFilters. A variable (not a literal) is passed below, so this compiles before the field exists.
const NONE = { course: null, assignment: null, device: null, shared: false } as const
const SHARED = { ...NONE, shared: true }
const row = (id: string, createdAt = '2026-10-12T10:00:00Z', slugs: string[] = ['composition/follow-me'], ownerId = USER_ID) => ({
  id,
  owner_id: ownerId,
  created_at: createdAt,
  taken_at: null,
  device_type: 'camera',
  shot_links: slugs.map((assignment_slug) => ({ assignment_slug })),
})
const chainOf = (c: { chain: [string, ...unknown[]][] }, m: string) => c.chain.filter(([name]) => name === m)
const archiveQueries = () => db.of('shots', 'select').filter((c) => chainOf(c, 'select').some(([, cols]) => String(cols).includes('shot_links')))
const selectCols = () => String(chainOf(archiveQueries()[0]!, 'select')[0]?.[1])

beforeEach(() => {
  db.reset()
  resetR2()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('myShots: query shape', () => {
  beforeEach(() => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
  })

  it('reads through the user’s client, filtered to owner_id = the verified user, newest first (created_at desc, then id desc)', async () => {
    await myShots(NONE)
    const q = archiveQueries()
    expect(q).toHaveLength(1)
    expect(q[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    const orders = chainOf(q[0]!, 'order')
    expect(orders.map(([, col]) => col)).toEqual(['created_at', 'id'])
    expect(orders.map(([, , opts]) => (opts as { ascending?: boolean } | undefined)?.ascending)).toEqual([false, false])
  })

  it('selects the id, created_at, taken_at and link slugs, and no key, owner path or GPS column', async () => {
    await myShots(NONE)
    for (const col of ['id', 'created_at', 'taken_at', 'shot_links', 'assignment_slug']) expect(selectCols()).toContain(col)
    expect(selectCols()).not.toMatch(/gps|lat|lon|key/i)
  })

  it('with no filter does not inner-join the links, so a Shot with no assignment link still shows in the archive', async () => {
    await myShots(NONE)
    expect(selectCols()).not.toContain('!inner')
    expect(archiveQueries()[0]!.chain.some(([m, col]) => m !== 'order' && String(col).startsWith('shot_links.'))).toBe(false)
    expect(archiveQueries()[0]!.chain.some(([m, col]) => m === 'eq' && col === 'device_type')).toBe(false)
  })

  it('filters a course by the assignment slug prefix "<course>/" on the inner-joined links', async () => {
    await myShots({ ...NONE, course: 'composition' })
    const q = archiveQueries()[0]!
    expect(selectCols()).toContain('shot_links!inner')
    expect(chainOf(q, 'like')).toContainEqual(['like', 'shot_links.assignment_slug', 'composition/%'])
    expect(chainOf(q, 'eq').some(([, col]) => col === 'shot_links.assignment_slug')).toBe(false)
  })

  it('filters an assignment by exact slug on the inner-joined links', async () => {
    await myShots({ ...NONE, assignment: 'composition/follow-me' })
    const q = archiveQueries()[0]!
    expect(selectCols()).toContain('shot_links!inner')
    expect(q.chain).toContainEqual(['eq', 'shot_links.assignment_slug', 'composition/follow-me'])
    expect(chainOf(q, 'like')).toHaveLength(0)
  })

  it.each(['camera', 'phone'] as const)('filters the device %s on shots.device_type, without joining the links', async (device) => {
    await myShots({ ...NONE, device })
    const q = archiveQueries()[0]!
    expect(q.chain).toContainEqual(['eq', 'device_type', device])
    expect(selectCols()).not.toContain('!inner')
  })

  it('applies course, assignment and device together, still scoped to the owner', async () => {
    await myShots({ course: 'light', assignment: 'composition/follow-me', device: 'phone' })
    const q = archiveQueries()[0]!
    expect(q.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(chainOf(q, 'like')).toContainEqual(['like', 'shot_links.assignment_slug', 'light/%'])
    expect(q.chain).toContainEqual(['eq', 'shot_links.assignment_slug', 'composition/follow-me'])
    expect(q.chain).toContainEqual(['eq', 'device_type', 'phone'])
  })

  it('with shared on filters is_shared = true on the Shot, scoped to the owner, without joining the links', async () => {
    await myShots(SHARED)
    const q = archiveQueries()[0]!
    expect(q.chain).toContainEqual(['eq', 'is_shared', true])
    expect(q.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(selectCols()).not.toContain('!inner')
  })

  it('with shared off adds no is_shared filter (private Shots stay in the archive)', async () => {
    await myShots(NONE)
    expect(archiveQueries()[0]!.chain.some(([, col]) => col === 'is_shared')).toBe(false)
  })

  it('combines shared with course, assignment and device', async () => {
    await myShots({ ...SHARED, course: 'light', device: 'phone' })
    const q = archiveQueries()[0]!
    expect(q.chain).toContainEqual(['eq', 'is_shared', true])
    expect(q.chain).toContainEqual(['eq', 'device_type', 'phone'])
    expect(chainOf(q, 'like')).toContainEqual(['like', 'shot_links.assignment_slug', 'light/%'])
  })

  it('never lets a filter value replace the owner filter', async () => {
    await myShots({ course: 'light', assignment: null, device: 'camera' })
    expect(chainOf(archiveQueries()[0]!, 'eq').filter(([, col]) => col === 'owner_id')).toEqual([['eq', 'owner_id', USER_ID]])
  })
})

// S5 characterisation (passes on today's code by design): a spin link reaches the reader as a shot_links row with a null
// assignment_slug once the column is nullable. It is not an assignment, so it must not appear in assignmentSlugs or crash.
describe('myShots: spin links', () => {
  const spinOnly = { ...row(SHOT_B, '2026-10-13T10:00:00Z', []), shot_links: [{ assignment_slug: null }] }
  const mixed = { ...row(SHOT_A, '2026-10-12T10:00:00Z', ['composition/follow-me']), shot_links: [{ assignment_slug: 'composition/follow-me' }, { assignment_slug: null }] }

  it('a Shot linked only to a spin shows in the archive with no assignment slugs', async () => {
    db.results['shots.select'] = { rows: [spinOnly] }
    expect((await myShots(NONE)).map((s) => [s.id, s.assignmentSlugs])).toEqual([[SHOT_B, []]])
  })

  it('a Shot with an assignment link and a spin link lists only the assignment slug', async () => {
    db.results['shots.select'] = { rows: [mixed] }
    expect((await myShots(NONE))[0]?.assignmentSlugs).toEqual(['composition/follow-me'])
  })
})

describe('myShots: result', () => {
  it('returns [] without querying or signing when signed out (getUser, not the cookie session)', async () => {
    db.user = null
    expect(await myShots(NONE)).toEqual([])
    expect(db.calls).toHaveLength(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('returns [] and signs nothing for an empty archive', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await myShots(NONE)).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('maps rows to WallShots in the order the database returned them, each with a thumb signed from its own keys', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_B, '2026-10-13T10:00:00Z', []), row(SHOT_A, '2026-10-12T10:00:00Z', ['composition/follow-me', 'light/golden-hour'])] }
    const shots = await myShots(NONE)
    expect(shots).toEqual([
      { id: SHOT_B, createdAt: '2026-10-13T10:00:00Z', takenAt: null, assignmentSlugs: [], thumbUrl: expect.stringContaining(shotKeys(USER_ID, SHOT_B).thumb) },
      { id: SHOT_A, createdAt: '2026-10-12T10:00:00Z', takenAt: null, assignmentSlugs: ['composition/follow-me', 'light/golden-hour'], thumbUrl: expect.stringContaining(shotKeys(USER_ID, SHOT_A).thumb) },
    ])
  })

  it('never signs a key for another user’s Shot', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    await myShots(NONE)
    for (const [k] of r2.signGet.mock.calls) {
      expect(String(k)).toContain(USER_ID)
      expect(String(k)).not.toContain(OTHER_ID)
      expect(String(k)).not.toContain(SHOT_B)
    }
  })

  it('resolves with null thumbUrl (the Image unavailable tile) when R2 signing fails, including "R2 not configured"', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    r2.signGet.mockRejectedValue(new Error('R2 not configured: R2_BUCKET'))
    expect((await myShots(NONE)).map((s) => s.thumbUrl)).toEqual([null])
  })

  it('throws (so shots/error.tsx shows) when the query errors, logging only the code, never the database text', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await myShots(NONE).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(vi.mocked(console.error).mock.calls.some((c) => c.some((a) => JSON.stringify(a) === JSON.stringify({ code: 'XX000' })))).toBe(true)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
})

describe('shotCount', () => {
  it('counts the caller’s own Shots with a head count filtered to owner_id', async () => {
    db.results['shots.count'] = { count: 7 }
    expect(await shotCount()).toBe(7)
    const q = db.of('shots', 'count')
    expect(q).toHaveLength(1)
    expect(q[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(chainOf(q[0]!, 'select')[0]?.[2]).toMatchObject({ head: true })
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('returns 0 for an empty archive', async () => {
    db.results['shots.count'] = { count: 0 }
    expect(await shotCount()).toBe(0)
  })

  it('returns null, not a throw, when the count fails, logging only the code (Me shows its error line, the layout still renders)', async () => {
    db.results['shots.count'] = { error: { code: 'XX000', message: 'secret-db-text' }, count: null }
    expect(await shotCount()).toBeNull()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })

  it('does not query when signed out', async () => {
    db.user = null
    expect([0, null]).toContain(await shotCount())
    expect(db.calls).toHaveLength(0)
  })
})

// E2 spec §7: the Me "N shots shared" count. Same boundary as shotCount, plus is_shared = true; hidden Shots count (it
// matches the My shots Shared filter). Red first: sharedShotCount is a stub that throws.
describe('sharedShotCount', () => {
  it('counts the caller’s own shared Shots with a head count filtered to owner_id and is_shared = true', async () => {
    db.results['shots.count'] = { count: 3 }
    expect(await sharedShotCount()).toBe(3)
    const q = db.of('shots', 'count')
    expect(q).toHaveLength(1)
    expect(q[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(q[0]!.chain).toContainEqual(['eq', 'is_shared', true])
    expect(chainOf(q[0]!, 'select')[0]?.[2]).toMatchObject({ head: true })
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('returns 0 when nothing is shared', async () => {
    db.results['shots.count'] = { count: 0 }
    expect(await sharedShotCount()).toBe(0)
  })

  it('does not filter on is_hidden (a hidden Shot is still shared, as the Shared filter shows it)', async () => {
    db.results['shots.count'] = { count: 1 }
    await sharedShotCount()
    expect(JSON.stringify(db.of('shots', 'count')[0]!.chain)).not.toContain('is_hidden')
  })

  it('returns null, not 0 and not a throw, when the count fails, logging only the code', async () => {
    db.results['shots.count'] = { error: { code: 'XX000', message: 'secret-db-text' }, count: null }
    expect(await sharedShotCount()).toBeNull()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })

  it('does not query when signed out', async () => {
    db.user = null
    expect([0, null]).toContain(await sharedShotCount())
    expect(db.calls).toHaveLength(0)
  })
})
