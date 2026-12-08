import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { createShotArgs, grantUpload, ownShot, PERMISSION_DENIED, QUOTA_EXCEEDED } from './shots-fixtures'

// E1 share toggle. Red first: before the `shots_sharing` migration `is_shared` / `is_hidden` do not exist, so every
// positive step fails (column not found / permission denied) and the cap tests see 53400 instead of 42501.
// Contract (Blueprint 261016e E1): shots.is_shared and is_hidden are boolean not null default false; authenticated gets
// select (is_shared, is_hidden), insert (is_shared), update (is_shared); policy "owner updates sharing" for update.
// Nothing on is_hidden beyond select; nothing to anon. E3 (ADR 0032) adds the Everyone read: any signed-in user reads a shared, not-hidden Shot; private and hidden Shots stay owner-only.
// Access is asserted through anon-key clients. admin() arranges and reads state back after a denial.
// Every denial test first proves the owner CAN share the same row, so it cannot pass on a missing grant alone.

let a: TestUser
let b: TestUser

const state = async (id: string) =>
  (await admin().from('shots').select('owner_id, is_shared, is_hidden, aperture, device_type, iso').eq('id', id).single()).data
const share = (u: TestUser, id: string, shared: boolean) =>
  u.client.from('shots').update({ is_shared: shared }).eq('id', id).select('id, is_shared')

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
})

describe('shots: defaults', () => {
  it('a Shot inserted without the sharing columns is private and not hidden', async () => {
    const id = await ownShot(a)
    const { data, error } = await a.client.from('shots').select('is_shared, is_hidden').eq('id', id).single()
    expect(error).toBeNull()
    expect(data).toEqual({ is_shared: false, is_hidden: false })
  })

  it('the owner can insert a Shot already shared, but cannot insert is_hidden', async () => {
    const shared = await grantUpload(a)
    const ok = await a.client.from('shots').insert({ id: shared, owner_id: a.id, device_type: 'camera', is_shared: true })
    expect(ok.error).toBeNull()
    expect((await state(shared))?.is_shared).toBe(true)

    const hidden = await grantUpload(a)
    const denied = await a.client.from('shots').insert({ id: hidden, owner_id: a.id, device_type: 'camera', is_hidden: true })
    expect(denied.error?.code).toBe(PERMISSION_DENIED)
    expect(await state(hidden)).toBeNull()
  })
})

describe('shots: the owner changes is_shared only', () => {
  it('the owner shares, unshares and shares again, and reads each state back', async () => {
    const id = await ownShot(a)
    for (const next of [true, false, true]) {
      const up = await share(a, id, next)
      expect(up.error).toBeNull()
      expect(up.data).toEqual([{ id, is_shared: next }])
      expect((await a.client.from('shots').select('is_shared').eq('id', id).single()).data).toEqual({ is_shared: next })
      expect((await state(id))?.is_shared).toBe(next)
    }
  })

  it.each([
    ['is_hidden', { is_hidden: true }],
    ['aperture', { aperture: 2.8 }],
    ['iso', { iso: 6400 }],
    ['device_type', { device_type: 'phone' }],
    ['created_at', { created_at: '2020-01-01T00:00:00Z' }],
    ['owner_id', { owner_id: 'b' }],
    ['is_shared together with is_hidden', { is_shared: true, is_hidden: true }],
  ])('the owner updating %s is denied with 42501 and the row is unchanged', async (_name, patch) => {
    const id = await ownShot(a)
    expect((await share(a, id, true)).error).toBeNull() // positive twin on the same row
    expect((await share(a, id, false)).error).toBeNull()
    const before = await state(id)
    const value = 'owner_id' in patch ? { owner_id: b.id } : patch
    const { error } = await a.client.from('shots').update(value).eq('id', id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await state(id)).toEqual(before)
  })

  it("another user's update of is_shared changes 0 rows and leaves the row unchanged", async () => {
    const id = await ownShot(a)
    expect((await share(a, id, true)).error).toBeNull() // the owner can: the denial below is RLS, not a typo
    expect((await share(a, id, false)).error).toBeNull()
    const theirs = await share(b, id, true)
    expect(theirs.error).toBeNull()
    expect(theirs.data).toEqual([])
    expect((await state(id))?.is_shared).toBe(false)
    expect((await state(id))?.owner_id).toBe(a.id)
  })

  it('a signed-out client cannot update is_shared (42501)', async () => {
    const id = await ownShot(a)
    expect((await share(a, id, true)).error).toBeNull()
    expect((await share(a, id, false)).error).toBeNull()
    const { error } = await anon().from('shots').update({ is_shared: true }).eq('id', id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await state(id))?.is_shared).toBe(false)
  })
})

