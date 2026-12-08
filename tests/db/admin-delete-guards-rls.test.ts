import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { grantUpload, PERMISSION_DENIED } from './shots-fixtures'

// PRD 8 / ADR 0040, subtask 4.4 rework A. Red first: migration admin_delete_guards does not exist, so admin_last_grant_at is missing
// (PGRST202) and admin_upload_grant_ids is not yet ordered. Contract: admin_upload_grant_ids(p_user_id) returns the same setof uuid
// ordered by shot_id; admin_last_grant_at(p_user_id) -> timestamptz, max(issued_at) of that user's upload_grants (null for none); both
// gate with 42501 first, execute revoked from public and anon, granted to authenticated. The local DB holds more than 1,000 users, so
// every read here is about seeded users only. admin() arranges data and reads back issued_at; access is asserted through anon-key clients.

const SLOW = 60_000
const ZERO = '00000000-0000-0000-0000-000000000000'
let adm: TestUser
let normal: TestUser
let withGrants: TestUser
let empty: TestUser
let grants: string[]

beforeAll(async () => {
  ;[adm, normal, withGrants, empty] = [await makeUser(), await makeUser(), await makeUser(), await makeUser()]
  expect((await admin().from('profiles').update({ is_admin: true }).eq('id', adm.id)).error).toBeNull() // arrange only
  grants = []
  for (let i = 0; i < 6; i++) grants.push(await grantUpload(withGrants))
}, SLOW)

describe('admin_upload_grant_ids is ordered', () => {
  it('returns every grant of the user in ascending shot_id order (six grants, so an unordered scan would show)', async () => {
    const { data, error } = await adm.client.rpc('admin_upload_grant_ids', { p_user_id: withGrants.id })
    expect(error).toBeNull()
    expect(data).toEqual([...grants].sort())
  }, SLOW)

  it('returns an empty list for a user with no grants', async () => {
    const { data, error } = await adm.client.rpc('admin_upload_grant_ids', { p_user_id: empty.id })
    expect(error).toBeNull()
    expect(data).toEqual([])
  }, SLOW)
})

describe('admin_last_grant_at', () => {
  it('returns the newest issued_at of the user (read back as state with the service role)', async () => {
    const { data: rows } = await admin().from('upload_grants').select('issued_at').eq('user_id', withGrants.id)
    const newest = Math.max(...(rows ?? []).map((r) => Date.parse((r as { issued_at: string }).issued_at)))
    expect(rows).toHaveLength(6)
    const { data, error } = await adm.client.rpc('admin_last_grant_at', { p_user_id: withGrants.id })
    expect(error).toBeNull()
    expect(Date.parse(data as string)).toBe(newest)
  }, SLOW)

  it('returns null for a user with no grants (a real answer, not an error)', async () => {
    const { data, error } = await adm.client.rpc('admin_last_grant_at', { p_user_id: empty.id })
    expect(error).toBeNull()
    expect(data).toBeNull()
  }, SLOW)

  it('returns null for an unknown user id', async () => {
    const { data, error } = await adm.client.rpc('admin_last_grant_at', { p_user_id: ZERO })
    expect(error).toBeNull()
    expect(data).toBeNull()
  }, SLOW)
})

describe.each([['admin_upload_grant_ids'], ['admin_last_grant_at']])('%s gate', (fn) => {
  it('raises 42501 for a signed-in non-admin, for a real target and an unknown one (nothing leaks)', async () => {
    for (const p_user_id of [withGrants.id, ZERO]) {
      const { data, error } = await normal.client.rpc(fn, { p_user_id })
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(data).toBeNull()
    }
  }, SLOW)

  it('raises 42501 for a user asking about their own grants (not an admin, so no)', async () => {
    expect((await withGrants.client.rpc(fn, { p_user_id: withGrants.id })).error?.code).toBe(PERMISSION_DENIED)
  }, SLOW)

  it('is denied to an anonymous client, never as a missing function', async () => {
    const { data, error } = await anon().rpc(fn, { p_user_id: withGrants.id })
    expect(error?.code).toMatch(/^(42501|PGRST30\d)$/)
    expect(data).toBeNull()
  }, SLOW)
})
