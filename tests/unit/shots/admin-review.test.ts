import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, SHOT_A, SHOT_B } from './support'

// E4 admin review, server side (src/domains/shots/server/admin-review.ts, all re-exported from the shots index).
// Contract:
//   reportQueue(): open reports (reports.select with resolved_at IS NULL, never reporter_id or '*') grouped by Shot, oldest
//     first, each { shotId, thumbUrl: string | null, reasons: { reason, count }[], reportCount, firstReportedAt }.
//     Signed thumbs only through shotImageUrls (one call with every Shot id); [] when signed out (getUser) or when RLS
//     returns nothing (not an admin).
//   openReportCount(): number of Shots (not reports) with open reports the caller can read; 0 signed out or for non-admins.
//   resolveShotReports(prev, formData): 'use server'. Zod { shotId: uuid, action: 'restored' | 'removed' }, getUser(), then
//     rpc('resolve_shot_reports', { p_shot_id, p_action }) and nothing else. Result { status }: ok | not_admin | gone |
//     invalid | error. 42501 -> not_admin, P0002 -> gone, 22023 or a Zod failure -> invalid, anything else -> error, never
//     database text. Signed out -> not_admin. Revalidates '/admin/reports' on ok only.
// ASSUMPTION: firstReportedAt is the created_at string of the Shot's oldest open report, passed through unchanged.
// Supabase is the chainable recorder from ./support; getSession is primed with a forged user to catch a trusting action.

const urls = vi.hoisted(() => ({ shotImageUrls: vi.fn() }))
vi.mock('@/domains/shots/server/shot-urls', () => urls)
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { reportQueue, openReportCount, resolveShotReports } = await import('@/domains/shots/server/admin-review')
const { revalidatePath } = await import('next/cache')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const run = (fd: unknown) => resolveShotReports({ status: 'idle' }, fd as FormData)
const row = (shot_id: string, reason: string, created_at: string) => ({ id: crypto.randomUUID(), shot_id, reason, created_at, resolved_at: null, resolution: null })