describe('shots: who reads a shared Shot (E3 Everyone read policy, ADR 0032)', () => {
  const linked = async (u: TestUser) => {
    const id = await ownShot(u)
    expect((await u.client.from('shot_links').insert({ shot_id: id, assignment_slug: 'c/framing', techniques: [] })).error).toBeNull()
    return id
  }

  it('another user reads a shared, not-hidden Shot and its shot_links, by id and in a list', async () => {
    const id = await linked(a)
    expect((await share(a, id, true)).error).toBeNull()
    const byId = await b.client.from('shots').select('id, is_shared').eq('id', id)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([{ id, is_shared: true }])
    const shared = await b.client.from('shots').select('id').eq('is_shared', true)
    expect(shared.data?.map((r) => r.id)).toContain(id)
    const links = await b.client.from('shot_links').select('shot_id').eq('shot_id', id)
    expect(links.error).toBeNull()
    expect(links.data).toEqual([{ shot_id: id }])
  })

  it('another user sees no shots row and no shot_links row for a private Shot, by id or in a list, and unsharing hides it again', async () => {
    const id = await linked(a)
    expect((await a.client.from('shots').select('id').eq('id', id).single()).data).toEqual({ id })
    const check = async () => {
      const byId = await b.client.from('shots').select('id').eq('id', id)
      expect(byId.error).toBeNull()
      expect(byId.data).toEqual([])
      expect((await b.client.from('shots').select('id').eq('owner_id', a.id)).data?.map((r) => r.id)).not.toContain(id)
      const links = await b.client.from('shot_links').select('shot_id').eq('shot_id', id)
      expect(links.error).toBeNull()
      expect(links.data).toEqual([])
    }
    await check() // private from the start
    expect((await share(a, id, true)).error).toBeNull()
    expect((await b.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }]) // positive twin: shared is readable
    expect((await share(a, id, false)).error).toBeNull()
    await check() // private again
  })

  it('another user sees no shots row and no shot_links row for a shared Shot a report hid, while the owner still reads it', async () => {
    const id = await linked(a)
    expect((await share(a, id, true)).error).toBeNull()
    expect((await b.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }]) // readable before the hide
    expect((await admin().from('shots').update({ is_hidden: true }).eq('id', id)).error).toBeNull() // arrange: a report hid it
    const byId = await b.client.from('shots').select('id').eq('id', id)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([])
    const links = await b.client.from('shot_links').select('shot_id').eq('shot_id', id)
    expect(links.data).toEqual([])
    expect((await a.client.from('shots').select('id, is_hidden').eq('id', id).single()).data).toEqual({ id, is_hidden: true })
  })

  it('a signed-out client reads no shared Shot and no shot_links', async () => {
    const id = await linked(a)
    expect((await share(a, id, true)).error).toBeNull()
    expect((await b.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }]) // signed in can, signed out cannot
    const shots = await anon().from('shots').select('id').eq('id', id)
    expect(shots.error?.code).toBe(PERMISSION_DENIED)
    expect(shots.data ?? []).toEqual([])
    const links = await anon().from('shot_links').select('shot_id').eq('shot_id', id)
    expect(links.data ?? []).toEqual([])
  })
})

