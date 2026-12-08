import { beforeAll, describe, expect, it } from 'vitest'
import { boardIdArgs } from '@/domains/challenges/domain/board-rpc'
import { boardCode, createBoard, joinBoard } from './boards-fixtures'
import { admin, anon, makeUser, type TestUser } from './helpers'

// PRD 8 / ADR 0040, subtask 4.2. CHARACTERISATION tests of Supabase Auth itself, not of app code: they prove the GoTrue
// behaviour the admin account actions rely on (the exact auth.admin calls the pinned contract makes), so they are
// expected GREEN before the actions exist. The service-role admin() runs only the auth.admin call under test and
// arranges data; every assertion about access goes through anon-key sign-ins and clients.
//
// DL-0056 open question, answered below ("getUser(existingAccessToken) after a ban"): see the OBSERVED comment.

const SLOW = 30_000
const DISABLE = '876000h' // DISABLE_BAN_DURATION in the pinned contract

type Account = { id: string; username: string; email: string; password: string; client: TestUser['client'] }
const rand = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const emailOf = (username: string) => `${username}@users.invalid`

/** Arrange: an account the way createAccount makes it, signed in with the anon key (so it holds a real session). */
async function account(): Promise<Account> {
  const username = `ab_${rand()}`
  const email = emailOf(username)
  const password = `pw-${crypto.randomUUID()}`
  const created = await admin().auth.admin.createUser({ email, password, email_confirm: true })
  expect(created.error).toBeNull()
  const client = anon()
  expect((await client.auth.signInWithPassword({ email, password })).error).toBeNull()
  return { id: created.data.user!.id, username, email, password, client }
}
const signIn = (email: string, password: string) => anon().auth.signInWithPassword({ email, password })
const memberOf = (a: Account): TestUser => ({ id: a.id, username: a.username, client: a.client })
const namesOf = async (viewer: Account, boardId: string) => {
  const { data, error } = await viewer.client.rpc('board_member_names', boardIdArgs(boardId))
  expect(error).toBeNull()
  return data as { user_id: string; username: string | null }[]
}

describe('createUser (createAccount)', () => {
  it('creates an account that can sign in with email_confirm true and no email sent', async () => {
    const a = await account()
    expect((await signIn(a.email, a.password)).error).toBeNull()
  }, SLOW)

  it('refuses a second account on the same username with code email_exists, whatever the case of the address', async () => {
    const a = await account()
    const { error } = await admin().auth.admin.createUser({ email: a.email.toUpperCase(), password: `pw-${crypto.randomUUID()}`, email_confirm: true })
    expect(error?.code).toBe('email_exists')
    expect(error?.status).toBe(422)
  }, SLOW)
})

describe('updateUserById({ password }) (resetPassword)', () => {
  it('makes the old password fail and the new one work, for the same user id', async () => {
    const a = await account()
    const next = `pw-${crypto.randomUUID()}`
    expect((await admin().auth.admin.updateUserById(a.id, { password: next })).error).toBeNull()
    expect((await signIn(a.email, a.password)).error).not.toBeNull() // negative twin: the old password is dead
    const fresh = await signIn(a.email, next)
    expect(fresh.error).toBeNull()
    expect(fresh.data.user?.id).toBe(a.id)
  }, SLOW)
})

describe('updateUserById({ email, email_confirm }) (renameAccount)', () => {
  let owner: Account
  let target: Account
  let boardId: string
  const renamed = `rn_${rand()}`

  beforeAll(async () => {
    owner = await account()
    target = await account()
    boardId = await createBoard(memberOf(owner))
    await joinBoard(memberOf(target), await boardCode(memberOf(owner), boardId))
  }, SLOW)

  it('before the rename, a co-member sees the old username through board_member_names', async () => {
    const rows = await namesOf(owner, boardId)
    expect(rows.find((r) => r.user_id === target.id)?.username).toBe(target.username)
  }, SLOW)

  it('signs in with the new username only, as the same user, and board_member_names returns the new username to a co-member', async () => {
    const { error } = await admin().auth.admin.updateUserById(target.id, { email: emailOf(renamed), email_confirm: true })
    expect(error).toBeNull()

    const viaNew = await signIn(emailOf(renamed), target.password)
    expect(viaNew.error).toBeNull()
    expect(viaNew.data.user?.id).toBe(target.id) // same account: Shots, Boards and profile stay attached
    expect((await signIn(target.email, target.password)).error).not.toBeNull() // negative twin: the old username is gone

    const rows = await namesOf(owner, boardId)
    expect(rows.find((r) => r.user_id === target.id)?.username).toBe(renamed)
    expect(rows.some((r) => r.username === target.username)).toBe(false)
  }, SLOW)

  it('keeps the profile row and the Board membership of the renamed account, read by the account itself under RLS', async () => {
    const fresh = await signIn(emailOf(renamed), target.password)
    expect(fresh.error).toBeNull()
    const { data } = await target.client.rpc('board_member_names', boardIdArgs(boardId))
    expect((data as unknown[]).length).toBe(2) // still a member
  }, SLOW)

  // OBSERVED (local GoTrue, 2026-10-19): unlike createUser, a rename onto an existing address does NOT report email_exists.
  // GoTrue answers HTTP 500 "Error updating user" with no error code, so a code-based "taken" mapping cannot see it.
  it('refuses a rename onto an existing username with an uncoded 500 (not email_exists) and changes nothing', async () => {
    const a = await account()
    const b = await account()
    const { error } = await admin().auth.admin.updateUserById(b.id, { email: a.email, email_confirm: true })
    expect(error).not.toBeNull()
    expect(error?.status).toBe(500)
    expect((error as { code?: string }).code).toBeUndefined()
    expect((await signIn(b.email, b.password)).error).toBeNull() // b still signs in under its own username
    expect((await signIn(a.email, a.password)).error).toBeNull() // a is untouched
  }, SLOW)
})

