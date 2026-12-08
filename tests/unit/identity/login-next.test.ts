import { NextRequest, NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { safeNext } from '@/domains/identity/domain/login-next'

// Red first (B4, D6): identity/domain/login-next.ts exports safeNext(value: unknown): string | null, a whole-string
// allowlist (^/boards/join/[0-9a-f]{20}$). sign-in, sign-up and src/proxy.ts all go through it; nothing else is ever
// a redirect target (secure-coding A4, open redirect). The negative redirect cases below pass on today's code by
// design: they guard the behaviour that must survive the change.
const CODE = '0123456789abcdef0123'
const JOIN = `/boards/join/${CODE}`

const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  signInWithPassword: vi.fn(),
  createUser: vi.fn(),
}))

vi.mock('@/lib/env', () => ({ serverEnv: () => ({ INVITE_CODE: 'invite-code-for-unit-tests' }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ auth: { admin: { createUser: db.createUser } } }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signInWithPassword: db.signInWithPassword } }) }))
vi.mock('@/lib/supabase/proxy', async () => {
  const { NextResponse: Next } = await import('next/server')
  return { updateSession: async () => ({ response: Next.next(), user: db.user }) }
})
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { signIn, signUp } = await import('@/domains/identity')
const { proxy } = await import('@/proxy')

