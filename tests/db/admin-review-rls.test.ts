import type { SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { communityShot, expectNothingRead, PERMISSION_DENIED, uniqueSlug } from './shots-fixtures'

// E4 admin review (Blueprint 261016e). Red first: before the `admin_review` migration there is no profiles.is_admin column
// (arranging the admin fails with 42703), no admin policies and no resolve_shot_reports function.
// Contract for the migration engineer:
//   profiles.is_admin boolean not null default false (select granted, never update granted);
//   private.is_admin() definer, false for anon and non-admins;
//   policy "shots: admin reads shared": select using (is_shared and private.is_admin()) -> hidden included, private never;
//   policy "reports: admin reads" with select on (id, shot_id, reason, created_at, resolved_at, resolution) only, narrowed
//     to reports whose Shot is currently shared (session decision, narrower than the Blueprint);
//   public.resolve_shot_reports(p_shot_id uuid, p_action text) returns void, definer, checks in this order:
//     not admin (anon too) 42501 -> action not in ('restored','removed') 22023 -> Shot missing or not shared P0002.
//     'restored' clears is_hidden, 'removed' keeps it hidden (G1); both resolve every OPEN report on the Shot only.
// Access is asserted through anon-key clients; admin() (service role) arranges data and reads state back only.
const seam = vi.hoisted(() => ({ client: null as SupabaseClient | null }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => seam.client }))
vi.mock('@/domains/shots/server/r2', () => ({ signGet: async (key: string) => `https://r2.test/get/${key}?sig=x` }))

const { shotImageUrls } = await import('@/domains/shots/server/shot-urls')
const { shotDetail } = await import('@/domains/shots/server/walls')
const { everyoneWall: wall } = await import('@/domains/shots/server/everyone')

const NOT_FOUND = 'P0002'
const INVALID_PARAMETER = '22023'
const SLUG = uniqueSlug('e4-admin')
const created: string[] = []
const mk = async (u: TestUser, shared = true) => {
  const id = await communityShot(u, { slug: SLUG, shared })
  created.push(id)
  return id
}
const report = (u: TestUser, shotId: string, reason = 'offensive') => u.client.from('reports').insert({ shot_id: shotId, reason })
/** A shared Shot of `owner`, reported by `reporter` through the real insert (the trigger hides it). */
const reported = async (owner: TestUser, reporter: TestUser, reason = 'offensive') => {
  const id = await mk(owner)
  expect((await report(reporter, id, reason)).error).toBeNull()
  return id
}
const resolve = (client: SupabaseClient, shotId: string, action: unknown) => client.rpc('resolve_shot_reports', { p_shot_id: shotId, p_action: action })
const shotState = async (id: string) => (await admin().from('shots').select('is_shared, is_hidden').eq('id', id).single()).data
const reportsOf = async (id: string) =>
  (await admin().from('reports').select('reporter_id, reason, resolved_at, resolution').eq('shot_id', id).order('created_at')).data ?? []
const wallIds = async (c: SupabaseClient) => {
  seam.client = c
  return (await wall(SLUG, 'all')).map((s) => s.id)
}
const urlsFor = async (c: SupabaseClient, ids: string[]) => {
  seam.client = c
  return [...(await shotImageUrls(ids)).keys()]
}
const detailOf = async (c: SupabaseClient, id: string) => {
  seam.client = c
  return shotDetail(id)
}
const makeAdmin = async () => {
  const u = await makeUser()
  const { error } = await admin().from('profiles').update({ is_admin: true }).eq('id', u.id) // arrange only
  expect(error).toBeNull()
  return u
}
const COLUMNS = 'id, shot_id, reason, created_at, resolved_at, resolution'

let a: TestUser // owner of the Shots
let b: TestUser // another member (non-admin)
let c: TestUser // reporter
let adm: TestUser

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  c = await makeUser()
  adm = await makeAdmin()
})

afterAll(async () => {
  if (created.length) await admin().from('shots').delete().in('id', created) // shot_links and reports cascade
})

