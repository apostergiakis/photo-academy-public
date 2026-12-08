import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N3): src/domains/identity/server/push-subscription-actions.ts does not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.4, ADR 0041, DL-0063, orchestrator decisions for N3). 'use server' module.
//   savePushSubscription(raw: unknown): Promise<{ ok: true } | { ok: false; error: PushActionError }>
//   deletePushSubscription(raw: unknown): Promise<{ ok: true } | { ok: false; error: PushActionError }>
//   PushActionError = 'unauthenticated' | 'invalid' | 'unsupported' | 'server_error'
// Both are public endpoints (secure-coding S1): Zod-parse first, then getUser() on the user-scoped client (never the admin
// client, never getSession), then one RLS-scoped call. No user id comes from the input.
//   save:   `raw` is a real PushSubscription.toJSON(): { endpoint, expirationTime, keys: { p256dh, auth } }.
//           rpc('register_push_subscription', { p_endpoint, p_p256dh, p_auth, p_user_agent }) with exactly those four args;
//           p_user_agent is the request's User-Agent header cut to 500 characters (the column's CHECK), null when absent.
//           RPC 23514 (the endpoint host is not on the allowlist, DL-0065) -> 'unsupported'; 42501 (a takeover without the
//           row's current keys, DL-0063) and every other error -> 'server_error'. The RPC evicts the caller's oldest row at
//           the cap, so there is no "too many devices" result.
//   delete: `raw` is { endpoint }, validated like the save endpoint; deletes the caller's row by endpoint through
//           from('push_subscriptions').delete().eq('endpoint', endpoint) under the user's session (RLS decides ownership).
//           A row that is already gone is still ok (idempotent).
// Logs carry the error code only: never an endpoint, key, user agent or database message.
const USER_ID = '00000000-0000-4000-8000-0000000000d1'
const h = vi.hoisted(() => ({
  user: null as { id: string } | null,
  rpcResult: { data: null as unknown, error: null as null | { code: string; message: string } },
  deleteResult: { data: [{ id: 'row-1' }] as unknown, error: null as null | { code: string; message: string } },
  rpcCalls: [] as { fn: string; args: unknown }[],
  calls: [] as [string, ...unknown[]][],
  headers: {} as Record<string, string>,
  admin: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const builder: Record<string, unknown> = {}
    for (const m of ['delete', 'eq', 'select', 'match', 'in']) builder[m] = (...a: unknown[]) => (h.calls.push([m, ...a]), builder)
    builder.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(h.deleteResult).then(ok, ko)
    return {
      auth: {
        getUser: async () => ({ data: { user: h.user }, error: h.user ? null : { message: 'no session' } }),
        getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
      },
      rpc: async (fn: string, args: unknown) => (h.rpcCalls.push({ fn, args }), h.rpcResult),
      from: (table: string) => (h.calls.push(['from', table]), builder),
    }
  },
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: h.admin }))
vi.mock('next/headers', () => ({ headers: async () => new Headers(h.headers), cookies: async () => new Map() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { savePushSubscription, deletePushSubscription } = await import('@/domains/identity/server/push-subscription-actions')

// A real Chrome PushSubscription.toJSON() shape (the web-push README sample; not a live subscription).
const P256DH = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM'
const AUTH = 'tBHItJI5svbpez7KI4CCXg' // gitleaks:allow (web-push README sample, not a live key)
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/dQw4w9WgXcQ:APA91bFixtureNotReal'
const subJson = (over: Record<string, unknown> = {}) => ({ endpoint: ENDPOINT, expirationTime: null, keys: { p256dh: P256DH, auth: AUTH }, ...over })
const withKeys = (keys: Record<string, unknown>) => subJson({ keys })

const rpcs = () => h.rpcCalls.filter((c) => c.fn === 'register_push_subscription')
const touchedDatabase = () => h.rpcCalls.length > 0 || h.calls.length > 0
const logged = () =>
  JSON.stringify(
    (['error', 'warn', 'log', 'info'] as const).flatMap((m) => vi.mocked(console[m]).mock.calls),
  )

beforeEach(() => {
  h.user = { id: USER_ID }
  h.rpcResult = { data: null, error: null }
  h.deleteResult = { data: [{ id: 'row-1' }], error: null }
  h.rpcCalls = []
  h.calls = []
  h.headers = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/126.0 Mobile Safari/537.36' }
  h.admin.mockReset().mockImplementation(() => {
    throw new Error('the admin client must never be used here')
  })
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('savePushSubscription', () => {
  it('registers the toJSON() shape through register_push_subscription with exactly the four args', async () => {
    expect(await savePushSubscription(subJson())).toEqual({ ok: true })
    expect(rpcs()).toEqual([
      {
        fn: 'register_push_subscription',
        args: { p_endpoint: ENDPOINT, p_p256dh: P256DH, p_auth: AUTH, p_user_agent: h.headers['user-agent'] },
      },
    ])
    expect(Object.keys(rpcs()[0]?.args as object).sort()).toEqual(['p_auth', 'p_endpoint', 'p_p256dh', 'p_user_agent'])
  })

  it.each([null, 1750000000000])('accepts expirationTime %s', async (expirationTime) => {
    expect(await savePushSubscription(subJson({ expirationTime }))).toEqual({ ok: true })
  })

  it('accepts a toJSON() without expirationTime (older engines omit it)', async () => {
    const rest: Record<string, unknown> = subJson()
    delete rest.expirationTime
    expect(await savePushSubscription(rest)).toEqual({ ok: true })
  })

  it('cuts a long user agent to 500 characters, the column limit', async () => {
    h.headers = { 'user-agent': 'U'.repeat(2000) }
    await savePushSubscription(subJson())
    expect((rpcs()[0]?.args as { p_user_agent: string }).p_user_agent).toBe('U'.repeat(500))
  })

  it('sends null when there is no User-Agent header', async () => {
    h.headers = {}
    await savePushSubscription(subJson())
    expect((rpcs()[0]?.args as { p_user_agent: unknown }).p_user_agent).toBeNull()
  })

  it('refuses a signed-out caller (getUser, even with a cookie session) and calls nothing', async () => {
    h.user = null
    expect(await savePushSubscription(subJson())).toEqual({ ok: false, error: 'unauthenticated' })
    expect(touchedDatabase()).toBe(false)
  })

  it.each([
    ['http', 'http://fcm.googleapis.com/fcm/send/x'],
    ['javascript', 'javascript:alert(1)'],
    ['data', 'data:text/plain,hello'],
    ['file', 'file:///etc/passwd'],
    ['ftp', 'ftp://fcm.googleapis.com/x'],
    ['wss', 'wss://fcm.googleapis.com/x'],
    ['blob', 'blob:https://fcm.googleapis.com/uuid'],
    ['no scheme', 'fcm.googleapis.com/fcm/send/x'],
    ['scheme-relative', '//fcm.googleapis.com/fcm/send/x'],
    ['a path', '/fcm/send/x'],
    ['whitespace inside', 'https://fcm.googleapis.com/fcm/send/a b'],
    ['a newline', 'https://fcm.googleapis.com/fcm/send/a\nb'],
    ['a backslash', 'https://fcm.googleapis.com\\@evil.test/x'],
    ['empty', ''],
    ['more than 2048 characters', `https://fcm.googleapis.com/${'a'.repeat(2048)}`],
  ])('rejects an endpoint with %s as invalid and calls nothing', async (_n, endpoint) => {
    expect(await savePushSubscription(subJson({ endpoint }))).toEqual({ ok: false, error: 'invalid' })
    expect(touchedDatabase()).toBe(false)
  })

  it.each([undefined, null, 5, true, { href: ENDPOINT }, [ENDPOINT]])('rejects a non-string endpoint %j', async (endpoint) => {
    expect(await savePushSubscription(subJson({ endpoint }))).toEqual({ ok: false, error: 'invalid' })
    expect(touchedDatabase()).toBe(false)
  })

  it.each([
    ['standard base64 plus sign', { p256dh: 'ab+cd', auth: AUTH }],
    ['standard base64 slash', { p256dh: P256DH, auth: 'ab/cd' }],
    ['padding', { p256dh: P256DH, auth: 'abcd==' }],
    ['a space', { p256dh: 'ab cd', auth: AUTH }],
    ['markup', { p256dh: P256DH, auth: '<script>' }],
    ['a non-ASCII letter', { p256dh: 'abcé', auth: AUTH }],
    ['empty p256dh', { p256dh: '', auth: AUTH }],
    ['empty auth', { p256dh: P256DH, auth: '' }],
    ['a p256dh over 200 characters', { p256dh: 'A'.repeat(201), auth: AUTH }],
    ['an auth over 100 characters', { p256dh: P256DH, auth: 'A'.repeat(101) }],
    ['a missing auth', { p256dh: P256DH }],
    ['a missing p256dh', { auth: AUTH }],
    ['null keys values', { p256dh: null, auth: null }],
    ['numeric keys values', { p256dh: 1, auth: 2 }],
    ['array keys values', { p256dh: [P256DH], auth: [AUTH] }],
  ])('rejects keys with %s as invalid and calls nothing', async (_n, keys) => {
    expect(await savePushSubscription(withKeys(keys))).toEqual({ ok: false, error: 'invalid' })
    expect(touchedDatabase()).toBe(false)
  })

  it.each([null, undefined, 'x', 5, [], [subJson()], { endpoint: ENDPOINT }, { keys: { p256dh: P256DH, auth: AUTH } }, subJson({ keys: null }), subJson({ keys: 'x' })])(
    'rejects the malformed body %j',
    async (body) => {
      expect(await savePushSubscription(body)).toEqual({ ok: false, error: 'invalid' })
      expect(touchedDatabase()).toBe(false)
    },
  )

  it('never forwards extra fields: a forged user id, owner or admin flag cannot reach the RPC', async () => {
    const out = await savePushSubscription(subJson({ user_id: 'someone-else', userId: 'someone-else', is_admin: true, id: 'row-9' }))
    expect([{ ok: true }, { ok: false, error: 'invalid' }]).toContainEqual(out)
    for (const call of h.rpcCalls) {
      expect(Object.keys(call.args as object).sort()).toEqual(['p_auth', 'p_endpoint', 'p_p256dh', 'p_user_agent'])
      expect(JSON.stringify(call.args)).not.toContain('someone-else')
    }
  })

  it('an endpoint host the database refuses (23514) is unsupported', async () => {
    h.rpcResult = { data: null, error: { code: '23514', message: `new row violates check constraint for ${ENDPOINT}` } }
    expect(await savePushSubscription(subJson())).toEqual({ ok: false, error: 'unsupported' })
  })

  it('a takeover without the current keys (42501) is a generic server_error, not a hint about ownership', async () => {
    h.rpcResult = { data: null, error: { code: '42501', message: 'push subscription belongs to another account' } }
    expect(await savePushSubscription(subJson())).toEqual({ ok: false, error: 'server_error' })
  })

  it.each(['XX000', '23505', '53400', 'PGRST301'])('any other database error (%s) is server_error', async (code) => {
    h.rpcResult = { data: null, error: { code, message: 'db detail' } }
    expect(await savePushSubscription(subJson())).toEqual({ ok: false, error: 'server_error' })
  })

  it('logs the code only: never the endpoint, keys, user agent or message', async () => {
    h.rpcResult = { data: null, error: { code: 'XX000', message: `secret db text ${ENDPOINT} ${P256DH} ${AUTH}` } }
    await savePushSubscription(subJson())
    const log = logged()
    for (const secret of [ENDPOINT, P256DH, AUTH, 'secret db text', 'Mozilla']) expect(log).not.toContain(secret)
  })

  it('never uses the admin client or the id of a cookie session', async () => {
    await savePushSubscription(subJson())
    expect(h.admin).not.toHaveBeenCalled()
    expect(JSON.stringify(h.rpcCalls)).not.toContain('forged-session-user')
  })
})

describe('deletePushSubscription', () => {
  it("deletes the caller's row by endpoint through the user's session", async () => {
    expect(await deletePushSubscription({ endpoint: ENDPOINT })).toEqual({ ok: true })
    expect(h.calls).toContainEqual(['from', 'push_subscriptions'])
    expect(h.calls.some(([m]) => m === 'delete')).toBe(true)
    expect(h.calls).toContainEqual(['eq', 'endpoint', ENDPOINT])
    expect(h.admin).not.toHaveBeenCalled()
  })

  it('touches no other table and never deletes by another column alone (no bulk delete)', async () => {
    await deletePushSubscription({ endpoint: ENDPOINT })
    expect(h.calls.filter(([m]) => m === 'from')).toEqual([['from', 'push_subscriptions']])
    expect(h.calls.filter(([m]) => m === 'eq').some(([, col]) => col === 'endpoint')).toBe(true)
  })

  it('is ok when the row is already gone (idempotent)', async () => {
    h.deleteResult = { data: [], error: null }
    expect(await deletePushSubscription({ endpoint: ENDPOINT })).toEqual({ ok: true })
  })

  it('refuses a signed-out caller and deletes nothing', async () => {
    h.user = null
    expect(await deletePushSubscription({ endpoint: ENDPOINT })).toEqual({ ok: false, error: 'unauthenticated' })
    expect(touchedDatabase()).toBe(false)
  })

  it.each([
    'http://fcm.googleapis.com/fcm/send/x',
    'javascript:alert(1)',
    'data:text/plain,hello',
    'file:///etc/passwd',
    'not a url',
    '',
    `https://fcm.googleapis.com/${'a'.repeat(2048)}`,
  ])('rejects the endpoint %j as invalid and deletes nothing', async (endpoint) => {
    expect(await deletePushSubscription({ endpoint })).toEqual({ ok: false, error: 'invalid' })
    expect(touchedDatabase()).toBe(false)
  })

  it.each([null, undefined, 'https://fcm.googleapis.com/x', 5, [], { endpoint: 5 }, {}, { endpoint: null }])('rejects the malformed body %j', async (body) => {
    expect(await deletePushSubscription(body)).toEqual({ ok: false, error: 'invalid' })
    expect(touchedDatabase()).toBe(false)
  })

  it('a database error is server_error and logs the code only', async () => {
    h.deleteResult = { data: null, error: { code: 'XX000', message: `secret ${ENDPOINT}` } }
    expect(await deletePushSubscription({ endpoint: ENDPOINT })).toEqual({ ok: false, error: 'server_error' })
    expect(logged()).not.toContain(ENDPOINT)
    expect(logged()).not.toContain('secret')
  })

  it('ignores extra fields: only the endpoint decides what is deleted', async () => {
    await deletePushSubscription({ endpoint: ENDPOINT, user_id: 'someone-else', id: 'row-9' })
    expect(JSON.stringify(h.calls)).not.toContain('someone-else')
    expect(JSON.stringify(h.calls)).not.toContain('row-9')
  })
})
