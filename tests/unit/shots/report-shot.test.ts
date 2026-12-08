import { beforeEach, describe, expect, it, vi } from 'vitest'
import { REPORT_REASONS } from '@/domains/shots/domain/report-reasons'
import { db, OTHER_ID, SHOT_A, USER_ID } from './support'

// E3: reportShot(prev, formData) is a public endpoint ('use server'). Contract the implementer must match
// (src/domains/shots/server/reports.ts):
//   FormData fields: shotId (uuid) and reason (one of REPORT_REASONS values).
//   Result: { status: 'idle' } | { status: 'reported' | 'already' | 'gone' | 'invalid' | 'unauthenticated' | 'error' }
//   (the UI switches on `status`, never on text; the action never answers with database text).
//   Flow: instanceof FormData -> Zod -> getUser() -> insert into reports of { shot_id, reason } ONLY (reporter_id comes from
//   the column default auth.uid(); the reporter has no select grant, so the insert never chains .select()).
//   23505 (open report by this reporter) -> 'already'; 42501 (Shot no longer on Everyone: hidden by this very report on a
//   double click, unshared, deleted, own or private) -> 'gone'; any other database error -> 'error', logging the code only.
//   Never revalidatePath: the first report hides the Shot, so a re-render would swap the open lightbox for "no longer shared" and
//   the reporter would never read the confirmation. Back is a Link, so the Everyone tab refetches without the Shot.
// Supabase is the chainable recorder from ./support; getSession is primed with a forged user to catch a trusting action.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { reportShot } = await import('@/domains/shots/server/reports')
const { revalidatePath } = await import('next/cache')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const run = (fd: unknown) => reportShot({ status: 'idle' }, fd as FormData)
const inserts = () => db.of('reports', 'insert')

beforeEach(() => {
  db.reset()
  db.results['reports.insert'] = {}
  vi.mocked(revalidatePath).mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('reportShot: success', () => {
  it.each(REPORT_REASONS.map((r) => r.value))('reason %s inserts only shot_id and reason and answers reported', async (reason) => {
    expect(await run(form({ shotId: SHOT_A, reason }))).toEqual({ status: 'reported' })
    expect(inserts()).toHaveLength(1)
    expect(inserts()[0]!.payload).toEqual({ shot_id: SHOT_A, reason })
    expect(db.calls.every((c) => c.table === 'reports')).toBe(true)
    expect(revalidatePath).not.toHaveBeenCalled() // a re-render here would replace the lightbox with ShotGone
  })

  it('never chains select() on the insert: the reporter holds no select grant on reports', async () => {
    await run(form({ shotId: SHOT_A, reason: 'other' }))
    expect(inserts()[0]!.chain.some(([m]) => m === 'select')).toBe(false)
  })

  it('ignores a forged reporter id in the form: the insert carries no reporter_id, even for a different user id', async () => {
    await run(form({ shotId: SHOT_A, reason: 'other', reporterId: OTHER_ID, reporter_id: OTHER_ID, user_id: OTHER_ID }))
    expect(inserts()[0]!.payload).toEqual({ shot_id: SHOT_A, reason: 'other' })
    expect(JSON.stringify(inserts()[0]!.payload)).not.toContain(OTHER_ID)
    expect(JSON.stringify(inserts()[0]!.payload)).not.toContain(USER_ID)
  })
})

describe('reportShot: bad input never reaches the database', () => {
  it.each([
    ['not a FormData', { shotId: SHOT_A, reason: 'other' }],
    ['null', null],
    ['no fields', form({})],
    ['no reason', form({ shotId: SHOT_A })],
    ['no shotId', form({ reason: 'other' })],
    ['shotId not a uuid', form({ shotId: 'not-a-uuid', reason: 'other' })],
    ['shotId with a path', form({ shotId: `${SHOT_A}/../x`, reason: 'other' })],
    ['reason outside the enum', form({ shotId: SHOT_A, reason: 'hacker' })],
    ['reason in the wrong case', form({ shotId: SHOT_A, reason: 'OFF_TOPIC' })],
    ['reason with trailing space', form({ shotId: SHOT_A, reason: 'off_topic ' })],
    ['empty reason', form({ shotId: SHOT_A, reason: '' })],
    ['oversized reason', form({ shotId: SHOT_A, reason: 'x'.repeat(10_000) })],
    ['a File as the reason', (() => { const fd = new FormData(); fd.set('shotId', SHOT_A); fd.set('reason', new File(['other'], 'other')); return fd })()],
  ])('%s answers invalid and makes no database call', async (_name, input) => {
    expect(await run(input)).toEqual({ status: 'invalid' })
    expect(db.calls).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('reportShot: authentication', () => {
  it('answers unauthenticated for a signed-out caller and writes nothing, even though getSession holds a forged user', async () => {
    db.reset(null)
    expect(await run(form({ shotId: SHOT_A, reason: 'other' }))).toEqual({ status: 'unauthenticated' })
    expect(inserts()).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('reportShot: database answers', () => {
  it('23505 (this reporter already has an open report) answers already, not an error', async () => {
    db.results['reports.insert'] = { error: { code: '23505', message: 'duplicate key value violates unique constraint "secret-index"' } }
    expect(await run(form({ shotId: SHOT_A, reason: 'other' }))).toEqual({ status: 'already' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('42501 (the Shot is no longer on Everyone) answers gone, with no database text and no revalidation', async () => {
    db.results['reports.insert'] = { error: { code: '42501', message: 'secret-db-text' } }
    const result = await run(form({ shotId: SHOT_A, reason: 'other' }))
    expect(result).toEqual({ status: 'gone' })
    expect(JSON.stringify(result)).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each([['23514'], ['PGRST205'], ['XX000']])('error %s answers error, with no database text in the result or the log, and no revalidation', async (code) => {
    db.results['reports.insert'] = { error: { code, message: 'secret-db-text' } }
    const result = await run(form({ shotId: SHOT_A, reason: 'other' }))
    expect(result).toEqual({ status: 'error' })
    expect(JSON.stringify(result)).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
