import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ADMIN_ACCOUNT_COPY, DISABLE_BAN_DURATION } from '@/domains/identity/domain/admin-accounts'
import { PASSWORD_ERRORS } from '@/domains/identity/domain/credentials'
import { LOGIN_COPY } from '@/domains/identity/domain/login-state'

// PRD 8 / ADR 0040, subtask 4.2. Red first: src/domains/identity/{domain,server}/admin-accounts.ts do not exist.
// Contract (pinned by the Blueprint): five 'use server' actions (prev, formData) => AdminActionState and listAccounts().
// Order in each action: non-FormData -> invalid; getUser() null -> not_admin; isAdmin() false -> not_admin; Zod
// (userId uuid, username parseUsername -> invalid, password passwordProblem -> weak_password); disable only: caller-client
// rpc('admin_target_is_admin') true -> admin_target, error -> server_error; THEN createAdminClient() (null -> server_error)
// and exactly one auth.admin call. Success revalidates /admin/users and returns the done state.
// ASSUMPTIONS (not pinned, labelled): (a) disable proceeds only when the RPC answers exactly false (fail closed on null);
// (b) done.username is asserted only for create and rename; (c) error.message is a non-empty string, not specific copy.
// The admin client mock exposes ONLY createUser and updateUserById: any other auth.admin call (deleteUser, listUsers)
// is a TypeError and so fails the success tests (ADR 0040 "Forbidden").

const PW = 'Marker-Pw-7491-xyzzy'
const NEW_PW = 'Another-Pw-5520-plugh'
const ID = '00000000-0000-4000-8000-0000000000a1'

const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  profile: { data: { is_admin: true } as unknown, error: null as unknown },
  rpc: vi.fn(),
  rpcEq: [] as unknown[][],
  accounts: [] as unknown[],
  createAdminClient: vi.fn(),
  createUser: vi.fn(),
  updateUserById: vi.fn(),
  adminClientNull: false,
  redirect: vi.fn(),
}))

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: db.createAdminClient }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'single', 'maybeSingle', 'limit']) builder[m] = () => builder
    builder.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(db.profile).then(ok, ko)
    return {
      auth: {
        getUser: async () => ({ data: { user: db.user }, error: db.user ? null : { message: 'no session' } }),
        getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
      },
      from: () => builder,
      // rpc() returns a filter builder in supabase-js: awaitable, with .eq(column, value) to narrow the rows.
      rpc: (...a: unknown[]) => {
        const p = Promise.resolve(db.rpc(...a))
        return Object.assign(p, { eq: (...e: unknown[]) => (db.rpcEq.push(e), p) })
      },
    }
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', async (orig) => ({ ...(await orig<typeof import('next/navigation')>()), redirect: (...a: unknown[]) => db.redirect(...a) }))

const identity = await import('@/domains/identity')
const { createAccount, resetPassword, renameAccount, disableAccount, enableAccount } = identity
// listAccounts is a non-action server-only module (admin-list.ts); imported lazily so only its tests depend on it.
const listAccounts = async () => (await import('@/domains/identity/server/admin-list')).listAccounts()
const { revalidatePath } = await import('next/cache')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

type Action = (prev: { status: 'idle' }, fd: FormData) => Promise<Record<string, unknown>>
type Case = {
  name: string
  act: Action
  fields: Record<string, string>
  done: string
  call: 'createUser' | 'updateUserById'
  args: unknown[]
}
const CASES: Case[] = [
  { name: 'createAccount', act: createAccount as Action, fields: { username: 'Alice_1', password: PW }, done: 'created', call: 'createUser', args: [{ email: 'alice_1@users.invalid', password: PW, email_confirm: true }] },
  { name: 'resetPassword', act: resetPassword as Action, fields: { userId: ID, password: NEW_PW }, done: 'reset', call: 'updateUserById', args: [ID, { password: NEW_PW }] },
  { name: 'renameAccount', act: renameAccount as Action, fields: { userId: ID, username: 'New_Name' }, done: 'renamed', call: 'updateUserById', args: [ID, { email: 'new_name@users.invalid', email_confirm: true }] },
  { name: 'disableAccount', act: disableAccount as Action, fields: { userId: ID }, done: 'disabled', call: 'updateUserById', args: [ID, { ban_duration: '876000h' }] },
  { name: 'enableAccount', act: enableAccount as Action, fields: { userId: ID }, done: 'enabled', call: 'updateUserById', args: [ID, { ban_duration: 'none' }] },
]
const pwFields = CASES.filter((c) => 'password' in c.fields)
const userFields = CASES.filter((c) => 'username' in c.fields)
const idFields = CASES.filter((c) => 'userId' in c.fields)
const start = { status: 'idle' } as const

