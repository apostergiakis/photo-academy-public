import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LOGIN_COPY } from '@/domains/identity/domain/login-state'

// Moved from the retired auth.spec.ts (4.9): sign-up is a public endpoint (secure-coding A1). Checks run in a fixed
// order, field rules then invite code then account creation, so only an invite holder learns a username is taken.
const INVITE = 'invite-code-for-unit-tests'
const db = vi.hoisted(() => ({
  createUser: vi.fn(),
  signInWithPassword: vi.fn(),
}))

vi.mock('@/lib/env', () => ({ serverEnv: () => ({ INVITE_CODE: 'invite-code-for-unit-tests' }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ auth: { admin: { createUser: db.createUser } } }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signInWithPassword: db.signInWithPassword } }) }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { signUp } = await import('@/domains/identity')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const valid = { username: 'Alice_1', password: 'correct horse 1', inviteCode: INVITE }
const run = (fields: Record<string, string>) =>
  signUp({ username: '', fields: {}, notice: null }, form(fields)).catch((e: unknown) => {
    if (e instanceof Error && 'redirectTo' in e) return { redirect: e.redirectTo }
    throw e
  })

beforeEach(() => {
  db.createUser.mockReset().mockResolvedValue({ error: null })
  db.signInWithPassword.mockReset().mockResolvedValue({ error: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('signUp', () => {
  it('creates the account for an invite holder, signs in and redirects to /learn', async () => {
    expect(await run(valid)).toEqual({ redirect: '/learn' })
    expect(db.createUser).toHaveBeenCalledTimes(1)
    expect(db.signInWithPassword).toHaveBeenCalledTimes(1)
  })

  it('accepts a password of exactly 72 characters', async () => {
    expect(await run({ ...valid, password: 'a'.repeat(72) })).toEqual({ redirect: '/learn' })
  })

  it('a wrong invite code shows the error under Invite code, keeps the username, echoes no secret and creates nothing', async () => {
    const state = await run({ ...valid, inviteCode: 'wrong-code' })
    expect(state).toEqual({ username: 'Alice_1', fields: { inviteCode: LOGIN_COPY.inviteCodeWrong }, notice: null })
    expect(JSON.stringify(state)).not.toContain(valid.password)
    expect(db.createUser).not.toHaveBeenCalled()
  })

  it('an empty invite code asks for it and creates nothing', async () => {
    expect(await run({ ...valid, inviteCode: '' })).toMatchObject({ fields: { inviteCode: LOGIN_COPY.inviteCodeEmpty } })
    expect(db.createUser).not.toHaveBeenCalled()
  })

  it('reports every field error at once, and none about the invite code, before the code is compared', async () => {
    const state = await run({ username: 'a!', password: 'short', inviteCode: 'wrong-code' })
    expect(state).toMatchObject({ fields: { username: LOGIN_COPY.usernameInvalid, password: LOGIN_COPY.passwordTooShort } })
    expect((state as { fields: object }).fields).not.toHaveProperty('inviteCode')
    expect(db.createUser).not.toHaveBeenCalled()
  })

  it.each([
    ['', LOGIN_COPY.usernameEmpty],
    ['ab', LOGIN_COPY.usernameInvalid],
    ['has space', LOGIN_COPY.usernameInvalid],
  ])('the invalid username %j gets the field error and creates nothing', async (username, message) => {
    expect(await run({ ...valid, username })).toMatchObject({ fields: { username: message } })
    expect(db.createUser).not.toHaveBeenCalled()
  })

  it.each([
    ['a'.repeat(9), LOGIN_COPY.passwordTooShort],
    ['a'.repeat(73), LOGIN_COPY.passwordTooLong],
    ['', LOGIN_COPY.passwordEmpty],
  ])('a password of %i characters maps to its field error', async (password, message) => {
    expect(await run({ ...valid, password })).toMatchObject({ fields: { password: message } })
    expect(db.createUser).not.toHaveBeenCalled()
  })

  it('without the invite code the result is the same for a taken and a free username, and the admin client is never reached', async () => {
    db.createUser.mockResolvedValue({ error: { status: 422, code: 'email_exists' } })
    const taken = await run({ ...valid, inviteCode: 'wrong-code' })
    const free = await run({ ...valid, username: 'someone_else', inviteCode: 'wrong-code' })
    expect({ ...taken, username: '' }).toEqual({ ...free, username: '' })
    expect(db.createUser).not.toHaveBeenCalled()
  })

  it('for an invite holder a taken username shows "unavailable" under Username, whatever its case', async () => {
    db.createUser.mockResolvedValue({ error: { status: 422, code: 'email_exists' } })
    expect(await run({ ...valid, username: 'ALICE_1' })).toMatchObject({ fields: { username: LOGIN_COPY.usernameUnavailable } })
    const [{ email }] = db.createUser.mock.calls[0] as [{ email: string }]
    expect(email).toBe(email.toLowerCase())
    expect(email).toContain('alice_1')
    expect(db.signInWithPassword).not.toHaveBeenCalled()
  })

  it('fails closed with the server notice when the account exists but sign-in after create fails', async () => {
    db.signInWithPassword.mockResolvedValue({ error: { status: 500, code: 'x' } })
    expect(await run(valid)).toMatchObject({ notice: LOGIN_COPY.server })
  })

  it('treats a non-FormData argument as a server error and does nothing', async () => {
    const state = await signUp({ username: '', fields: {}, notice: null }, {} as FormData)
    expect(state.notice).toBe(LOGIN_COPY.server)
    expect(db.createUser).not.toHaveBeenCalled()
  })
})
