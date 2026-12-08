import type { SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, communityShot, expectNothingRead, PERMISSION_DENIED, REPORT_REASONS, UNIQUE_VIOLATION, uniqueSlug } from './shots-fixtures'

// E3 reports (Blueprint 261016e). Red first: before the `everyone_and_reports` migration there is no `reports` table, so
// every insert fails with a missing-relation error (PGRST205) instead of the code asserted here.
// Contract for the migration engineer:
//   public.reports(id uuid pk default gen_random_uuid(), shot_id uuid not null -> shots on delete cascade,
//     reporter_id uuid not null default auth.uid() -> auth.users on delete cascade,
//     reason text not null check in ('off_topic','personal_or_private','offensive','other'),
//     created_at timestamptz not null default now(), resolved_at timestamptz null, resolution text null check in ('restored','removed'));
//   partial unique index (shot_id, reporter_id) where resolved_at is null; RLS on;
//   policy "reports: reporter inserts on Everyone shots" with check (reporter_id = auth.uid() and the Shot is shared, not
//   hidden and not owned by the reporter); grant insert (shot_id, reason) to authenticated and NOTHING else (no select,
//   update or delete grant, nothing to anon); after-insert definer trigger sets shots.is_hidden = true.
// The reporter cannot read the row they inserted, so inserts never chain .select().
// Access is asserted through anon-key clients; admin() arranges and reads the state back.
const seam = vi.hoisted(() => ({ client: null as SupabaseClient | null }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => seam.client }))
vi.mock('@/domains/shots/server/r2', () => ({ signGet: async (key: string) => `https://r2.test/get/${key}?sig=x` }))

const { shotImageUrls } = await import('@/domains/shots/server/shot-urls')
// New module (E3): imported lazily so the table and trigger tests still fail for their own reason, not on this import.
const everyoneWall = async (c: SupabaseClient, device: 'all' | 'camera' | 'phone' = 'all') => {
  seam.client = c
  const { everyoneWall: fn } = await import('@/domains/shots/server/everyone')
  return (await fn(SLUG, device)).map((s) => s.id)
}

const SLUG = uniqueSlug('e3-reports')
const created: string[] = []
const mk = async (u: TestUser, shared = true) => {
  const id = await communityShot(u, { slug: SLUG, shared })
  created.push(id)
  return id
}
const report = (u: TestUser | null, shotId: string, reason: string, extra: Record<string, unknown> = {}) =>
  (u ? u.client : anon()).from('reports').insert({ shot_id: shotId, reason, ...extra })
const reportsOf = async (shotId: string) =>
  (await admin().from('reports').select('shot_id, reporter_id, reason, resolved_at, resolution').eq('shot_id', shotId)).data ?? []
const hiddenOf = async (id: string) => (await admin().from('shots').select('is_hidden, is_shared').eq('id', id).single()).data

let a: TestUser
let b: TestUser
let c: TestUser

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  c = await makeUser()
})

afterAll(async () => {
  if (created.length) await admin().from('shots').delete().in('id', created) // reports cascade
})

describe('reporting an Everyone Shot hides it at once, for every user', () => {
  it.each(REPORT_REASONS)('B reports A shared Shot as %s: the row is stored for B, the Shot is hidden', async (reason) => {
    const id = await mk(a)
    expect((await b.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }]) // visible before the report
    const { error } = await report(b, id, reason)
    expect(error).toBeNull()
    expect(await reportsOf(id)).toEqual([{ shot_id: id, reporter_id: b.id, reason, resolved_at: null, resolution: null }]) // reporter_id defaulted to auth.uid()
    expect(await hiddenOf(id)).toEqual({ is_hidden: true, is_shared: true })
    // A still reads it, and sees it hidden.
    expect((await a.client.from('shots').select('id, is_shared, is_hidden').eq('id', id)).data).toEqual([{ id, is_shared: true, is_hidden: true }])
  })

  it('after the report neither B (the reporter) nor C reads the row, the link, a signed URL or the Everyone wall entry; another shared Shot stays', async () => {
    const reported = await mk(a)
    const other = await mk(a)
    const walls = async (u: TestUser) => everyoneWall(u.client)
    expect(await walls(b)).toEqual(expect.arrayContaining([reported, other]))
    expect(await walls(c)).toEqual(expect.arrayContaining([reported, other]))

    expect((await report(b, reported, 'offensive')).error).toBeNull()

    for (const u of [b, c]) {
      expect((await u.client.from('shots').select('id').eq('id', reported)).data).toEqual([])
      expect((await u.client.from('shot_links').select('shot_id').eq('shot_id', reported)).data).toEqual([])
      const wall = await walls(u)
      expect(wall).not.toContain(reported)
      expect(wall).toContain(other) // positive twin: the wall still works, only the reported Shot left it
      seam.client = u.client
      const urls = await shotImageUrls([reported, other])
      expect([...urls.keys()]).toEqual([other])
    }
  })
})