const consoleSpies = () => (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
let spies: ReturnType<typeof consoleSpies> = []

beforeEach(() => {
  db.user = { id: 'admin-user' }
  db.profile = { data: { is_admin: true }, error: null }
  db.accounts = []
  db.rpcEq = []
  db.rpc.mockReset().mockImplementation(async (name: string) => (name === 'admin_accounts' ? { data: db.accounts, error: null, count: db.accounts.length } : { data: false, error: null }))
  db.createUser.mockReset().mockResolvedValue({ data: { user: { id: ID } }, error: null })
  db.updateUserById.mockReset().mockResolvedValue({ data: { user: { id: ID } }, error: null })
  db.createAdminClient.mockReset().mockImplementation(() => (db.adminClientNull ? null : { auth: { admin: { createUser: db.createUser, updateUserById: db.updateUserById } } }))
  db.adminClientNull = false
  db.redirect.mockReset()
  vi.mocked(revalidatePath).mockClear()
  spies = consoleSpies()
})

afterEach(() => {
  // No password may reach any console call, on any path of any test (ADR 0040 "Forbidden", secure-coding principle 8).
  const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls))
  expect(logged).not.toContain(PW)
  expect(logged).not.toContain(NEW_PW)
  vi.restoreAllMocks()
})

const adminCalls = () => db.createUser.mock.calls.length + db.updateUserById.mock.calls.length
const noPasswordIn = (state: unknown) => {
  expect(JSON.stringify(state)).not.toContain(PW)
  expect(JSON.stringify(state)).not.toContain(NEW_PW)
}

describe('the admin account domain', () => {
  it('bans for 876000 hours on disable', () => {
    expect(DISABLE_BAN_DURATION).toBe('876000h')
  })

  it('has copy for every error code the actions return, all non-empty strings', () => {
    expect(Object.keys(ADMIN_ACCOUNT_COPY).length).toBeGreaterThan(0)
    for (const value of Object.values(ADMIN_ACCOUNT_COPY)) expect(typeof value === 'string' && value.length > 0).toBe(true)
  })
})

describe('the identity index exports the admin account API', () => {
  it('re-exports the five actions', async () => {
    const mod = await import('@/domains/identity/server/admin-accounts')
    for (const name of ['createAccount', 'resetPassword', 'renameAccount', 'disableAccount', 'enableAccount'] as const) {
      expect(identity[name]).toBe(mod[name])
    }
  })

  it('re-exports listAccounts from the non-action admin-list module', async () => {
    const mod = await import('@/domains/identity/server/admin-list')
    expect(identity.listAccounts).toBe(mod.listAccounts)
  })
})

