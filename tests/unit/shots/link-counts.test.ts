import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OTHER_ID, SHOT_A, SHOT_B, USER_ID } from './support'

// ownLinkCounts(shotId) tells learning how many of the caller's OWN shots are linked to each assignment this shot
// links to (contract D1). Shots never imports learning. Unauthenticated callers get [] without a query.
// Rework A: the count must not lean on RLS alone. This fake has NO RLS: shot_links and shots hold the caller's rows
// and another user's rows, so a count is only right when the query is explicitly scoped to owner_id = the caller
// (like assignmentWall). It supports the two query shapes that can scope: `shots` with an inner-joined
// `shot_links` (filter owner_id, filter shot_links.assignment_slug), or `shot_links` with an inner-joined `shots`
// (filter shots.owner_id). An unscoped read returns the other user's rows too, so the counts come out too high.
// S5: a spin link has a null assignment_slug (shot_links.assignment_slug is nullable once spin_id exists).
type Link = { shot_id: string; assignment_slug: string | null }
const fake = vi.hoisted(() => ({
  user: null as { id: string } | null,
  shots: [] as { id: string; owner_id: string }[],
  links: [] as Link[],
  error: null as { code?: string; message: string } | null,
  calls: [] as { table: string; filters: [string, ...unknown[]][] }[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: fake.user }, error: fake.user ? null : { message: 'no session' } }),
      getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
    },
    from: (table: string) => {
      const call = { table, filters: [] as [string, ...unknown[]][] }
      fake.calls.push(call)
      const b: Record<string, unknown> = {}
      const ownerOf = (shotId: string) => fake.shots.find((s) => s.id === shotId)?.owner_id
      const rows = () => {
        if (fake.error) return { data: null, error: fake.error, count: null }
        const eqs = call.filters.filter(([m]) => m === 'eq')
        const ins = call.filters.filter(([m]) => m === 'in')
        const matches = (col: unknown, val: unknown, v: unknown) => (col === undefined ? true : v === val)
        let data: unknown[] = []
        if (table === 'shot_links') {
          data = fake.links
            .map((r) => ({ ...r, shots: { owner_id: ownerOf(r.shot_id) } }))
            .filter((r) => eqs.every(([, col, val]) => matches(col, val, col === 'shots.owner_id' ? r.shots.owner_id : (r as Record<string, unknown>)[col as string])))
            .filter((r) => ins.every(([, col, val]) => (val as unknown[]).includes((r as Record<string, unknown>)[col as string])))
        } else if (table === 'shots') {
          data = fake.shots
            .filter((s) => eqs.every(([, col, val]) => matches(col, val, (s as Record<string, unknown>)[col as string])))
            .map((s) => {
              const inSlugs = ins.find(([, col]) => col === 'shot_links.assignment_slug')?.[2] as string[] | undefined
              const shot_links = fake.links
                .filter((l) => l.shot_id === s.id && (!inSlugs || (inSlugs as (string | null)[]).includes(l.assignment_slug)))
                .map((l) => ({ assignment_slug: l.assignment_slug }))
              return { id: s.id, owner_id: s.owner_id, shot_links }
            })
            .filter((s) => s.shot_links.length > 0)
        }
        return { data, error: null, count: data.length }
      }
      for (const m of ['select', 'eq', 'in', 'order', 'limit']) {
        b[m] = (...args: unknown[]) => (call.filters.push([m, ...args] as [string, ...unknown[]]), b)
      }
      b.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(rows()).then(ok, ko)
      return b
    },
  }),
}))

const { ownLinkCounts } = await import('@/domains/shots')
const sorted = (r: { assignmentSlug: string; count: number }[]) => [...r].sort((x, y) => String(x.assignmentSlug).localeCompare(String(y.assignmentSlug)))

const THIRD = '33333333-3333-4333-8333-333333333333'
const THEIRS = '44444444-4444-4444-8444-444444444444'
const THEIRS_2 = '55555555-5555-4555-8555-555555555555'