describe('the admin reads shared Shots, hidden ones included, and never a private Shot', () => {
  let hidden: string
  let visible: string
  let priv: string

  beforeAll(async () => {
    hidden = await reported(a, c)
    visible = await mk(a)
    priv = await mk(a, false)
  })

  it('the admin reads the hidden Shot: row, link, signed thumb and shotDetail', async () => {
    expect((await adm.client.from('shots').select('id, is_shared, is_hidden').eq('id', hidden)).data).toEqual([{ id: hidden, is_shared: true, is_hidden: true }])
    expect((await adm.client.from('shot_links').select('shot_id').eq('shot_id', hidden)).data).toEqual([{ shot_id: hidden }])
    expect(await urlsFor(adm.client, [hidden])).toEqual([hidden])
    expect(await detailOf(adm.client, hidden)).toMatchObject({ id: hidden, isOwner: false, is_hidden: true })
  })

  it('the admin also reads a shared Shot that is not hidden (the same policy, nothing hidden needed)', async () => {
    expect((await adm.client.from('shots').select('id').eq('id', visible)).data).toEqual([{ id: visible }])
    expect(await urlsFor(adm.client, [visible])).toEqual([visible])
  })

  it('a non-admin member reads no row, no link, no signed URL and a null shotDetail for the hidden Shot, while the visible Shot is theirs to read (twin)', async () => {
    expect((await b.client.from('shots').select('id').eq('id', visible)).data).toEqual([{ id: visible }])
    expect((await b.client.from('shots').select('id').eq('id', hidden)).data).toEqual([])
    expect((await b.client.from('shot_links').select('shot_id').eq('shot_id', hidden)).data).toEqual([])
    expect(await urlsFor(b.client, [hidden, visible])).toEqual([visible])
    expect(await detailOf(b.client, hidden)).toBeNull()
  })

  it('a signed-out client reads neither the hidden nor the visible Shot', async () => {
    expectNothingRead(await anon().from('shots').select('id').eq('id', hidden))
    expectNothingRead(await anon().from('shots').select('id').eq('id', visible))
  })

  it('the admin cannot read a private, never-shared Shot: no row, no link, [] from shotImageUrls, null from shotDetail', async () => {
    const byId = await adm.client.from('shots').select('*').eq('id', priv)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([]) // no row, so no EXIF either
    expect((await adm.client.from('shots').select('id').eq('owner_id', a.id)).data?.map((r) => r.id)).not.toContain(priv)
    expect((await adm.client.from('shot_links').select('shot_id').eq('shot_id', priv)).data).toEqual([])
    expect(await urlsFor(adm.client, [priv])).toEqual([])
    expect(await detailOf(adm.client, priv)).toBeNull()
    // twin: the owner reads the same Shot, so the denial is the policy, not a typo
    expect((await a.client.from('shots').select('id').eq('id', priv)).data).toEqual([{ id: priv }])
  })

  it('a reported Shot its owner made private again leaves the admin read at once', async () => {
    const id = await reported(a, c)
    expect((await adm.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }]) // twin: readable while shared
    expect((await a.client.from('shots').update({ is_shared: false }).eq('id', id)).error).toBeNull()
    expect((await adm.client.from('shots').select('id').eq('id', id)).data).toEqual([])
    expect(await urlsFor(adm.client, [id])).toEqual([])
    expect(await detailOf(adm.client, id)).toBeNull()
    expect((await a.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }]) // the owner still has it
  })

  it('the admin reads nothing extra by scanning: an unfiltered read of another owner returns only that owner shared Shots', async () => {
    const rows = (await adm.client.from('shots').select('id, is_shared').eq('owner_id', a.id)).data ?? []
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r: { is_shared: boolean }) => r.is_shared)).toBe(true)
  })

  it('the admin cannot change or delete the Shot: no update grant on is_hidden, no delete policy (non-destructive, G1)', async () => {
    const upd = await adm.client.from('shots').update({ is_hidden: false }).eq('id', hidden)
    expect(upd.error?.code).toBe(PERMISSION_DENIED)
    await adm.client.from('shots').delete().eq('id', hidden)
    await adm.client.from('shots').update({ is_shared: false }).eq('id', hidden) // owner-only policy: zero rows
    expect(await shotState(hidden)).toEqual({ is_shared: true, is_hidden: true }) // Shot still there, untouched
  })

  it('the admin tab Everyone still hides the hidden Shot (app filter) while the row is readable to the admin', async () => {
    expect((await adm.client.from('shots').select('id').eq('id', hidden)).data).toEqual([{ id: hidden }]) // twin: RLS lets the admin read it
    const ids = await wallIds(adm.client)
    expect(ids).toContain(visible)
    expect(ids).not.toContain(hidden)
    expect(ids).not.toContain(priv)
  })
})

