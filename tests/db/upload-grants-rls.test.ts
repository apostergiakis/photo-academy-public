import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { grantUpload, PERMISSION_DENIED, UNIQUE_VIOLATION } from './shots-fixtures'

// Red first: before the migration PostgREST answers PGRST205 and every test fails.
// admin() reads state back after a denial; it never asserts access.

let a: TestUser
let b: TestUser
let grantOfA: string

const adminGrant = async (id: string) => (await admin().from('upload_grants').select('shot_id, user_id').eq('shot_id', id)).data ?? []

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  grantOfA = await grantUpload(a)
})

describe('upload_grants: select', () => {
  it('the owner reads their own grant', async () => {
    const { data, error } = await a.client.from('upload_grants').select('shot_id, user_id, issued_at').eq('shot_id', grantOfA)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]).toMatchObject({ shot_id: grantOfA, user_id: a.id, issued_at: expect.any(String) })
  })

  it("another user reads none of the owner's grants", async () => {
    const byId = await b.client.from('upload_grants').select('shot_id').eq('shot_id', grantOfA)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([])
    const all = await b.client.from('upload_grants').select('shot_id')
    expect(all.data?.map((r) => r.shot_id)).not.toContain(grantOfA)
  })

  it('an anonymous client cannot read grants', async () => {
    const { data, error } = await anon().from('upload_grants').select('shot_id').eq('shot_id', grantOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data ?? []).toEqual([])
  })
})

describe('upload_grants: insert', () => {
  it('the owner inserts a grant for themselves', async () => {
    const id = crypto.randomUUID()
    const { error } = await a.client.from('upload_grants').insert({ shot_id: id, user_id: a.id })
    expect(error).toBeNull()
    expect(await adminGrant(id)).toEqual([{ shot_id: id, user_id: a.id }])
  })

  it('rejects a grant issued in the name of another user', async () => {
    const id = crypto.randomUUID()
    const { error } = await b.client.from('upload_grants').insert({ shot_id: id, user_id: a.id })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminGrant(id)).toEqual([])
  })

  it("rejects a grant for an id someone else already holds, leaving the owner's grant intact", async () => {
    const { error } = await b.client.from('upload_grants').insert({ shot_id: grantOfA, user_id: b.id })
    expect(error).not.toBeNull()
    expect(await adminGrant(grantOfA)).toEqual([{ shot_id: grantOfA, user_id: a.id }])
  })

  it('rejects a second grant with the same id', async () => {
    const { error } = await a.client.from('upload_grants').insert({ shot_id: grantOfA, user_id: a.id })
    expect(error?.code).toBe(UNIQUE_VIOLATION)
  })

  it('an anonymous client cannot insert a grant', async () => {
    const id = crypto.randomUUID()
    const { error } = await anon().from('upload_grants').insert({ shot_id: id, user_id: a.id })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminGrant(id)).toEqual([])
  })

  it('does not let the client backdate issued_at (the hourly limit counts it)', async () => {
    const id = crypto.randomUUID()
    const { error } = await a.client.from('upload_grants').insert({ shot_id: id, user_id: a.id, issued_at: '2020-01-01T00:00:00Z' })
    expect(error?.code).toBe(PERMISSION_DENIED) // issued_at is not in the column-level insert grant
    expect(await adminGrant(id)).toEqual([])
  })
})

describe('upload_grants: update and delete (nobody)', () => {
  it.each([['owner'], ['other user'], ['anonymous']])('the %s cannot update a grant', async (who) => {
    const c = who === 'owner' ? a.client : who === 'other user' ? b.client : anon()
    const { error } = await c.from('upload_grants').update({ user_id: b.id }).eq('shot_id', grantOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminGrant(grantOfA)).toEqual([{ shot_id: grantOfA, user_id: a.id }])
  })

  it.each([['owner'], ['other user'], ['anonymous']])('the %s cannot delete a grant', async (who) => {
    const c = who === 'owner' ? a.client : who === 'other user' ? b.client : anon()
    const { error } = await c.from('upload_grants').delete().eq('shot_id', grantOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminGrant(grantOfA)).toHaveLength(1)
  })
})

// Hourly cap (RED until the migration adds it). Contract: before-insert row trigger on upload_grants; counts the
// NEW.user_id's grants with issued_at > now() - interval '1 hour' (the row being inserted is not counted, rows of the same
// statement are); raises errcode 53400 with a message matching /hour|limit/i when that count is already >= 60.
describe('upload_grants: 60 per user per rolling hour', () => {
  const LIMIT = 60
  const QUOTA_EXCEEDED = '53400'
  const rows = (u: TestUser, n: number) => Array.from({ length: n }, () => ({ shot_id: crypto.randomUUID(), user_id: u.id }))
  const countOf = async (u: TestUser) =>
    (await admin().from('upload_grants').select('shot_id', { count: 'exact', head: true }).eq('user_id', u.id)).count

  it('accepts 60 grants in an hour and rejects the 61st', async () => {
    const u = await makeUser()
    const first = await u.client.from('upload_grants').insert(rows(u, LIMIT))
    expect(first.error).toBeNull()
    const over = await u.client.from('upload_grants').insert(rows(u, 1))
    expect(over.error?.code).toBe(QUOTA_EXCEEDED)
    expect(over.error?.message).toMatch(/hour|limit/i)
    expect(await countOf(u)).toBe(LIMIT)
  })

  it("one user's 60 grants do not block another user", async () => {
    const u = await makeUser()
    await u.client.from('upload_grants').insert(rows(u, LIMIT))
    const other = await makeUser()
    expect((await other.client.from('upload_grants').insert(rows(other, 1))).error).toBeNull()
  })

  it('does not count grants older than an hour', async () => {
    const u = await makeUser()
    const old = rows(u, LIMIT).map((r) => ({ ...r, issued_at: new Date(Date.now() - 2 * 3600_000).toISOString() }))
    expect((await admin().from('upload_grants').insert(old)).error).toBeNull() // arrange: backdated, service role only
    expect(await countOf(u)).toBe(LIMIT)
    expect((await u.client.from('upload_grants').insert(rows(u, 1))).error).toBeNull()
  })

  it('rejects a single bulk insert of 61 rows as a whole', async () => {
    const u = await makeUser()
    const { error } = await u.client.from('upload_grants').insert(rows(u, LIMIT + 1))
    expect(error?.code).toBe(QUOTA_EXCEEDED)
    expect(await countOf(u)).toBe(0)
  })
})