beforeEach(() => {
  db.user = null
  db.signInWithPassword.mockReset().mockResolvedValue({ error: null })
  db.createUser.mockReset().mockResolvedValue({ error: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('safeNext', () => {
  it.each([JOIN, '/boards/join/00000000000000000000', '/boards/join/ffffffffffffffffffff'])('accepts the join path %s unchanged', (v) => {
    expect(safeNext(v)).toBe(v)
  })

  it.each([
    ['an absolute URL', 'https://evil.example'],
    ['an absolute URL ending in a join path', `https://evil.example${JOIN}`],
    ['a protocol-relative URL', '//evil'],
    ['a protocol-relative join path', `/${JOIN}`],
    ['a backslash host', '/\\evil'],
    ['a backslash after the slash', '/\\/evil'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['a path traversal', '/boards/join/../me'],
    ['a path traversal after a valid code', `${JOIN}/../../me`],
    ['a 19-character code', `/boards/join/${CODE.slice(1)}`],
    ['a 21-character code', `${JOIN}0`],
    ['an upper-case code', `/boards/join/${CODE.toUpperCase()}`],
    ['one upper-case hex digit', `/boards/join/A${CODE.slice(1)}`],
    ['a non-hex letter', `/boards/join/g${CODE.slice(1)}`],
    ['a trailing slash', `${JOIN}/`],
    ['an extra segment', `${JOIN}/extra`],
    ['a query string', `${JOIN}?x=1`],
    ['an empty query string', `${JOIN}?`],
    ['a hash', `${JOIN}#top`],
    ['a path parameter', `${JOIN};x`],
    ['a percent-encoded dot segment', '/boards/join/%2e%2e/me'],
    ['an encoded slash', `/boards/join/..%2fme`],
    ['an encoded leading slash', `%2fboards%2fjoin%2f${CODE}`],
    ['an encoded code character', `/boards/join/%30${CODE.slice(1)}`],
    ['a leading space', ` ${JOIN}`],
    ['a trailing space', `${JOIN} `],
    ['a trailing newline', `${JOIN}\n`],
    ['a trailing carriage return', `${JOIN}\r`],
    ['an embedded newline', `/boards/join/\n${CODE}`],
    ['a NUL byte', `${JOIN}\u0000`],
    ['a tab', `${JOIN}\t`],
    ['a full-width digit', `/boards/join/${'０'}${CODE.slice(1)}`],
    ['a different case in the path', `/Boards/join/${CODE}`],
    ['no leading slash', `boards/join/${CODE}`],
    ['a doubled slash', `/boards//join/${CODE}`],
    ['a protected page', '/learn'],
    ['the boards list', '/boards'],
    ['the join prefix with no code', '/boards/join/'],
    ['the empty string', ''],
    ['the login page (a redirect loop)', '/login'],
  ])('rejects %s', (_name, v) => {
    expect(safeNext(v)).toBeNull()
  })

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 5],
    ['a boolean', true],
    ['an object', { toString: () => JOIN }],
    ['an array holding a valid path', [JOIN]],
    ['an array of two valid paths', [JOIN, JOIN]],
    ['a File', new File(['x'], JOIN)],
    ['a String object', new String(JOIN)],
  ])('rejects %s without throwing', (_name, v) => {
    expect(safeNext(v)).toBeNull()
  })
})

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const outcome = (p: Promise<unknown>) =>
  p.catch((e: unknown) => {
    if (e instanceof Error && 'redirectTo' in e) return { redirect: e.redirectTo }
    throw e
  })
const empty = { username: '', fields: {}, notice: null }
const credentials = { username: 'alice_1', password: 'correct horse 1' }
const signUpFields = { username: 'Alice_1', password: 'correct horse 1', inviteCode: 'invite-code-for-unit-tests' }

const BAD_NEXT = ['https://evil.example/x', '//evil', '/\\evil', '/boards/join/../me', `/boards/join/${CODE.slice(1)}`, `${JOIN}/`, `${JOIN}?x=1`, '/learn', '', 'x']

describe('signIn with a next field', () => {
  it('redirects to a valid join path', async () => {
    expect(await outcome(signIn(empty, form({ ...credentials, next: JOIN })))).toEqual({ redirect: JOIN })
  })

  it.each(BAD_NEXT)('redirects to /learn for the invalid next %j', async (next) => {
    expect(await outcome(signIn(empty, form({ ...credentials, next })))).toEqual({ redirect: '/learn' })
  })

  it('redirects to /learn when next is absent', async () => {
    expect(await outcome(signIn(empty, form(credentials)))).toEqual({ redirect: '/learn' })
  })

  it('redirects to /learn when next is a File, not text', async () => {
    const fd = form(credentials)
    fd.set('next', new File(['x'], JOIN))
    expect(await outcome(signIn(empty, fd))).toEqual({ redirect: '/learn' })
  })

  it('does not redirect when the credentials fail, whatever next says', async () => {
    db.signInWithPassword.mockResolvedValue({ error: { status: 400, code: 'invalid_credentials' } })
    expect(await outcome(signIn(empty, form({ ...credentials, next: JOIN })))).toMatchObject({ notice: expect.any(String) })
  })
})

describe('signUp with a next field', () => {
  it('redirects to a valid join path after the account is created', async () => {
    expect(await outcome(signUp(empty, form({ ...signUpFields, next: JOIN })))).toEqual({ redirect: JOIN })
    expect(db.createUser).toHaveBeenCalledTimes(1)
  })

  it.each(BAD_NEXT)('redirects to /learn for the invalid next %j', async (next) => {
    expect(await outcome(signUp(empty, form({ ...signUpFields, next })))).toEqual({ redirect: '/learn' })
  })

  it('redirects to /learn when next is absent', async () => {
    expect(await outcome(signUp(empty, form(signUpFields)))).toEqual({ redirect: '/learn' })
  })

  it('does not redirect, and creates nothing, when the invite code is wrong', async () => {
    const state = await outcome(signUp(empty, form({ ...signUpFields, inviteCode: 'wrong', next: JOIN })))
    expect(state).toMatchObject({ fields: { inviteCode: expect.any(String) } })
    expect(db.createUser).not.toHaveBeenCalled()
  })

  it('does not redirect when the sign-in after create fails', async () => {
    db.signInWithPassword.mockResolvedValue({ error: { status: 500 } })
    expect(await outcome(signUp(empty, form({ ...signUpFields, next: JOIN })))).toMatchObject({ notice: expect.any(String) })
  })
})

describe('proxy: the next parameter on the /login redirect', () => {
  const visit = async (path: string) => {
    const res = await proxy(new NextRequest(`http://localhost:3000${path}`))
    const location = res.headers.get('location')
    return { status: res.status, url: location ? new URL(location) : null }
  }

  it('sends a signed-out visitor on a join path to /login with that path as next', async () => {
    const { status, url } = await visit(JOIN)
    expect(status).toBe(307)
    expect(url?.pathname).toBe('/login')
    expect(url?.search).toBe(`?next=%2Fboards%2Fjoin%2F${CODE}`)
  })

  it('drops any other query on the join path: only next survives', async () => {
    const { url } = await visit(`${JOIN}?utm=1&next=https://evil.example`)
    expect(url?.search).toBe(`?next=%2Fboards%2Fjoin%2F${CODE}`)
  })

  it.each([
    '/boards', '/boards/new', '/learn', '/me', '/',
    `/boards/join/${CODE.slice(1)}`, `/boards/join/${CODE}0`, `/boards/join/${CODE.toUpperCase()}`, `${JOIN}/extra`, `${JOIN}/`,
    '/boards/join/..', '/boards/join/%2e%2e', '/boards/join/',
  ])('sends a signed-out visitor on %s to /login with no query', async (path) => {
    const { status, url } = await visit(path)
    expect(status).toBe(307)
    expect(url?.pathname.replace(/\/$/, '')).toBe('/login') // Next keeps a request's trailing slash on the clone
    expect(url?.search).toBe('')
  })

  it('clears a next the visitor supplied on a protected path', async () => {
    const { url } = await visit('/learn?next=https://evil.example')
    expect(url?.search).toBe('')
  })

  it('lets a signed-in user through on a join path (no redirect)', async () => {
    db.user = { id: 'u1' }
    const { status, url } = await visit(JOIN)
    expect(url).toBeNull()
    expect(status).toBe(200)
  })

  it('lets a signed-out visitor open /login?next=... (a public path, no redirect loop)', async () => {
    const { url } = await visit(`/login?next=${encodeURIComponent(JOIN)}`)
    expect(url).toBeNull()
  })

  it('the pass-through response is the one updateSession returned', async () => {
    db.user = { id: 'u1' }
    const res = await proxy(new NextRequest(`http://localhost:3000${JOIN}`))
    expect(res).toBeInstanceOf(NextResponse)
    expect(res.headers.get('location')).toBeNull()
  })
})
