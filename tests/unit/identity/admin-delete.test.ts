import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// PRD 8 / ADR 0040 + 0042, subtask 4.4. Red first: src/domains/identity/server/admin-delete.ts does not exist and the identity index
// does not export deleteAuthUser, accountUsername or isAdminTarget.
// Contract: deleteAuthUser(userId): getUser -> isAdmin -> caller rpc('admin_target_is_admin') (true -> admin_target; error or anything
// but an explicit false -> server_error) -> createAdminClient() (null -> server_error) -> auth.admin.deleteUser(userId) once;
// 404 or code user_not_found -> not_found; any other error or a throw -> server_error. The file is server-only and NOT 'use server'.
// accountUsername(userId): caller rpc('admin_accounts').eq('user_id', userId) -> loaded (username may be null) | not_found | error.
// ASSUMPTION (unpinned, labelled): isAdminTarget(userId) -> { status: 'loaded'; isAdmin: boolean } | { status: 'error' }, from the same RPC.
// The admin client mock exposes ONLY deleteUser: any other auth.admin call is a TypeError (ADR 0042 "deleteUser only").

const ID = '00000000-0000-4000-8000-0000000000c1'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  profile: { data: { is_admin: true } as unknown, error: null as unknown },
  rpc: vi.fn(),
  rpcEq: [] as unknown[][],
  createAdminClient: vi.fn(),
  deleteUser: vi.fn(),
}))

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: db.createAdminClient }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'single', 'maybeSingle', 'limit']) builder[m] = () => builder
    builder.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(db.profile).then(ok, ko)
    return {
      auth: { getUser: async () => ({ data: { user: db.user }, error: db.user ? null : { message: 'no session' } }) },
      from: () => builder,
      rpc: (...a: unknown[]) => {
        const p = Promise.resolve(db.rpc(...a))
        return Object.assign(p, { eq: (...e: unknown[]) => (db.rpcEq.push(e), p) })
      },
    }
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { deleteAuthUser, accountUsername, isAdminTarget } = await import('@/domains/identity')