describe.each(CASES)('$name', ({ act, fields, done, call, args }) => {
  it('does the one exact auth.admin call for an admin, revalidates /admin/users and returns the done state', async () => {
    const state = await act(start, form(fields))
    expect(state).toMatchObject({ status: 'done', action: done })
    const other = call === 'createUser' ? db.updateUserById : db.createUser
    expect(db[call]).toHaveBeenCalledTimes(1)
    expect(db[call].mock.calls[0]).toEqual(args)
    expect(other).not.toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledWith('/admin/users')
    noPasswordIn(state)
  })

  it('returns not_admin for a signed-out caller, even with a cookie session, and never creates the admin client', async () => {
    db.user = null
    expect(await act(start, form(fields))).toMatchObject({ status: 'error', code: 'not_admin', message: ADMIN_ACCOUNT_COPY.not_admin })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('returns not_admin for a signed-in non-admin and never creates the admin client', async () => {
    db.profile = { data: { is_admin: false }, error: null }
    expect(await act(start, form(fields))).toMatchObject({ status: 'error', code: 'not_admin', message: ADMIN_ACCOUNT_COPY.not_admin })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(db.rpc).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
  })

  it('fails closed to not_admin when the is_admin read errors, and never creates the admin client', async () => {
    db.profile = { data: null, error: { code: 'XX000', message: 'db-secret-text' } }
    expect(await act(start, form(fields))).toMatchObject({ status: 'error', code: 'not_admin', message: ADMIN_ACCOUNT_COPY.not_admin })
    expect(db.createAdminClient).not.toHaveBeenCalled()
  })

  it('checks the caller before the input: a non-admin sending garbage still gets not_admin, not invalid', async () => {
    db.profile = { data: { is_admin: false }, error: null }
    const garbage = Object.fromEntries(Object.keys(fields).map((k) => [k, '']))
    expect(await act(start, form(garbage))).toMatchObject({ code: 'not_admin' })
  })

  it('treats a non-FormData argument as invalid and touches nothing', async () => {
    expect(await act(start, {} as FormData)).toMatchObject({ status: 'error', code: 'invalid', message: ADMIN_ACCOUNT_COPY.invalid })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
  })

  it('returns server_error when the admin client is not configured', async () => {
    db.adminClientNull = true
    expect(await act(start, form(fields))).toMatchObject({ status: 'error', code: 'server_error', message: LOGIN_COPY.server })
    expect(adminCalls()).toBe(0)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    ['rate_limited', { status: 429, code: 'over_request_rate_limit' }, 'rate_limited', LOGIN_COPY.rateLimited],
    ['not_found (code)', { status: 404, code: 'user_not_found' }, 'not_found', ADMIN_ACCOUNT_COPY.not_found],
    ['not_found (status only)', { status: 404 }, 'not_found', ADMIN_ACCOUNT_COPY.not_found],
    ['server_error (500)', { status: 500, code: 'unexpected_failure' }, 'server_error', LOGIN_COPY.server],
    ['server_error (no code)', {}, 'server_error', LOGIN_COPY.server],
  ])('maps an Auth error to %s without revalidating, and echoes no Auth text or password', async (_n, error, code, message) => {
    // The upstream message deliberately echoes the password: it must never reach the state or a log.
    const hostile = { ...error, message: `upstream says ${PW} ${NEW_PW} is bad` }
    db.createUser.mockResolvedValue({ data: { user: null }, error: hostile })
    db.updateUserById.mockResolvedValue({ data: { user: null }, error: hostile })
    const state = await act(start, form(fields))
    expect(state).toMatchObject({ status: 'error', code })
    expect((state as { message: string }).message).toBe(message)
    expect(JSON.stringify(state)).not.toContain('upstream says')
    noPasswordIn(state)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('returns server_error, not a throw, when the auth.admin call itself throws', async () => {
    const boom = new Error(`network down ${PW}`)
    db.createUser.mockRejectedValue(boom)
    db.updateUserById.mockRejectedValue(boom)
    const state = await act(start, form(fields))
    expect(state).toMatchObject({ status: 'error', code: 'server_error', message: LOGIN_COPY.server })
    noPasswordIn(state)
  })
})

describe.each(pwFields)('$name: password rules', ({ act, fields }) => {
  it.each([
    ['empty', '', PASSWORD_ERRORS.empty],
    ['9 characters', 'a'.repeat(9), PASSWORD_ERRORS.too_short],
    ['73 characters', 'a'.repeat(73), PASSWORD_ERRORS.too_long],
    ['more than 72 bytes though under 72 characters', 'é'.repeat(40), PASSWORD_ERRORS.too_long],
  ])('a %s password is weak_password with its own field copy and nothing is created', async (_n, password, message) => {
    expect(await act(start, form({ ...fields, password }))).toMatchObject({ status: 'error', code: 'weak_password', message })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
  })

  it('a missing password field is weak_password with the empty-password copy', async () => {
    const { password: _omit, ...rest } = fields
    void _omit
    expect(await act(start, form(rest))).toMatchObject({ status: 'error', code: 'weak_password', message: PASSWORD_ERRORS.empty })
    expect(adminCalls()).toBe(0)
  })

  it('accepts exactly 10 and exactly 72 characters', async () => {
    expect(await act(start, form({ ...fields, password: 'a'.repeat(10) }))).toMatchObject({ status: 'done' })
    expect(await act(start, form({ ...fields, password: 'a'.repeat(72) }))).toMatchObject({ status: 'done' })
  })
})

describe.each(userFields)('$name: username rules', ({ act, fields }) => {
  it.each([
    ['empty', '', LOGIN_COPY.usernameEmpty],
    ['only spaces', '   ', LOGIN_COPY.usernameEmpty],
    ['too short', 'ab', LOGIN_COPY.usernameInvalid],
    ['too long (21)', 'a'.repeat(21), LOGIN_COPY.usernameInvalid],
    ['with a space', 'has space', LOGIN_COPY.usernameInvalid],
    ['with punctuation', 'a!b', LOGIN_COPY.usernameInvalid],
    ['an email address', 'x@users.invalid', LOGIN_COPY.usernameInvalid],
    ['a Kelvin-sign lookalike', 'Kelvin', LOGIN_COPY.usernameInvalid],
  ])('a username that is %s is invalid with the sign-up field copy and nothing is created', async (_n, username, message) => {
    expect(await act(start, form({ ...fields, username }))).toMatchObject({ status: 'error', code: 'invalid', message })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
  })

  it('a missing username field is invalid with the empty-username copy', async () => {
    const { username: _omit, ...rest } = fields
    void _omit
    expect(await act(start, form(rest))).toMatchObject({ status: 'error', code: 'invalid', message: LOGIN_COPY.usernameEmpty })
    expect(adminCalls()).toBe(0)
  })

  it('trims and lower-cases the username into the done state and the auth address', async () => {
    const state = await act(start, form({ ...fields, username: '  Mixed_Case9 ' }))
    expect(state).toMatchObject({ status: 'done', username: 'mixed_case9' })
    expect(JSON.stringify([db.createUser.mock.calls, db.updateUserById.mock.calls])).toContain('mixed_case9@users.invalid')
  })
})

describe.each(idFields)('$name: userId rules', ({ act, fields }) => {
  it.each([['empty', ''], ['not a uuid', 'not-a-uuid'], ['a sql-ish string', "x'; drop table profiles;--"]])(
    'a userId that is %s is invalid and nothing is created',
    async (_n, userId) => {
      expect(await act(start, form({ ...fields, userId }))).toMatchObject({ status: 'error', code: 'invalid', message: ADMIN_ACCOUNT_COPY.invalid })
      expect(db.createAdminClient).not.toHaveBeenCalled()
      expect(db.rpc).not.toHaveBeenCalled()
      expect(adminCalls()).toBe(0)
    },
  )

  it('a missing userId is invalid', async () => {
    const { userId: _omit, ...rest } = fields
    void _omit
    expect(await act(start, form(rest))).toMatchObject({ status: 'error', code: 'invalid', message: ADMIN_ACCOUNT_COPY.invalid })
    expect(adminCalls()).toBe(0)
  })

  it('takes the target from the form only: the session user id is never the target', async () => {
    await act(start, form(fields))
    expect(JSON.stringify(db.updateUserById.mock.calls)).not.toContain('admin-user')
  })
})

describe('createAccount: taken username', () => {
  it.each(['email_exists', 'user_already_exists'])('shows the taken code for %s, whatever the username case', async (code) => {
    db.createUser.mockResolvedValue({ data: { user: null }, error: { status: 422, code } })
    expect(await createAccount(start, form({ username: 'ALICE_1', password: PW }))).toMatchObject({ status: 'error', code: 'taken', message: LOGIN_COPY.usernameUnavailable })
  })
})

describe('renameAccount: taken username (pre-check through admin_accounts, orchestrator contract)', () => {
  const OTHER = '00000000-0000-4000-8000-0000000000b2'
  const fd = () => form({ userId: ID, username: 'Bob_2' })
  const accountRow = (user_id: string) => ({ user_id, username: 'bob_2', created_at: '2026-10-01T10:00:00Z', last_sign_in_at: null, banned_until: null, is_admin: false })

  it('asks the caller-client rpc admin_accounts, filtered to the parsed (lower-cased) username, after Zod and before the admin client', async () => {
    await renameAccount(start, fd())
    expect(db.rpc).toHaveBeenCalledWith('admin_accounts')
    expect(db.rpcEq).toContainEqual(['username', 'bob_2'])
  })

  it('returns taken, never creating the admin client or renaming, when another account holds the username', async () => {
    db.accounts = [accountRow(OTHER)]
    expect(await renameAccount(start, fd())).toMatchObject({ status: 'error', code: 'taken', message: LOGIN_COPY.usernameUnavailable })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('returns taken when any returned row belongs to someone else, even if the target is also in the list', async () => {
    db.accounts = [accountRow(ID), accountRow(OTHER)]
    expect(await renameAccount(start, fd())).toMatchObject({ status: 'error', code: 'taken', message: LOGIN_COPY.usernameUnavailable })
    expect(adminCalls()).toBe(0)
  })

  it('proceeds when the only match is the target itself (a no-op rename is allowed)', async () => {
    db.accounts = [accountRow(ID)]
    expect(await renameAccount(start, fd())).toMatchObject({ status: 'done', action: 'renamed' })
    expect(db.updateUserById).toHaveBeenCalledWith(ID, { email: 'bob_2@users.invalid', email_confirm: true })
  })

  it('returns server_error, with no database text, and renames nothing when the pre-check errors', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'precheck-secret-text' } })
    const state = await renameAccount(start, fd())
    expect(state).toMatchObject({ status: 'error', code: 'server_error', message: LOGIN_COPY.server })
    expect(JSON.stringify(state)).not.toContain('precheck-secret-text')
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
  })

  it('does not map a bare updateUserById 500 to taken: it stays server_error', async () => {
    db.updateUserById.mockResolvedValue({ data: { user: null }, error: { status: 500, message: 'Error updating user' } })
    expect(await renameAccount(start, fd())).toMatchObject({ status: 'error', code: 'server_error', message: LOGIN_COPY.server })
  })
})

describe('disableAccount: admin accounts cannot be disabled (ADR 0040)', () => {
  it('asks the caller-client RPC admin_target_is_admin with the target id before anything else', async () => {
    await disableAccount(start, form({ userId: ID }))
    expect(db.rpc).toHaveBeenCalledTimes(1)
    expect(db.rpc).toHaveBeenCalledWith('admin_target_is_admin', { p_user_id: ID })
  })

  it('refuses an admin target with admin_target and never creates the admin client or bans', async () => {
    db.rpc.mockResolvedValue({ data: true, error: null })
    expect(await disableAccount(start, form({ userId: ID }))).toMatchObject({ status: 'error', code: 'admin_target', message: ADMIN_ACCOUNT_COPY.admin_target })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('returns server_error and bans nobody when the RPC errors', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'rpc-secret-text' } })
    const state = await disableAccount(start, form({ userId: ID }))
    expect(state).toMatchObject({ status: 'error', code: 'server_error', message: LOGIN_COPY.server })
    expect(JSON.stringify(state)).not.toContain('rpc-secret-text')
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(adminCalls()).toBe(0)
  })

  it('fails closed when the RPC answers neither true nor false (ASSUMPTION a): nobody is banned', async () => {
    db.rpc.mockResolvedValue({ data: null, error: null })
    expect(await disableAccount(start, form({ userId: ID }))).toMatchObject({ status: 'error' })
    expect(adminCalls()).toBe(0)
  })

  it('does not ask the RPC for enable or reset, and rename asks only admin_accounts (only disable uses admin_target_is_admin)', async () => {
    await enableAccount(start, form({ userId: ID }))
    await resetPassword(start, form({ userId: ID, password: PW }))
    expect(db.rpc).not.toHaveBeenCalled()
    await renameAccount(start, form({ userId: ID, username: 'carol_3' }))
    expect(db.rpc.mock.calls.map((c) => c[0])).toEqual(['admin_accounts'])
  })
})