describe('the admin reads reports but never reporter_id', () => {
  let shotId: string

  beforeAll(async () => {
    shotId = await reported(a, c, 'personal_or_private')
  })

  it('the admin reads the granted columns of the open report', async () => {
    const { data, error } = await adm.client.from('reports').select(COLUMNS).eq('shot_id', shotId)
    expect(error).toBeNull()
    expect(data).toEqual([expect.objectContaining({ shot_id: shotId, reason: 'personal_or_private', resolved_at: null, resolution: null })])
    expect(Object.keys(data?.[0] ?? {}).sort()).toEqual(COLUMNS.split(', ').sort())
  })

  it.each([
    ['reporter_id', 'reporter_id'],
    ['reporter_id with granted columns', 'shot_id, reason, reporter_id'],
    ['*', '*'],
  ])('the admin selecting %s is refused with 42501', async (_name, columns) => {
    const { data, error } = await adm.client.from('reports').select(columns).eq('shot_id', shotId)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data ?? []).toEqual([])
  })

  it('the admin cannot filter by reporter_id to learn who reported', async () => {
    const { error } = await adm.client.from('reports').select('id').eq('reporter_id', c.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('a non-admin (the reporter, the owner, another member) and a signed-out client read no report', async () => {
    for (const client of [c.client, a.client, b.client, anon()]) {
      expectNothingRead(await client.from('reports').select(COLUMNS).eq('shot_id', shotId))
    }
  })

  it('the admin cannot read the report of a Shot its owner has since made private (session decision), and can again once shared', async () => {
    const id = await reported(a, c)
    expect((await adm.client.from('reports').select('shot_id').eq('shot_id', id)).data).toEqual([{ shot_id: id }]) // twin
    expect((await a.client.from('shots').update({ is_shared: false }).eq('id', id)).error).toBeNull()
    expect((await adm.client.from('reports').select('shot_id').eq('shot_id', id)).data).toEqual([])
    expect(await reportsOf(id)).toHaveLength(1) // the report is still stored
    expect((await a.client.from('shots').update({ is_shared: true }).eq('id', id)).error).toBeNull()
    expect((await adm.client.from('reports').select('shot_id').eq('shot_id', id)).data).toEqual([{ shot_id: id }])
  })

  it('the admin cannot update or delete a report directly: only the RPC resolves reports', async () => {
    const upd = await adm.client.from('reports').update({ resolved_at: '2026-10-17T00:00:00Z', resolution: 'restored' }).eq('shot_id', shotId)
    expect(upd.error?.code).toBe(PERMISSION_DENIED)
    const del = await adm.client.from('reports').delete().eq('shot_id', shotId)
    expect(del.error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(shotId)).toEqual([{ reporter_id: c.id, reason: 'personal_or_private', resolved_at: null, resolution: null }])
  })
})

describe('resolve_shot_reports: who may call it', () => {
  it('a non-admin member gets 42501 and the Shot and its report stay as they were; the admin on the same Shot succeeds (twin)', async () => {
    const id = await reported(a, c)
    const denied = await resolve(b.client, id, 'restored')
    expect(denied.error?.code).toBe(PERMISSION_DENIED)
    expect(await shotState(id)).toEqual({ is_shared: true, is_hidden: true })
    expect(await reportsOf(id)).toEqual([{ reporter_id: c.id, reason: 'offensive', resolved_at: null, resolution: null }])
    expect((await resolve(adm.client, id, 'restored')).error).toBeNull()
  })

  it.each([['the owner', () => a], ['the reporter', () => c]])('%s cannot resolve reports on their own report (42501)', async (_who, who) => {
    const id = await reported(a, c)
    expect((await resolve(who().client, id, 'restored')).error?.code).toBe(PERMISSION_DENIED)
    expect(await shotState(id)).toEqual({ is_shared: true, is_hidden: true })
  })

  it('a signed-out client cannot call it (execute revoked from anon)', async () => {
    const id = await reported(a, c)
    const { error } = await resolve(anon(), id, 'restored')
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await shotState(id)).toEqual({ is_shared: true, is_hidden: true })
    expect((await reportsOf(id))[0]?.resolved_at).toBeNull()
  })

  it('the not-admin check runs first: a non-admin with a bad action or a private Shot still gets 42501, not 22023 or P0002', async () => {
    const id = await reported(a, c)
    const priv = await mk(a, false)
    expect((await resolve(b.client, id, 'delete')).error?.code).toBe(PERMISSION_DENIED)
    expect((await resolve(b.client, priv, 'restored')).error?.code).toBe(PERMISSION_DENIED)
    expect((await resolve(anon(), id, 'delete')).error?.code).toBe(PERMISSION_DENIED)
  })

  it('an account that is not an admin cannot become one by calling the RPC or by updating its own profile', async () => {
    expect((await b.client.from('profiles').update({ is_admin: true }).eq('id', b.id)).error?.code).toBe(PERMISSION_DENIED)
    const id = await reported(a, c)
    expect((await resolve(b.client, id, 'removed')).error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('profiles').select('is_admin').eq('id', b.id).single()).data).toEqual({ is_admin: false })
  })
})