beforeEach(() => {
  db.user = { id: 'admin-user' }
  db.profile = { data: { is_admin: true }, error: null }
  db.rpcEq = []
  db.rpc.mockReset().mockResolvedValue({ data: false, error: null })
  db.deleteUser.mockReset().mockResolvedValue({ data: { user: null }, error: null })
  db.createAdminClient.mockReset().mockImplementation(() => ({ auth: { admin: { deleteUser: db.deleteUser } } }))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('admin-delete.ts is not an endpoint (ADR 0042)', () => {
  const src = () => readFileSync(new URL('../../../src/domains/identity/server/admin-delete.ts', import.meta.url), 'utf8')
  it("imports 'server-only' and has no 'use server' directive", () => {
    expect(src()).toMatch(/import ['"]server-only['"]/)
    expect(src()).not.toMatch(/^\s*['"]use server['"]/m)
  })
  it('calls auth.admin.deleteUser and no other auth.admin method', () => {
    const calls = [...src().matchAll(/auth\.admin\.(\w+)/g)].map((m) => m[1])
    expect(calls).toEqual(['deleteUser'])
  })
})

describe('deleteAuthUser: the gate runs before the service-role client exists', () => {
  it('refuses with not_admin when signed out: no RPC, no admin client, no delete', async () => {
    db.user = null
    expect(await deleteAuthUser(ID)).toEqual({ status: 'error', code: 'not_admin' })
    expect(db.rpc).not.toHaveBeenCalled()
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(db.deleteUser).not.toHaveBeenCalled()
  })

  it('refuses with not_admin when the caller is not an admin (positive twin below): no admin client, no delete', async () => {
    db.profile = { data: { is_admin: false }, error: null }
    expect(await deleteAuthUser(ID)).toEqual({ status: 'error', code: 'not_admin' })
    expect(db.rpc).not.toHaveBeenCalled()
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(db.deleteUser).not.toHaveBeenCalled()
  })

  it('refuses an admin target with admin_target before the admin client is created', async () => {
    db.rpc.mockResolvedValue({ data: true, error: null })
    expect(await deleteAuthUser(ID)).toEqual({ status: 'error', code: 'admin_target' })
    expect(db.rpc).toHaveBeenCalledWith('admin_target_is_admin', { p_user_id: ID })
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(db.deleteUser).not.toHaveBeenCalled()
  })

  it.each([
    ['an RPC error', { data: null, error: { code: 'XX000', message: 'secret-db-text' } }],
    ['a null answer', { data: null, error: null }],
    ['a non-boolean answer', { data: 'false', error: null }],
  ])('fails closed with server_error on %s, with no admin client and no delete', async (_n, result) => {
    db.rpc.mockResolvedValue(result)
    const r = await deleteAuthUser(ID)
    expect(r).toEqual({ status: 'error', code: 'server_error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
    expect(db.createAdminClient).not.toHaveBeenCalled()
    expect(db.deleteUser).not.toHaveBeenCalled()
  })

  it('answers server_error when the secret key is not configured (createAdminClient null) and deletes nothing', async () => {
    db.createAdminClient.mockReturnValue(null)
    expect(await deleteAuthUser(ID)).toEqual({ status: 'error', code: 'server_error' })
    expect(db.deleteUser).not.toHaveBeenCalled()
  })
})

describe('deleteAuthUser: the delete', () => {
  it('deletes exactly the target once and answers done', async () => {
    expect(await deleteAuthUser(ID)).toEqual({ status: 'done' })
    expect(db.deleteUser).toHaveBeenCalledTimes(1)
    expect(db.deleteUser).toHaveBeenCalledWith(ID)
  })

  it.each([
    ['status 404', { status: 404, message: 'User not found' }],
    ['code user_not_found', { code: 'user_not_found', status: 400, message: 'User not found' }],
  ])('answers not_found on %s', async (_n, error) => {
    db.deleteUser.mockResolvedValue({ data: null, error })
    expect(await deleteAuthUser(ID)).toEqual({ status: 'error', code: 'not_found' })
  })

  it.each([
    ['a 500', () => db.deleteUser.mockResolvedValue({ data: null, error: { status: 500, code: 'unexpected_failure', message: 'secret-auth-text' } })],
    ['a 429', () => db.deleteUser.mockResolvedValue({ data: null, error: { status: 429, code: 'over_request_rate_limit', message: 'secret-auth-text' } })],
    ['a throw', () => db.deleteUser.mockRejectedValue(new Error('secret-auth-text'))],
  ])('answers server_error on %s, without Auth text in the result or the logs', async (_n, arrange) => {
    arrange()
    const r = await deleteAuthUser(ID)
    expect(r).toEqual({ status: 'error', code: 'server_error' })
    expect(JSON.stringify(r)).not.toContain('secret-auth-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-auth-text')
  })
})

describe('accountUsername: reads one account through the admin_accounts RPC with the caller client', () => {
  const row = (username: string | null) => ({ user_id: ID, username, created_at: 'x', last_sign_in_at: null, banned_until: null, is_admin: false })

  it('returns the username and filters the RPC to that user id', async () => {
    db.rpc.mockResolvedValue({ data: [row('maria')], error: null })
    expect(await accountUsername(ID)).toEqual({ status: 'loaded', username: 'maria' })
    expect(db.rpc.mock.calls[0]?.[0]).toBe('admin_accounts')
    expect(db.rpcEq).toContainEqual(['user_id', ID])
  })

  it('returns a null username as loaded with null (the action decides)', async () => {
    db.rpc.mockResolvedValue({ data: [row(null)], error: null })
    expect(await accountUsername(ID)).toEqual({ status: 'loaded', username: null })
  })

  it('answers not_found when no row matches', async () => {
    db.rpc.mockResolvedValue({ data: [], error: null })
    expect(await accountUsername(ID)).toEqual({ status: 'not_found' })
  })

  it('answers error on an RPC error (including 42501), with no database text', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'secret-db-text' } })
    const r = await accountUsername(ID)
    expect(r).toEqual({ status: 'error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
  })
})

describe('isAdminTarget (assumed shape, see the header)', () => {
  it('is loaded true for an admin target and loaded false otherwise, via admin_target_is_admin', async () => {
    db.rpc.mockResolvedValue({ data: true, error: null })
    expect(await isAdminTarget(ID)).toEqual({ status: 'loaded', isAdmin: true })
    db.rpc.mockResolvedValue({ data: false, error: null })
    expect(await isAdminTarget(ID)).toEqual({ status: 'loaded', isAdmin: false })
    expect(db.rpc).toHaveBeenCalledWith('admin_target_is_admin', { p_user_id: ID })
  })

  it.each([
    ['an RPC error', { data: null, error: { code: 'XX000', message: 'x' } }],
    ['a null answer', { data: null, error: null }],
  ])('answers error on %s (fail closed, never loaded false)', async (_n, result) => {
    db.rpc.mockResolvedValue(result)
    expect(await isAdminTarget(ID)).toEqual({ status: 'error' })
  })
})