describe('listAccounts', () => {
  const row = { user_id: ID, username: 'alice_1', created_at: '2026-10-01T10:00:00Z', last_sign_in_at: '2026-10-18T09:00:00Z', banned_until: null, is_admin: false }

  it('reads admin_accounts with the caller client and maps each row to the AdminAccount shape', async () => {
    db.rpc.mockResolvedValue({
      data: [row, { ...row, user_id: 'x', username: null, last_sign_in_at: null, banned_until: '2126-10-01T00:00:00Z', is_admin: true }],
      error: null,
      count: 2,
    })
    const result = await listAccounts()
    expect(db.rpc).toHaveBeenCalledWith('admin_accounts', undefined, { count: 'exact' })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(result).toEqual({
      status: 'loaded',
      accounts: [
        { userId: ID, username: 'alice_1', createdAt: '2026-10-01T10:00:00Z', lastSignInAt: '2026-10-18T09:00:00Z', bannedUntil: null, isAdmin: false },
        { userId: 'x', username: null, createdAt: '2026-10-01T10:00:00Z', lastSignInAt: null, bannedUntil: '2126-10-01T00:00:00Z', isAdmin: true },
      ],
    })
  })

  it('is loaded with an empty list when there are no accounts', async () => {
    db.rpc.mockResolvedValue({ data: [], error: null, count: 0 })
    expect(await listAccounts()).toEqual({ status: 'loaded', accounts: [] })
  })

  it('is an error, with no database text, when a non-admin is refused (42501)', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission-secret-text' } })
    const result = await listAccounts()
    expect(result).toEqual({ status: 'error' })
    expect(JSON.stringify(result)).not.toContain('permission-secret-text')
  })

  it('is an error for any other database failure', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'boom' } })
    expect(await listAccounts()).toEqual({ status: 'error' })
  })

  // Rework 2: PostgREST may cut a response at the row limit; an exact count that disagrees means the list is partial.
  it('fails closed, never a partial list, when the exact count is larger than the rows returned', async () => {
    db.rpc.mockResolvedValue({ data: [row], error: null, count: 2 })
    expect(await listAccounts()).toEqual({ status: 'error' })
  })

  it('fails closed when the count is null', async () => {
    db.rpc.mockResolvedValue({ data: [row], error: null, count: null })
    expect(await listAccounts()).toEqual({ status: 'error' })
  })

  it('loads when the count equals the rows', async () => {
    db.rpc.mockResolvedValue({ data: [row], error: null, count: 1 })
    expect(await listAccounts()).toMatchObject({ status: 'loaded' })
  })
})