describe('resolve_shot_reports: what the admin may pass', () => {
  it.each([
    ['an unknown word', 'delete'],
    ['the wrong case', 'Restored'],
    ['a trailing space', 'removed '],
    ['an empty string', ''],
    ['a Shot status instead of an action', 'hidden'],
    ['5,000 characters', 'x'.repeat(5000)],
    ['null', null],
  ])('the admin passing %s gets 22023 and nothing changes', async (_name, action) => {
    const id = await reported(a, c)
    const { error } = await resolve(adm.client, id, action)
    expect(error?.code).toBe(INVALID_PARAMETER)
    expect(await shotState(id)).toEqual({ is_shared: true, is_hidden: true })
    expect((await reportsOf(id))[0]?.resolved_at).toBeNull()
  })

  it('a private, never-shared Shot answers P0002 and is never touched, even with a valid action', async () => {
    const priv = await mk(a, false)
    for (const action of ['restored', 'removed']) {
      expect((await resolve(adm.client, priv, action)).error?.code).toBe(NOT_FOUND)
    }
    expect(await shotState(priv)).toEqual({ is_shared: false, is_hidden: false })
  })

  it('a Shot id that does not exist answers P0002', async () => {
    expect((await resolve(adm.client, crypto.randomUUID(), 'restored')).error?.code).toBe(NOT_FOUND)
  })

  it('the action check runs before the Shot check: a bad action on a private Shot is 22023', async () => {
    const priv = await mk(a, false)
    expect((await resolve(adm.client, priv, 'delete')).error?.code).toBe(INVALID_PARAMETER)
  })

  it('a reported Shot made private by its owner answers P0002: its open report stays open and it stays hidden', async () => {
    const id = await reported(a, c)
    expect((await a.client.from('shots').update({ is_shared: false }).eq('id', id)).error).toBeNull()
    expect((await resolve(adm.client, id, 'restored')).error?.code).toBe(NOT_FOUND)
    expect(await shotState(id)).toEqual({ is_shared: false, is_hidden: true })
    expect((await reportsOf(id))[0]).toMatchObject({ resolved_at: null, resolution: null })
  })
})

describe('restore: the Shot is back on Everyone for others and its reports are resolved', () => {
  it('the admin restores: no error, the Shot is no longer hidden, the report is resolved as restored', async () => {
    const id = await reported(a, c)
    const other = await mk(a) // untouched shared Shot, to prove the wall still works
    expect(await wallIds(b.client)).not.toContain(id) // before: hidden for everyone
    const { data, error } = await resolve(adm.client, id, 'restored')
    expect(error).toBeNull()
    expect(data).toBeNull() // returns void
    expect(await shotState(id)).toEqual({ is_shared: true, is_hidden: false })
    const [row] = await reportsOf(id)
    expect(row).toMatchObject({ reporter_id: c.id, resolution: 'restored' })
    expect(Date.now() - new Date(row?.resolved_at as string).getTime()).toBeLessThan(60_000)
    // another user, the former reporter and the admin now see it on Everyone; a row, a signed URL and a detail come back
    for (const u of [b, c, adm]) {
      expect(await wallIds(u.client)).toEqual(expect.arrayContaining([id, other]))
      expect((await u.client.from('shots').select('id, is_hidden').eq('id', id)).data).toEqual([{ id, is_hidden: false }])
      expect(await urlsFor(u.client, [id])).toEqual([id])
      expect(await detailOf(u.client, id)).toMatchObject({ id, is_hidden: false })
    }
    expectNothingRead(await anon().from('shots').select('id').eq('id', id)) // twin: signed out still reads nothing
  })

  it('after a restore the same user may report the Shot again: the open-report unique index allows it', async () => {
    const id = await reported(a, c)
    expect((await resolve(adm.client, id, 'restored')).error).toBeNull()
    expect((await report(c, id, 'other')).error).toBeNull()
    expect(await shotState(id)).toEqual({ is_shared: true, is_hidden: true }) // hidden again
    const rows = await reportsOf(id)
    expect(rows).toHaveLength(2)
    expect(rows.filter((r: { resolved_at: string | null }) => r.resolved_at === null)).toHaveLength(1)
    expect((await adm.client.from('reports').select('reason, resolved_at').eq('shot_id', id).is('resolved_at', null)).data).toEqual([{ reason: 'other', resolved_at: null }])
  })
})