// Learn L3 LOW: the three cap triggers run before RLS, so a caller holding a foreign id could tell 53400 from 42501.
// Contract: for an authenticated caller the trigger returns early when the row's owner/user is not auth.uid(), leaving the
// insert to RLS (42501). Service role (no auth.uid()) still gets the cap, and so does the owner on their own rows.
describe('cap triggers: a foreign owner id gives 42501, never 53400', () => {
  it('upload_grants: a foreign user_id at the 60-per-hour cap is denied by RLS; service role and the owner still hit the cap', async () => {
    const victim = await makeUser()
    const rows = Array.from({ length: 60 }, () => ({ shot_id: crypto.randomUUID(), user_id: victim.id }))
    expect((await admin().from('upload_grants').insert(rows)).error).toBeNull() // arrange: victim at the cap

    const foreign = await b.client.from('upload_grants').insert({ shot_id: crypto.randomUUID(), user_id: victim.id })
    expect(foreign.error?.code).toBe(PERMISSION_DENIED)

    const service = await admin().from('upload_grants').insert({ shot_id: crypto.randomUUID(), user_id: victim.id })
    expect(service.error?.code).toBe(QUOTA_EXCEEDED)
    const own = await victim.client.from('upload_grants').insert({ shot_id: crypto.randomUUID(), user_id: victim.id })
    expect(own.error?.code).toBe(QUOTA_EXCEEDED)
  })

  it('shot_links: a link on a foreign Shot that already has 10 links is denied by RLS; service role and the owner still hit the cap', async () => {
    const victim = await makeUser()
    const id = await ownShot(victim)
    const ten = Array.from({ length: 10 }, (_, i) => ({ shot_id: id, assignment_slug: `c/link-${i + 1}`, techniques: [] }))
    expect((await victim.client.from('shot_links').insert(ten)).error).toBeNull()
    const extra = (slug: string) => ({ shot_id: id, assignment_slug: slug, techniques: [] })

    const foreign = await b.client.from('shot_links').insert(extra('c/intruder'))
    expect(foreign.error?.code).toBe(PERMISSION_DENIED)

    const service = await admin().from('shot_links').insert(extra('c/service-11'))
    expect(service.error?.code).toBe(QUOTA_EXCEEDED)
    const own = await victim.client.from('shot_links').insert(extra('c/own-11'))
    expect(own.error?.code).toBe(QUOTA_EXCEEDED)
    expect((await admin().from('shot_links').select('assignment_slug').eq('shot_id', id)).data).toHaveLength(10)
  })

  it('shots: a foreign owner_id at the 2,000 quota is denied by RLS; service role and the owner still hit the quota', async () => {
    const victim = await makeUser()
    const fill = Array.from({ length: 2000 }, () => ({ id: crypto.randomUUID(), owner_id: victim.id, device_type: 'phone' }))
    expect((await admin().from('shots').insert(fill)).error).toBeNull() // arrange: victim at the quota

    const mine = await grantUpload(b)
    const foreign = await b.client.from('shots').insert({ id: mine, owner_id: victim.id, device_type: 'camera' })
    expect(foreign.error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('shots').select('id').eq('id', mine)).data).toEqual([])

    const service = await admin().from('shots').insert({ id: crypto.randomUUID(), owner_id: victim.id, device_type: 'phone' })
    expect(service.error?.code).toBe(QUOTA_EXCEEDED)
    const own = await grantUpload(victim)
    expect((await victim.client.from('shots').insert({ id: own, owner_id: victim.id, device_type: 'phone' })).error?.code).toBe(QUOTA_EXCEEDED)
    expect((await victim.client.rpc('create_shot', createShotArgs(own))).error?.code).toBe(QUOTA_EXCEEDED)
  }, 120_000)
})
