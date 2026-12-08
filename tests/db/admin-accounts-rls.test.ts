import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { createBoard } from './boards-fixtures'
import { grantUpload, ownShot, PERMISSION_DENIED } from './shots-fixtures'

// PRD 8 / ADR 0040, subtask 4.1. Red first: before the `admin_accounts` migration PostgREST answers PGRST202
// (function not found) for every call. Contract for the migration engineer (all `security definer`, empty search_path,
// gate FIRST: 42501 unless private.is_admin(); execute revoked from public and anon, granted to authenticated):
//   admin_accounts() -> setof (user_id uuid, username text, created_at timestamptz, last_sign_in_at timestamptz,
//     banned_until timestamptz, is_admin boolean), exactly these six columns, ordered by username; username is the
//     local part of auth email `<u>@users.invalid`, null for any other shape.
//   admin_target_is_admin(p_user_id uuid) -> boolean
//   admin_shot_counts() -> setof (owner_id uuid, shot_count bigint), only owners with at least one Shot
//   admin_boards_created(p_user_id uuid) -> bigint
//   admin_upload_grant_ids(p_user_id uuid) -> setof uuid (shot_id), every upload_grants row of that user
// Access is asserted through anon-key clients. Seeding goes through the users' own clients; admin() (service role) only
// promotes the admin, as in admin-review-rls.test.ts. The "user cannot set profiles.is_admin" denial already lives in
// profiles-rls.test.ts (E4 is_admin block) and is not duplicated here.

const SLOW = 30_000
const makeAdmin = async () => {
  const u = await makeUser()
  expect((await admin().from('profiles').update({ is_admin: true }).eq('id', u.id)).error).toBeNull() // arrange only
  return u
}
const SIX = ['banned_until', 'created_at', 'is_admin', 'last_sign_in_at', 'user_id', 'username']

let adm: TestUser
let normal: TestUser
let u1: TestUser // 2 Shots, 3 grants (one without a Shot), 2 Boards
let u2: TestUser // 1 Shot, 1 grant, 1 Board
let u3: TestUser // nothing
let u1Shots: string[]
let u1Grants: string[]
let u2Grants: string[]

beforeAll(async () => {
  ;[adm, normal, u1, u2, u3] = [await makeAdmin(), await makeUser(), await makeUser(), await makeUser(), await makeUser()]
  u1Shots = [await ownShot(u1), await ownShot(u1)]
  u1Grants = [...u1Shots, await grantUpload(u1)]
  u2Grants = [await ownShot(u2)]
  await createBoard(u1)
  await createBoard(u1)
  await createBoard(u2)
}, SLOW)

afterAll(async () => {
  await admin().from('shots').delete().in('owner_id', [u1.id, u2.id])
})

type Call = [name: string, args: Record<string, unknown> | undefined]
const ZERO = '00000000-0000-0000-0000-000000000000'
const calls = (target: string): Call[] => [
  ['admin_accounts', undefined],
  ['admin_target_is_admin', { p_user_id: target }],
  ['admin_shot_counts', undefined],
  ['admin_boards_created', { p_user_id: target }],
  ['admin_upload_grant_ids', { p_user_id: target }],
]

describe('admin account read functions: gate', () => {
  const SHAPE: Record<string, (d: unknown) => boolean> = {
    admin_accounts: Array.isArray,
    admin_target_is_admin: (d) => typeof d === 'boolean',
    admin_shot_counts: Array.isArray,
    admin_boards_created: (d) => Number.isFinite(Number(d)) && d !== null,
    admin_upload_grant_ids: Array.isArray,
  }
  it.each(calls(ZERO))('%s returns data of the expected type for an admin caller', async (name, args) => {
    const { data, error } = await adm.client.rpc(name, args)
    expect(error).toBeNull()
    expect(SHAPE[name]?.(data)).toBe(true)
  })

  it.each(calls(ZERO))('%s raises 42501 for a signed-in non-admin', async (name, args) => {
    const { data, error } = await normal.client.rpc(name, args)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data).toBeNull()
  })

  it.each(calls(ZERO))('%s is denied to an anonymous client', async (name, args) => {
    const { data, error } = await anon().rpc(name, args)
    expect(error).not.toBeNull()
    expect(error?.code).toMatch(/^(42501|PGRST30\d)$/) // never PGRST202: a missing function must not pass
    expect(data).toBeNull()
  })

  it('the gate answers a non-admin before the target is looked at (a real user id gives the same 42501)', async () => {
    for (const [name, args] of calls(u1.id)) {
      expect((await normal.client.rpc(name, args)).error?.code, name).toBe(PERMISSION_DENIED)
    }
  })
})