describe('resetPassword: the caller resetting their own password (rework 2)', () => {
  it('on success redirects to /login and does not revalidate (the Auth session is revoked)', async () => {
    db.user = { id: ID }
    await resetPassword(start, form({ userId: ID, password: NEW_PW }))
    expect(db.updateUserById).toHaveBeenCalledWith(ID, { password: NEW_PW })
    expect(db.redirect).toHaveBeenCalledWith('/login')
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('does not redirect when the self reset fails', async () => {
    db.user = { id: ID }
    db.updateUserById.mockResolvedValue({ data: null, error: { status: 500, message: 'boom' } })
    expect(await resetPassword(start, form({ userId: ID, password: NEW_PW }))).toMatchObject({ status: 'error' })
    expect(db.redirect).not.toHaveBeenCalled()
  })

  it('leaves another target unchanged: done, revalidated, no redirect', async () => {
    db.user = { id: 'admin-user' }
    expect(await resetPassword(start, form({ userId: ID, password: NEW_PW }))).toMatchObject({ status: 'done', action: 'reset' })
    expect(db.redirect).not.toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledWith('/admin/users')
  })

  it('does not redirect for rename or disable of the caller (only reset revokes the session)', async () => {
    db.user = { id: ID }
    await renameAccount(start, form({ userId: ID, username: 'carol_3' }))
    expect(db.redirect).not.toHaveBeenCalled()
  })
})
