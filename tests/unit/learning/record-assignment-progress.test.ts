import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Assignment, Catalog } from '@/domains/learning'
import { db, USER_ID } from '../shots/support'

// recordAssignmentProgress(linked) is called by the confirm route after a Shot is created (contract D1). Counts come
// from the shots context; this function only applies the threshold and writes through the USER's client (RLS), with
// ON CONFLICT DO NOTHING so a retried confirm never duplicates or rewrites completed_at. Supabase is a recorder.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))
const catalogMock = vi.hoisted(() => ({ loadCatalog: vi.fn() }))
vi.mock('@/domains/learning/server/catalog', () => catalogMock)

const { recordAssignmentProgress } = await import('@/domains/learning')

const assignment = (slug: string, shots: number, kind: Assignment['kind'] = 'drill'): Assignment => ({
  slug, course: slug.split('/')[0] ?? '', title: slug, kind, covers: ['c1/l'], device: 'any', shots_required: shots,
  objective: 'o', constraint: 'c', brief: 'b', self_check: ['1', '2', '3'], body: '', file: `${slug}.md`,
})
const catalog: Catalog = {
  profiles: [], courses: [], lessons: [], tips: [],
  assignments: [assignment('c1/drill', 3), assignment('c1/other', 1), assignment('c1/check', 4, 'checkpoint'), assignment('c1/cap', 2, 'capstone')],
}
const UPSERT_OPTS = { onConflict: 'user_id,assignment_slug', ignoreDuplicates: true }
const upserts = () => db.of('assignment_progress', 'upsert')
const touched = () => db.calls.filter((c) => c.table === 'assignment_progress')
const payload = (i = 0) => upserts()[i]?.payload as { user_id: string; assignment_slug: string }[]
const sorted = (rows: { assignment_slug: string }[]) => [...rows].sort((x, y) => x.assignment_slug.localeCompare(y.assignment_slug))

beforeEach(() => {
  db.reset()
  catalogMock.loadCatalog.mockReset().mockResolvedValue(catalog)
  vi.restoreAllMocks()
})

describe('recordAssignmentProgress', () => {
  it('writes nothing below the threshold', async () => {
    expect(await recordAssignmentProgress([{ assignmentSlug: 'c1/drill', count: 2 }])).toEqual({ ok: true })
    expect(touched()).toHaveLength(0)
  })

  it('writes exactly one row at the threshold, for the verified user, ignoring duplicates', async () => {
    expect(await recordAssignmentProgress([{ assignmentSlug: 'c1/drill', count: 3 }])).toEqual({ ok: true })
    expect(upserts()).toHaveLength(1)
    expect(payload()).toEqual([{ user_id: USER_ID, assignment_slug: 'c1/drill' }])
    expect(upserts()[0]?.chain).toContainEqual(['upsert', [{ user_id: USER_ID, assignment_slug: 'c1/drill' }], UPSERT_OPTS])
  })

  it('writes at and above the threshold, and for a checkpoint and a capstone the same way as a drill', async () => {
    await recordAssignmentProgress([{ assignmentSlug: 'c1/drill', count: 9 }])
    expect(payload().map((r) => r.assignment_slug)).toEqual(['c1/drill'])
    db.reset()
    await recordAssignmentProgress([{ assignmentSlug: 'c1/check', count: 4 }, { assignmentSlug: 'c1/cap', count: 2 }])
    expect(sorted(payload()).map((r) => r.assignment_slug)).toEqual(['c1/cap', 'c1/check'])
  })

  it('skips a slug that is not in the catalog (exact match only), whatever its count', async () => {
    const res = await recordAssignmentProgress([
      { assignmentSlug: 'c1/nope', count: 99 },
      { assignmentSlug: 'drill', count: 99 },
      { assignmentSlug: 'C1/DRILL', count: 99 },
      { assignmentSlug: 'c1/drill/', count: 99 },
    ])
    expect(res).toEqual({ ok: true })
    expect(touched()).toHaveLength(0)
  })

  it('writes several completed assignments in one statement and leaves the incomplete and unknown ones out', async () => {
    await recordAssignmentProgress([
      { assignmentSlug: 'c1/drill', count: 3 },
      { assignmentSlug: 'c1/check', count: 3 },
      { assignmentSlug: 'c1/other', count: 1 },
      { assignmentSlug: 'x/y', count: 5 },
    ])
    expect(upserts()).toHaveLength(1)
    expect(sorted(payload())).toEqual([
      { user_id: USER_ID, assignment_slug: 'c1/drill' },
      { user_id: USER_ID, assignment_slug: 'c1/other' },
    ])
  })

  it('writes nothing for an empty list', async () => {
    expect(await recordAssignmentProgress([])).toEqual({ ok: true })
    expect(touched()).toHaveLength(0)
  })

  it('answers unauthenticated without any query when getUser has no user (a forged session user is not trusted)', async () => {
    db.user = null
    expect(await recordAssignmentProgress([{ assignmentSlug: 'c1/drill', count: 3 }])).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.calls).toHaveLength(0)
  })

  it('answers server_error when the write fails, and logs the code but not the database message', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    db.results['assignment_progress.upsert'] = { error: { code: '42501', message: 'secret-detail-for-user' } }
    expect(await recordAssignmentProgress([{ assignmentSlug: 'c1/drill', count: 3 }])).toEqual({ ok: false, error: 'server_error' })
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-detail-for-user')
  })
})