describe('remove: the Shot stays off Everyone, the owner keeps it, its reports are resolved', () => {
  it('the admin removes: it stays hidden for others, the owner still reads it privately, the report is resolved as removed', async () => {
    const id = await reported(a, c)
    const { data, error } = await resolve(adm.client, id, 'removed')
    expect(error).toBeNull()
    expect(data).toBeNull()
    expect(await shotState(id)).toEqual({ is_shared: true, is_hidden: true }) // non-destructive (G1): the row is kept
    expect(await reportsOf(id)).toEqual([expect.objectContaining({ reporter_id: c.id, resolution: 'removed' })])
    expect((await reportsOf(id))[0]?.resolved_at).not.toBeNull()
    // the owner keeps the Shot: row, signed URL and detail
    expect((await a.client.from('shots').select('id, is_hidden').eq('id', id)).data).toEqual([{ id, is_hidden: true }])
    expect(await urlsFor(a.client, [id])).toEqual([id])
    expect(await detailOf(a.client, id)).toMatchObject({ id, isOwner: true })
    // everyone else still cannot read it, and it is not on any Everyone tab
    for (const u of [b, c]) {
      expect((await u.client.from('shots').select('id').eq('id', id)).data).toEqual([])
      expect(await wallIds(u.client)).not.toContain(id)
      expect(await urlsFor(u.client, [id])).toEqual([])
    }
    expect(await wallIds(adm.client)).not.toContain(id)
    // the admin still reads it (shared and hidden) until the owner makes it private
    expect((await adm.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }])
  })

  it('the removed Shot can be reported again by the same user only if it is visible: it is not, so the report is refused', async () => {
    const id = await reported(a, c)
    expect((await resolve(adm.client, id, 'removed')).error).toBeNull()
    expect((await report(c, id, 'other')).error?.code).toBe(PERMISSION_DENIED)
    expect(await reportsOf(id)).toHaveLength(1)
  })
})

describe('resolve_shot_reports resolves open reports on that Shot only', () => {
  it('every open report on the Shot is resolved with the action, and another Shot open report is untouched', async () => {
    const id = await reported(a, c, 'off_topic')
    expect((await admin().from('shots').update({ is_hidden: false }).eq('id', id)).error).toBeNull() // arrange: visible again, so a second reporter can report
    expect((await report(b, id, 'other')).error).toBeNull()
    expect(await reportsOf(id)).toHaveLength(2)
    const untouched = await reported(a, c, 'offensive')

    expect((await resolve(adm.client, id, 'removed')).error).toBeNull()
    const rows = await reportsOf(id)
    expect(rows).toHaveLength(2)
    for (const r of rows) expect(r).toMatchObject({ resolution: 'removed' })
    for (const r of rows) expect(r.resolved_at).not.toBeNull()
    expect(await reportsOf(untouched)).toEqual([{ reporter_id: c.id, reason: 'offensive', resolved_at: null, resolution: null }])
    expect(await shotState(untouched)).toEqual({ is_shared: true, is_hidden: true })
  })

  it('an already resolved report keeps its earlier resolved_at and resolution; only the open one takes the new action', async () => {
    const id = await reported(a, c, 'off_topic')
    const earlier = '2026-01-02T03:04:05+00:00'
    expect((await admin().from('reports').update({ resolved_at: earlier, resolution: 'restored' }).eq('shot_id', id)).error).toBeNull() // arrange
    expect((await admin().from('shots').update({ is_hidden: false }).eq('id', id)).error).toBeNull()
    expect((await report(b, id, 'other')).error).toBeNull() // a new open report by another member

    expect((await resolve(adm.client, id, 'removed')).error).toBeNull()
    const rows = await reportsOf(id)
    const old = rows.find((r: { reporter_id: string }) => r.reporter_id === c.id)
    const fresh = rows.find((r: { reporter_id: string }) => r.reporter_id === b.id)
    expect(new Date(old?.resolved_at as string).toISOString()).toBe(new Date(earlier).toISOString())
    expect(old?.resolution).toBe('restored')
    expect(fresh?.resolution).toBe('removed')
    expect(new Date(fresh?.resolved_at as string).getTime()).toBeGreaterThan(new Date(earlier).getTime())
  })

  it('once resolved, the Shot report no longer shows as open to the admin (the queue is read from open reports)', async () => {
    const id = await reported(a, c)
    const open = async () => (await adm.client.from('reports').select('shot_id').eq('shot_id', id).is('resolved_at', null)).data
    expect(await open()).toEqual([{ shot_id: id }]) // twin
    expect((await resolve(adm.client, id, 'restored')).error).toBeNull()
    expect(await open()).toEqual([])
  })
})
