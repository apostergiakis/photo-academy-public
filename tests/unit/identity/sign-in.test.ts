import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LOGIN_COPY } from '@/domains/identity/domain/login-state'

// Moved from the retired auth.spec.ts (4.9): sign-in is a public endpoint; every credential failure reads the same.
const db = vi.hoisted(() => ({ signInWithPassword: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signInWithPassword: db.signInWithPassword } }) }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { signIn } = await import('@/domains/identity')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const run = (fields: Record<string, string>) =>
  signIn({ username: '', fields: {}, notice: null }, form(fields)).catch((e: unknown) => {
    if (e instanceof Error && 'redirectTo' in e) return { redirect: e.redirectTo }
    throw e
  })
const valid = { username: 'alice_1', password: 'correct horse 1' }

beforeEach(() => {
  db.signInWithPassword.mockReset().mockResolvedValue({ error: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('signIn', () => {
  it('correct credentials redirect to /learn', async () => {
    expect(await run(valid)).toEqual({ redirect: '/learn' })
    expect(db.signInWithPassword).toHaveBeenCalledTimes(1)
  })

  it('usernames are case-insensitive: the upper-case spelling signs in with the lower-case address', async () => {
    await run({ ...valid, username: 'ALICE_1' })
    const lower = db.signInWithPassword.mock.calls[0]?.[0] as { email: string }
    db.signInWithPassword.mockClear()
    await run(valid)
    expect(lower.email).toBe((db.signInWithPassword.mock.calls[0]?.[0] as { email: string }).email)
  })

  it('a next field off the join-path allowlist is ignored: success goes to /learn', async () => {
    expect(await run({ ...valid, next: 'https://evil.example/x' })).toEqual({ redirect: '/learn' })
  })

  it('a wrong password and an unknown username show the identical message', async () => {
    db.signInWithPassword.mockResolvedValueOnce({ error: { status: 400, code: 'invalid_credentials' } })
    const wrong = await run(valid)
    db.signInWithPassword.mockResolvedValueOnce({ error: { status: 400, code: 'user_not_found' } })
    const unknown = await run({ ...valid, username: 'nobody_1' })
    expect(wrong).toMatchObject({ notice: LOGIN_COPY.signInFailed, fields: {} })
    expect({ ...wrong, username: '' }).toEqual({ ...unknown, username: '' })
  })

  it('after a failed sign-in the username is kept, no field is marked invalid and no password is echoed', async () => {
    db.signInWithPassword.mockResolvedValue({ error: { status: 400 } })
    const state = await run({ ...valid, username: 'Alice_1' })
    expect(state).toEqual({ username: 'Alice_1', fields: {}, notice: LOGIN_COPY.signInFailed })
    expect(JSON.stringify(state)).not.toContain(valid.password)
  })

  it.each(['a!', 'ab', 'has space', 'x'.repeat(21)])('the badly formatted username %j gets the generic message and never reaches Supabase', async (username) => {
    expect(await run({ ...valid, username })).toMatchObject({ notice: LOGIN_COPY.signInFailed, fields: {} })
    expect(db.signInWithPassword).not.toHaveBeenCalled()
  })

  it('a password longer than any account can have fails generically without reaching Supabase', async () => {
    expect(await run({ ...valid, password: 'a'.repeat(73) })).toMatchObject({ notice: LOGIN_COPY.signInFailed })
    expect(db.signInWithPassword).not.toHaveBeenCalled()
  })

  it('empty fields ask for them, both at once, and send nothing', async () => {
    expect(await run({ username: '', password: '' })).toMatchObject({
      fields: { username: LOGIN_COPY.usernameEmpty, password: LOGIN_COPY.passwordEmpty },
    })
    expect(db.signInWithPassword).not.toHaveBeenCalled()
  })

  it('a rate-limited response gets its own notice and a server error the server notice', async () => {
    db.signInWithPassword.mockResolvedValueOnce({ error: { status: 429 } })
    expect(await run(valid)).toMatchObject({ notice: LOGIN_COPY.rateLimited })
    db.signInWithPassword.mockResolvedValueOnce({ error: { status: 500 } })
    expect(await run(valid)).toMatchObject({ notice: LOGIN_COPY.server })
  })
})