describe('updateUserById({ ban_duration }) (disableAccount, enableAccount)', () => {
  it('blocks a new password sign-in and a token refresh at once, then ban_duration none restores sign-in', async () => {
    const a = await account()
    expect((await admin().auth.admin.updateUserById(a.id, { ban_duration: DISABLE })).error).toBeNull()

    const blocked = await signIn(a.email, a.password)
    expect(blocked.error).not.toBeNull()
    expect(blocked.data.session).toBeNull()
    expect((await a.client.auth.refreshSession()).error).not.toBeNull() // refresh is blocked too (DL-0056)

    expect((await admin().auth.admin.updateUserById(a.id, { ban_duration: 'none' })).error).toBeNull()
    const back = await signIn(a.email, a.password)
    expect(back.error).toBeNull()
    expect(back.data.user?.id).toBe(a.id)
  }, SLOW)

  it('a ban from DISABLE_BAN_DURATION is reported by admin_accounts as a banned_until far in the future', async () => {
    const admn = await makeUser()
    expect((await admin().from('profiles').update({ is_admin: true }).eq('id', admn.id)).error).toBeNull() // arrange only
    const a = await account()
    expect((await admin().auth.admin.updateUserById(a.id, { ban_duration: DISABLE })).error).toBeNull()
    const { data, error } = await admn.client.rpc('admin_accounts')
    expect(error).toBeNull()
    const row = (data as { user_id: string; banned_until: string | null }[]).find((r) => r.user_id === a.id)
    expect(new Date(row?.banned_until ?? 0).getTime()).toBeGreaterThan(Date.now() + 50 * 365 * 86_400_000)
    expect((await admin().auth.admin.updateUserById(a.id, { ban_duration: 'none' })).error).toBeNull()
    const { data: after } = await admn.client.rpc('admin_accounts')
    expect((after as { user_id: string; banned_until: string | null }[]).find((r) => r.user_id === a.id)?.banned_until).toBeNull()
  }, SLOW)

  // DL-0056: what does a ban do to an access token that was issued BEFORE the ban?
  it('RECORDS what happens to an existing access token after a ban', async () => {
    const a = await account()
    const { data: sess } = await a.client.auth.getSession()
    const token = sess.session?.access_token
    expect(token).toBeTruthy()
    expect((await anon().auth.getUser(token)).error).toBeNull() // positive twin: the token is valid before the ban

    expect((await admin().auth.admin.updateUserById(a.id, { ban_duration: DISABLE })).error).toBeNull()

    const afterBan = await anon().auth.getUser(token)
    const rls = await a.client.from('profiles').select('id').eq('id', a.id)
    const observed = {
      getUserRejectsBannedToken: afterBan.error !== null,
      getUserStatus: afterBan.error?.status ?? null,
      getUserCode: (afterBan.error as { code?: string } | null)?.code ?? null,
      rlsStillReadsOwnRow: rls.error === null && (rls.data?.length ?? 0) === 1,
    }
    // OBSERVED (local GoTrue, 2026-10-19): getUser(token) REJECTS a banned user's still-valid access token (HTTP 403,
    // code user_banned), so every getUser()-gated server action and page stops at once. RLS does NOT: the same token still
    // reads its own row through PostgREST (no ban check in policies), so the residual hour of DL-0056 applies to direct
    // data-API calls, not to the app's getUser() checks.
    expect(observed).toEqual({ getUserRejectsBannedToken: true, getUserStatus: 403, getUserCode: 'user_banned', rlsStillReadsOwnRow: true })
  }, SLOW)
})