beforeEach(() => {
  db.reset()
  urls.shotImageUrls.mockReset().mockResolvedValue(new Map())
  vi.mocked(revalidatePath).mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('the shots index exports the admin review API', () => {
  it('re-exports reportQueue, openReportCount and resolveShotReports', async () => {
    const shots = await import('@/domains/shots')
    expect(shots.reportQueue).toBe(reportQueue)
    expect(shots.openReportCount).toBe(openReportCount)
    expect(shots.resolveShotReports).toBe(resolveShotReports)
  })
})

describe('reportQueue', () => {
  it('groups open reports by Shot, oldest first, with reasons counted, the report count and the first report time', async () => {
    db.results['reports.select'] = {
      rows: [
        row(SHOT_B, 'off_topic', '2026-10-17T08:00:00Z'),
        row(SHOT_A, 'offensive', '2026-10-17T09:00:00Z'),
        row(SHOT_A, 'other', '2026-10-17T10:00:00Z'),
        row(SHOT_A, 'offensive', '2026-10-17T11:00:00Z'),
      ],
    }
    urls.shotImageUrls.mockResolvedValue(new Map([[SHOT_A, { full: 'https://r2.test/a-full', thumb: 'https://r2.test/a-thumb' }], [SHOT_B, { full: 'f', thumb: 'https://r2.test/b-thumb' }]]))
    const queue = await reportQueue()
    expect(queue.map((q) => q.shotId)).toEqual([SHOT_B, SHOT_A])
    expect(queue[0]).toMatchObject({ shotId: SHOT_B, thumbUrl: 'https://r2.test/b-thumb', reportCount: 1, firstReportedAt: '2026-10-17T08:00:00Z' })
    expect(queue[0]!.reasons).toEqual([{ reason: 'off_topic', count: 1 }])
    expect(queue[1]).toMatchObject({ shotId: SHOT_A, thumbUrl: 'https://r2.test/a-thumb', reportCount: 3, firstReportedAt: '2026-10-17T09:00:00Z' })
    expect([...queue[1]!.reasons].sort((x, y) => x.reason.localeCompare(y.reason))).toEqual([{ reason: 'offensive', count: 2 }, { reason: 'other', count: 1 }])
  })

  it('gets every thumb through shotImageUrls in one call with each Shot id once, and answers thumbUrl null when none is signed', async () => {
    db.results['reports.select'] = { rows: [row(SHOT_A, 'other', '2026-10-17T09:00:00Z'), row(SHOT_B, 'other', '2026-10-17T09:30:00Z'), row(SHOT_A, 'offensive', '2026-10-17T10:00:00Z')] }
    urls.shotImageUrls.mockResolvedValue(new Map([[SHOT_A, { full: 'f', thumb: 'https://r2.test/a-thumb' }]])) // B's Shot has no readable URL
    const queue = await reportQueue()
    expect(urls.shotImageUrls).toHaveBeenCalledTimes(1)
    expect([...urls.shotImageUrls.mock.calls[0]![0] as string[]].sort()).toEqual([SHOT_A, SHOT_B])
    expect(queue.find((q) => q.shotId === SHOT_A)?.thumbUrl).toBe('https://r2.test/a-thumb')
    expect(queue.find((q) => q.shotId === SHOT_B)?.thumbUrl).toBeNull()
  })

  it('reads only open reports, only the report columns the admin holds, and never reporter_id or *', async () => {
    db.results['reports.select'] = { rows: [] }
    await reportQueue()
    const selects = db.of('reports', 'select')
    expect(selects).toHaveLength(1)
    expect(db.calls.every((c) => c.table === 'reports')).toBe(true) // thumbs go through shotImageUrls, not a direct shots read
    expect(selects[0]!.chain).toContainEqual(['is', 'resolved_at', null])
    const text = JSON.stringify(selects[0]!.chain)
    expect(text).not.toContain('reporter_id')
    expect(text).not.toContain('"*"')
  })

  it('answers [] and signs nothing when RLS returns no report (the caller is not an admin)', async () => {
    db.results['reports.select'] = { rows: [] }
    expect(await reportQueue()).toEqual([])
    expect(urls.shotImageUrls).not.toHaveBeenCalled()
  })

  it('answers [] for a signed-out caller even if rows come back, and signs nothing (getUser, not getSession)', async () => {
    db.reset(null)
    db.results['reports.select'] = { rows: [row(SHOT_A, 'other', '2026-10-17T09:00:00Z')] }
    expect(await reportQueue()).toEqual([])
    expect(urls.shotImageUrls).not.toHaveBeenCalled()
  })
})

describe('openReportCount', () => {
  it('counts Shots with open reports, not reports: three reports on two Shots is 2', async () => {
    db.results['reports.select'] = { rows: [{ shot_id: SHOT_A }, { shot_id: SHOT_A }, { shot_id: SHOT_B }] }
    expect(await openReportCount()).toBe(2)
    expect(db.of('reports', 'select')[0]!.chain).toContainEqual(['is', 'resolved_at', null])
    expect(JSON.stringify(db.calls)).not.toContain('reporter_id')
  })

  it('is 0 when RLS returns nothing (a non-admin)', async () => {
    db.results['reports.select'] = { rows: [] }
    expect(await openReportCount()).toBe(0)
  })

  it('is 0 for a signed-out caller even if rows come back', async () => {
    db.reset(null)
    db.results['reports.select'] = { rows: [{ shot_id: SHOT_A }] }
    expect(await openReportCount()).toBe(0)
  })
})

describe('resolveShotReports: success', () => {
  it.each(['restored', 'removed'])('action %s calls the RPC with exactly the shot id and the action, answers ok and revalidates the queue', async (action) => {
    expect(await run(form({ shotId: SHOT_A, action }))).toEqual({ status: 'ok' })
    expect(db.rpcs).toEqual([{ fn: 'resolve_shot_reports', args: { p_shot_id: SHOT_A, p_action: action } }])
    expect(db.calls).toEqual([]) // no direct table write: the RPC is the only way
    expect(vi.mocked(revalidatePath).mock.calls.some(([p]) => p === '/admin/reports')).toBe(true)
  })

  it('ignores forged extra fields (is_admin, reporter, owner): they never reach the RPC', async () => {
    await run(form({ shotId: SHOT_A, action: 'restored', is_admin: 'true', reporter_id: OTHER_ID, owner_id: OTHER_ID, is_hidden: 'false' }))
    expect(db.rpcs).toEqual([{ fn: 'resolve_shot_reports', args: { p_shot_id: SHOT_A, p_action: 'restored' } }])
  })
})

describe('resolveShotReports: bad input never reaches the database', () => {
  it.each([
    ['not a FormData', { shotId: SHOT_A, action: 'restored' }],
    ['null', null],
    ['no fields', form({})],
    ['no action', form({ shotId: SHOT_A })],
    ['no shotId', form({ action: 'restored' })],
    ['shotId not a uuid', form({ shotId: 'not-a-uuid', action: 'restored' })],
    ['shotId with a path', form({ shotId: `${SHOT_A}/../x`, action: 'restored' })],
    ['an action outside the set', form({ shotId: SHOT_A, action: 'delete' })],
    ['an action in the wrong case', form({ shotId: SHOT_A, action: 'Restored' })],
    ['an action with a trailing space', form({ shotId: SHOT_A, action: 'removed ' })],
    ['an empty action', form({ shotId: SHOT_A, action: '' })],
    ['an oversized action', form({ shotId: SHOT_A, action: 'x'.repeat(10_000) })],
    ['a File as the action', (() => { const fd = new FormData(); fd.set('shotId', SHOT_A); fd.set('action', new File(['restored'], 'restored')); return fd })()],
  ])('%s answers invalid and makes no RPC or table call', async (_name, input) => {
    expect(await run(input)).toEqual({ status: 'invalid' })
    expect(db.rpcs).toEqual([])
    expect(db.calls).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('resolveShotReports: authentication', () => {
  it('answers not_admin for a signed-out caller and makes no RPC call, even though getSession holds a forged user', async () => {
    db.reset(null)
    expect(await run(form({ shotId: SHOT_A, action: 'restored' }))).toEqual({ status: 'not_admin' })
    expect(db.rpcs).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('resolveShotReports: database answers', () => {
  it.each([
    ['42501', 'not_admin'],
    ['P0002', 'gone'],
    ['22023', 'invalid'],
    ['XX000', 'error'],
    ['PGRST202', 'error'],
    ['23514', 'error'],
  ])('RPC error %s answers %s, with no database text in the result or the log, and no revalidation', async (code, status) => {
    db.results['rpc.resolve_shot_reports'] = { error: { code, message: 'secret-db-text' } }
    const result = await run(form({ shotId: SHOT_B, action: 'removed' }))
    expect(result).toEqual({ status })
    expect(JSON.stringify(result)).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('an error with no code answers error', async () => {
    db.results['rpc.resolve_shot_reports'] = { error: { message: 'secret-db-text' } }
    expect(await run(form({ shotId: SHOT_A, action: 'restored' }))).toEqual({ status: 'error' })
  })
})