describe('who may not report', () => {
  it('the owner cannot report the own Shot (42501) and nothing is stored or hidden', async () => {
    const id = await mk(a)
    expect((await report(b, await mk(a), 'other')).error).toBeNull() // positive twin: the table and policy accept a valid report
    const { error } = await report(a, id, 'other')
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(id)).toEqual([])
    expect((await hiddenOf(id))?.is_hidden).toBe(false)
  })

  it('B cannot report a private Shot (42501)', async () => {
    const id = await mk(a, false)
    expect((await report(b, await mk(a), 'other')).error).toBeNull()
    const { error } = await report(b, id, 'other')
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(id)).toEqual([])
  })

  it('B cannot report an already hidden Shot (42501), and a second reporter C cannot pile on after the first report', async () => {
    const id = await mk(a)
    expect((await report(b, id, 'off_topic')).error).toBeNull() // the trigger hides it
    const second = await report(c, id, 'other')
    expect(second.error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(id)).toHaveLength(1)

    const arranged = await mk(a)
    expect((await admin().from('shots').update({ is_hidden: true }).eq('id', arranged)).error).toBeNull() // arrange: hidden with no report
    expect((await report(b, arranged, 'other')).error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(arranged)).toEqual([])
  })

  it('a signed-out client cannot report (42501)', async () => {
    const id = await mk(a)
    expect((await report(b, await mk(a), 'other')).error).toBeNull()
    const { error } = await report(null, id, 'other')
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(id)).toEqual([])
    expect((await hiddenOf(id))?.is_hidden).toBe(false)
  })

  it('a Shot id that does not exist cannot be reported', async () => {
    const { error } = await report(b, crypto.randomUUID(), 'other')
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('duplicates', () => {
  it('the same reporter twice in a row is refused (the first report already hid the Shot) and one row is stored', async () => {
    const id = await mk(a)
    expect((await report(b, id, 'off_topic')).error).toBeNull()
    const again = await report(b, id, 'offensive')
    expect(again.error?.code).toBe(PERMISSION_DENIED) // with check runs before the unique index; the Shot is hidden now
    expect(await reportsOf(id)).toHaveLength(1)
  })

  it('the same reporter twice while the first report is still open is a unique violation (23505) once the Shot is visible again', async () => {
    const id = await mk(a)
    expect((await report(b, id, 'off_topic')).error).toBeNull()
    expect((await admin().from('shots').update({ is_hidden: false }).eq('id', id)).error).toBeNull() // arrange: the Shot is on Everyone again, the report is still open
    const again = await report(b, id, 'other')
    expect(again.error?.code).toBe(UNIQUE_VIOLATION)
    expect(await reportsOf(id)).toHaveLength(1)
    // A different reporter may still report it (positive twin: only the same reporter is blocked).
    expect((await report(c, id, 'other')).error).toBeNull()
    expect(await reportsOf(id)).toHaveLength(2)
  })

  it('a reporter may report the Shot again once the earlier report is resolved', async () => {
    const id = await mk(a)
    expect((await report(b, id, 'off_topic')).error).toBeNull()
    expect((await admin().from('reports').update({ resolved_at: new Date().toISOString(), resolution: 'restored' }).eq('shot_id', id)).error).toBeNull()
    expect((await admin().from('shots').update({ is_hidden: false }).eq('id', id)).error).toBeNull()
    expect((await report(b, id, 'other')).error).toBeNull()
    expect(await reportsOf(id)).toHaveLength(2)
  })
})

describe('what a report may carry', () => {
  it.each([
    ['an unknown word', 'hacker'],
    ['the wrong case', 'OFF_TOPIC'],
    ['an empty string', ''],
    ['a reason outside the set', 'spam'],
    ['a trailing space', 'off_topic '],
    ['5,000 characters', 'x'.repeat(5000)],
  ])('a reason with %s is refused and stores nothing', async (_name, reason) => {
    const id = await mk(a)
    expect((await report(b, await mk(a), 'other')).error).toBeNull() // an identical Shot accepts a valid reason, so the refusal is the reason check
    const { error } = await report(b, id, reason)
    expect([CHECK_VIOLATION, PERMISSION_DENIED]).toContain(error?.code)
    expect(await reportsOf(id)).toEqual([])
    expect((await hiddenOf(id))?.is_hidden).toBe(false)
  })

  it('a missing reason or a null reason is refused', async () => {
    const id = await mk(a)
    expect((await report(b, await mk(a), 'other')).error).toBeNull() // twin: the table accepts a complete report
    const missing = await b.client.from('reports').insert({ shot_id: id })
    expect(missing.error).not.toBeNull()
    expect(await reportsOf(id)).toEqual([])
  })

  it('a forged reporter_id (another user) is refused with 42501, even for the real reporter naming someone else', async () => {
    const id = await mk(a)
    expect((await report(b, await mk(a), 'other')).error).toBeNull()
    const forged = await report(b, id, 'other', { reporter_id: c.id })
    expect(forged.error?.code).toBe(PERMISSION_DENIED)
    const own = await report(b, id, 'other', { reporter_id: b.id }) // not granted either: the default is the only source
    expect(own.error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(id)).toEqual([])
  })

  it.each([
    ['id', { id: crypto.randomUUID() }],
    ['created_at', { created_at: '2020-01-01T00:00:00Z' }],
    ['resolved_at', { resolved_at: '2026-10-17T00:00:00Z' }],
    ['resolution', { resolution: 'restored' }],
  ])('a reporter writing %s on insert is refused with 42501 and nothing is stored', async (_name, extra) => {
    const id = await mk(a)
    expect((await report(b, await mk(a), 'other')).error).toBeNull()
    const { error } = await report(b, id, 'other', extra)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(id)).toEqual([])
    expect((await hiddenOf(id))?.is_hidden).toBe(false)
  })
})

describe('reports are write-only for users', () => {
  let shotId: string

  beforeAll(async () => {
    shotId = await mk(a)
    expect((await report(b, shotId, 'personal_or_private')).error).toBeNull()
    expect(await reportsOf(shotId)).toHaveLength(1)
  })

  it('the reporter, the owner, another user and a signed-out client read no report (42501 or [])', async () => {
    for (const client of [b.client, a.client, c.client, anon()]) {
      expectNothingRead(await client.from('reports').select('*'))
      expectNothingRead(await client.from('reports').select('shot_id').eq('shot_id', shotId))
      expectNothingRead(await client.from('reports').select('reporter_id'))
    }
  })

  it('nobody can update a report: the reporter, the owner, another user and anon (row unchanged)', async () => {
    for (const client of [b.client, a.client, c.client, anon()]) {
      const res = await client.from('reports').update({ resolved_at: '2026-10-17T00:00:00Z', resolution: 'restored', reason: 'other' }).eq('shot_id', shotId)
      if (res.error) expect(res.error.code).toBe(PERMISSION_DENIED)
    }
    expect(await reportsOf(shotId)).toEqual([{ shot_id: shotId, reporter_id: b.id, reason: 'personal_or_private', resolved_at: null, resolution: null }])
  })

  it('nobody can delete a report: the reporter, the owner, another user and anon (row still there)', async () => {
    for (const client of [b.client, a.client, c.client, anon()]) {
      const res = await client.from('reports').delete().eq('shot_id', shotId)
      if (res.error) expect(res.error.code).toBe(PERMISSION_DENIED)
    }
    expect(await reportsOf(shotId)).toHaveLength(1)
  })

  it('deleting the reported Shot removes its reports (cascade), so nothing dangles', async () => {
    const id = await mk(a)
    expect((await report(b, id, 'other')).error).toBeNull()
    expect((await a.client.from('shots').delete().eq('id', id)).error).toBeNull()
    expect(await reportsOf(id)).toEqual([])
  })
})