// PostgREST caps a response at max_rows (1000) and the local DB may hold more accounts, so every lookup filters the
// set-returning RPC to the seeded ids before the limit applies.
type Row = { user_id: string; username: string | null; created_at: string; banned_until: string | null; is_admin: boolean }
const accountsOf = async (...ids: string[]) => {
  const { data, error } = await adm.client.rpc('admin_accounts').in('user_id', ids)
  expect(error).toBeNull()
  return data as Row[]
}

describe('admin_accounts', () => {
  it('returns exactly the six columns and nothing else from auth.users', async () => {
    const rows = await accountsOf(adm.id, u1.id, u2.id, u3.id)
    expect(rows).toHaveLength(4)
    for (const row of rows) expect(Object.keys(row).sort()).toEqual(SIX)
  })

  it('maps a seeded account to its username, admin flag and timestamps, and orders by username', async () => {
    const rows = await accountsOf(adm.id, u1.id, u2.id, u3.id)
    const byId = new Map(rows.map((r) => [r.user_id, r]))
    expect(byId.get(u1.id)).toMatchObject({ username: u1.username, is_admin: false, banned_until: null })
    expect(byId.get(adm.id)).toMatchObject({ username: adm.username, is_admin: true })
    expect(Number.isNaN(Date.parse(byId.get(u1.id)?.created_at ?? ''))).toBe(false)
    const names = rows.map((r) => r.username)
    expect(names).toEqual([adm.username, u1.username, u2.username, u3.username].sort()) // order among the seeded users
  })

  it('returns username null for an account whose email is not <u>@users.invalid', async () => {
    const email = `odd_${crypto.randomUUID().slice(0, 8)}@example.com`
    const made = await admin().auth.admin.createUser({ email, password: `pw-${crypto.randomUUID()}`, email_confirm: true }) // arrange
    expect(made.error).toBeNull()
    const id = made.data.user?.id as string
    try {
      expect(await accountsOf(id)).toMatchObject([{ user_id: id, username: null }])
    } finally {
      await admin().auth.admin.deleteUser(id)
    }
  })

  it('shows banned_until for a banned account', async () => {
    const until = new Date(Date.now() + 3_600_000).toISOString()
    expect((await admin().auth.admin.updateUserById(u3.id, { ban_duration: '1h' })).error).toBeNull() // arrange
    try {
      const banned = (await accountsOf(u3.id))[0]?.banned_until
      expect(banned).not.toBeNull()
      expect(Math.abs(Date.parse(banned as string) - Date.parse(until))).toBeLessThan(120_000)
    } finally {
      await admin().auth.admin.updateUserById(u3.id, { ban_duration: 'none' })
    }
  })
})

describe('admin_target_is_admin', () => {
  it('is true for an admin and false for a normal user', async () => {
    expect((await adm.client.rpc('admin_target_is_admin', { p_user_id: adm.id })).data).toBe(true)
    expect((await adm.client.rpc('admin_target_is_admin', { p_user_id: u1.id })).data).toBe(false)
  })
})

describe('admin_shot_counts, admin_boards_created, admin_upload_grant_ids: seeded data, never mixed', () => {
  it('counts Shots per owner, only for owners with at least one Shot', async () => {
    const { data, error } = await adm.client.rpc('admin_shot_counts').in('owner_id', [u1.id, u2.id, u3.id])
    expect(error).toBeNull()
    const rows = data as { owner_id: string; shot_count: number | string }[]
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual(['owner_id', 'shot_count'])
    const counts = new Map(rows.map((r) => [r.owner_id, Number(r.shot_count)]))
    expect(counts.get(u1.id)).toBe(2)
    expect(counts.get(u2.id)).toBe(1)
    expect(counts.has(u3.id)).toBe(false)
  })

  it('counts Boards created per user', async () => {
    const n = async (u: TestUser) => Number((await adm.client.rpc('admin_boards_created', { p_user_id: u.id })).data)
    expect(await n(u1)).toBe(2)
    expect(await n(u2)).toBe(1)
    expect(await n(u3)).toBe(0)
  })

  it('lists every upload grant of a user, including grants with no Shot, and no one else', async () => {
    const ids = async (u: TestUser) =>
      ((await adm.client.rpc('admin_upload_grant_ids', { p_user_id: u.id })).data as string[]).slice().sort()
    expect(await ids(u1)).toEqual([...u1Grants].sort())
    expect(await ids(u2)).toEqual([...u2Grants].sort())
    expect(await ids(u3)).toEqual([])
  })
})