beforeEach(() => {
  fake.user = { id: USER_ID }
  fake.error = null
  fake.calls = []
  fake.shots = [
    { id: SHOT_A, owner_id: USER_ID },
    { id: SHOT_B, owner_id: USER_ID },
    { id: THIRD, owner_id: USER_ID },
    { id: THEIRS, owner_id: OTHER_ID },
    { id: THEIRS_2, owner_id: OTHER_ID },
  ]
  fake.links = [
    { shot_id: SHOT_A, assignment_slug: 'c1/drill' },
    { shot_id: SHOT_A, assignment_slug: 'c1/check' },
    { shot_id: SHOT_B, assignment_slug: 'c1/drill' },
    { shot_id: SHOT_B, assignment_slug: 'c1/other' },
    { shot_id: THIRD, assignment_slug: 'c1/drill' },
    // Another user's shots linked to the same assignments: never part of the caller's count.
    { shot_id: THEIRS, assignment_slug: 'c1/drill' },
    { shot_id: THEIRS, assignment_slug: 'c1/check' },
    { shot_id: THEIRS_2, assignment_slug: 'c1/drill' },
  ]
})

describe('ownLinkCounts', () => {
  it('counts the own shots linked to each assignment this shot links to', async () => {
    expect(sorted(await ownLinkCounts(SHOT_A))).toEqual([
      { assignmentSlug: 'c1/check', count: 1 },
      { assignmentSlug: 'c1/drill', count: 3 },
    ])
  })

  it('does not count another user\'s shots linked to the same assignments', async () => {
    const counts = Object.fromEntries((await ownLinkCounts(SHOT_A)).map((r) => [r.assignmentSlug, r.count]))
    expect(counts['c1/drill']).toBe(3) // not 5
    expect(counts['c1/check']).toBe(1) // not 2
  })

  it('does not report assignments the shot is not linked to', async () => {
    const slugs = (await ownLinkCounts(SHOT_A)).map((r) => r.assignmentSlug)
    expect(slugs).not.toContain('c1/other')
  })

  // S5: shot_links rows with a null assignment_slug are spin links. They are not assignments: no count, no null slug sent
  // to `.in('shot_links.assignment_slug', ...)` (PostgREST would build `in.(null)`), no crash.
  it('ignores a spin link on the shot: no null entry, the assignment counts are unchanged', async () => {
    fake.links.push({ shot_id: SHOT_A, assignment_slug: null })
    const counts = await ownLinkCounts(SHOT_A)
    expect(sorted(counts)).toEqual([
      { assignmentSlug: 'c1/check', count: 1 },
      { assignmentSlug: 'c1/drill', count: 3 },
    ])
    expect(counts.every((r) => typeof r.assignmentSlug === 'string')).toBe(true)
  })

  it('returns [] for a shot whose only link is a spin link, and for one with a spin link beside no assignment', async () => {
    fake.links = fake.links.filter((l) => l.shot_id !== SHOT_A)
    fake.links.push({ shot_id: SHOT_A, assignment_slug: null })
    expect(await ownLinkCounts(SHOT_A)).toEqual([])
  })

  it('never sends a null slug in the query filter when the shot has a spin link', async () => {
    fake.links.push({ shot_id: SHOT_A, assignment_slug: null })
    await ownLinkCounts(SHOT_A)
    const ins = fake.calls.flatMap((c) => c.filters.filter(([m]) => m === 'in'))
    for (const [, , values] of ins) expect(values).not.toContain(null)
  })

  it('other shots linked only to spins do not add to any assignment count', async () => {
    fake.links.push({ shot_id: SHOT_B, assignment_slug: null }, { shot_id: THEIRS, assignment_slug: null })
    expect(Object.fromEntries((await ownLinkCounts(SHOT_A)).map((r) => [r.assignmentSlug, r.count]))).toEqual({ 'c1/check': 1, 'c1/drill': 3 })
  })

  it('returns [] for a shot without links, and for an unknown shot id', async () => {
    fake.links = fake.links.filter((l) => l.shot_id !== SHOT_A)
    expect(await ownLinkCounts(SHOT_A)).toEqual([])
    expect(await ownLinkCounts('99999999-9999-4999-8999-999999999999')).toEqual([])
  })

  it('returns [] without any query when getUser has no user', async () => {
    fake.user = null
    expect(await ownLinkCounts(SHOT_A)).toEqual([])
    expect(fake.calls).toHaveLength(0)
  })

  it('throws, without leaking the database message, when a query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fake.error = { code: '57014', message: 'secret-detail-for-user' }
    const err = await ownLinkCounts(SHOT_A).then(() => null, (e: unknown) => e)
    expect(fake.calls.length).toBeGreaterThan(0) // it queried, then failed
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toBe('not implemented')
    expect((err as Error).message).not.toContain('secret-detail-for-user')
  })
})
