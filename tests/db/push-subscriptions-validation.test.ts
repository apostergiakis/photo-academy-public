import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED, SLOW } from './notifications-fixtures'

// N1 round 1 rework (CR-M3 / SA-M1 endpoint allowlist, size and key checks, per-user cap; SA-M4 shared device).
// Contract:
//  - allowlist: https only, host fcm.googleapis.com, updates.push.services.mozilla.com, web.push.apple.com, or
//    *.notify.windows.com (a subdomain). Refused: 23514 (check_violation), by direct insert and by the RPC alike.
//  - endpoint <= 2048 chars, p256dh and auth non-empty (<= 200 and <= 100): 23514.
//  - cap: 10 subscriptions per user. A DIRECT insert of the 11th endpoint is refused with 23514 (a BEFORE INSERT
//    trigger raising check_violation). The RPC no longer refuses at the cap: it evicts the caller's oldest (N3, owner
//    decision; tests/db/push-subscriptions-n3.test.ts). Re-registering an owned endpoint is an update, not a new row.
//  - takeover (N3, DL-0063): another user may take an endpoint over only with the same p256dh and auth as the stored row.
//  - public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text) returns void or
//    the row id (tests ignore the value), security definer, empty search_path, execute for authenticated only (anon:
//    42501). It upserts by endpoint: a different signed-in user takes the row over (shared device); the same user
//    updates keys. It sets user_id to auth.uid() and applies the same allowlist, size and cap rules.
// Recommendation (not a requirement): revoke direct INSERT from authenticated once the app uses the RPC, so the
// RPC is the one write path and the checks cannot diverge. Direct insert for the owner is kept here as it is tested today.

const HOSTS: [string, string][] = [
  ['FCM', 'https://fcm.googleapis.com/fcm/send/'],
  ['Mozilla autopush', 'https://updates.push.services.mozilla.com/wpush/v2/'],
  ['Apple', 'https://web.push.apple.com/'],
  ['WNS', 'https://db5p.notify.windows.com/w/?token='],
]
const ep = (prefix: string) => `${prefix}${crypto.randomUUID()}`
const row = (u: TestUser, over: Record<string, unknown> = {}) => ({
  user_id: u.id, endpoint: ep(HOSTS[0]![1]), p256dh: 'p256dh-test', auth: 'auth-test', user_agent: 'vitest', ...over,
})
const reg = (u: { client: TestUser['client'] }, endpoint: string, over: Partial<{ p256dh: string; auth: string }> = {}) =>
  u.client.rpc('register_push_subscription', { p_endpoint: endpoint, p_p256dh: over.p256dh ?? 'k1', p_auth: over.auth ?? 'a1', p_user_agent: 'vitest' })
const rowsOf = async (endpoint: string) =>
  ((await admin().from('push_subscriptions').select('*').eq('endpoint', endpoint)).data ?? []) as { id: string; user_id: string; p256dh: string; auth: string }[]
const countOf = async (u: TestUser) =>
  ((await admin().from('push_subscriptions').select('id').eq('user_id', u.id)).data ?? []).length

const REFUSED: [string, string][] = [
  ['a host that is not a push service', 'https://victim.example/x'],
  ['plain http on an allowed host', 'http://fcm.googleapis.com/fcm/send/x'],
  ['an allowed name as a prefix of another host', 'https://fcm.googleapis.com.evil.example/x'],
  ['an allowed name in the userinfo', 'https://fcm.googleapis.com@victim.example/x'],
  ['an allowed name only in the path', 'https://victim.example/fcm.googleapis.com/x'],
  ['a host that only ends like the WNS suffix', 'https://evil-notify.windows.com/x'],
  ['a loopback address', 'https://127.0.0.1/x'],
  ['an empty string', ''],
  ['a space', 'https://fcm.googleapis.com/fcm/send/a b'],
  ['a newline', 'https://fcm.googleapis.com/fcm/send/a\nb'],
  ['a tab', 'https://fcm.googleapis.com/fcm/send/a\tb'],
  ['a backslash', 'https://fcm.googleapis.com/fcm/send/a\\b'],
  ['a non-default port', 'https://fcm.googleapis.com:8443/x/' + 'p'.repeat(8)],
]

// Rows made here carry user_agent 'vitest' (files run serially): delete them so reruns start empty.
afterAll(async () => {
  await admin().from('push_subscriptions').delete().like('user_agent', 'vitest')
})

describe('push_subscriptions: direct insert validation', () => {
  let a: TestUser
  beforeAll(async () => {
    a = await makeUser()
  }, SLOW)

  it('accepts the default port written out (:443) on an allowed host', async () => {
    const r = row(a, { endpoint: `https://fcm.googleapis.com:443/x/${crypto.randomUUID()}` })
    expect((await a.client.from('push_subscriptions').insert(r)).error).toBeNull()
  })

  it('refuses a non-default port (:8443) with 23514 (unique per run)', async () => {
    const endpoint = `https://fcm.googleapis.com:8443/x/${crypto.randomUUID()}`
    expect((await a.client.from('push_subscriptions').insert(row(a, { endpoint }))).error?.code).toBe('23514')
    expect(await rowsOf(endpoint)).toEqual([])
  })

  it.each(HOSTS)('accepts an endpoint on %s', async (_n, prefix) => {
    const r = row(a, { endpoint: ep(prefix) })
    expect((await a.client.from('push_subscriptions').insert(r)).error).toBeNull()
    expect(await rowsOf(r.endpoint as string)).toHaveLength(1)
  })

  it.each(REFUSED)('refuses %s with 23514 and stores nothing', async (_n, endpoint) => {
    const res = await a.client.from('push_subscriptions').insert(row(a, { endpoint }))
    expect(res.error?.code).toBe('23514')
    if (endpoint) expect(await rowsOf(endpoint)).toEqual([])
  })

  it('refuses an endpoint over 2048 characters (23514) and accepts one of exactly 2048', async () => {
    const base = 'https://fcm.googleapis.com/fcm/send/'
    const over = base + 'x'.repeat(2049 - base.length)
    const tag = crypto.randomUUID() // unique per run: the endpoint column is unique across runs
    const exact = base + tag + 'y'.repeat(2048 - base.length - tag.length)
    expect(over).toHaveLength(2049)
    expect((await a.client.from('push_subscriptions').insert(row(a, { endpoint: over }))).error?.code).toBe('23514')
    expect((await a.client.from('push_subscriptions').insert(row(a, { endpoint: exact }))).error).toBeNull()
  })

  it.each([['p256dh'], ['auth']])('refuses an empty %s (23514)', async (col) => {
    const r = row(a, { [col]: '' })
    expect((await a.client.from('push_subscriptions').insert(r)).error?.code).toBe('23514')
    expect(await rowsOf(r.endpoint as string)).toEqual([])
  })

  it('caps a user at 10 subscriptions: the 11th is refused with 23514 and another user is unaffected', async () => {
    const u = await makeUser()
    for (let i = 0; i < 10; i++) expect((await u.client.from('push_subscriptions').insert(row(u))).error).toBeNull()
    const r = row(u)
    expect((await u.client.from('push_subscriptions').insert(r)).error?.code).toBe('23514')
    expect(await countOf(u)).toBe(10)
    const other = await makeUser()
    expect((await other.client.from('push_subscriptions').insert(row(other))).error).toBeNull()
    // deleting one frees a slot
    const { data } = await u.client.from('push_subscriptions').select('id').limit(1)
    expect((await u.client.from('push_subscriptions').delete().eq('id', (data as { id: string }[])[0]!.id)).error).toBeNull()
    expect((await u.client.from('push_subscriptions').insert(row(u))).error).toBeNull()
  }, SLOW)
})

describe('the cap holds when the endpoint was another user\'s a moment ago (sequential shape of the race)', () => {
  it('Z at 10 cannot take a freed endpoint by direct insert (23514), and still re-registers one of its own', async () => {
    const [z, y] = await Promise.all([makeUser(), makeUser()])
    const owned = ep(HOSTS[0]![1])
    expect((await reg(z, owned)).error).toBeNull()
    for (let i = 0; i < 9; i++) expect((await z.client.from('push_subscriptions').insert(row(z))).error).toBeNull()
    const x = ep(HOSTS[0]![1])
    expect((await y.client.from('push_subscriptions').insert(row(y, { endpoint: x }))).error).toBeNull()
    expect((await y.client.from('push_subscriptions').delete().eq('endpoint', x)).error).toBeNull()
    expect(await rowsOf(x)).toEqual([])
    expect((await z.client.from('push_subscriptions').insert(row(z, { endpoint: x }))).error?.code).toBe('23514')
    expect(await countOf(z)).toBe(10)
    expect(await rowsOf(x)).toEqual([])
    expect((await reg(z, owned, { p256dh: 'k-new' })).error).toBeNull()
    expect(await countOf(z)).toBe(10)
  }, SLOW)
})

describe('register_push_subscription: shared device and the same rules', () => {
  let a: TestUser
  let b: TestUser
  const shared = ep(HOSTS[0]![1])

  beforeAll(async () => {
    ;[a, b] = await Promise.all([makeUser(), makeUser()])
  }, SLOW)

  it('A registers an endpoint: one row owned by A that only A can read', async () => {
    expect((await reg(a, shared)).error).toBeNull()
    expect(await rowsOf(shared)).toEqual([expect.objectContaining({ user_id: a.id, p256dh: 'k1', auth: 'a1' })])
    expect((await a.client.from('push_subscriptions').select('id').eq('endpoint', shared)).data).toHaveLength(1)
    expect((await b.client.from('push_subscriptions').select('id').eq('endpoint', shared)).data).toEqual([])
  })

  it('the same user registering it again updates the keys and keeps one row', async () => {
    expect((await reg(a, shared, { p256dh: 'k2', auth: 'a2' })).error).toBeNull()
    expect(await rowsOf(shared)).toEqual([expect.objectContaining({ user_id: a.id, p256dh: 'k2', auth: 'a2' })])
  })

  // N3 (DL-0063): B must present the stored keys (the same browser holds the same keys); the old test sent new keys.
  it('B registering the same endpoint with the same keys (shared device) takes it over: B reads it, A no longer can', async () => {
    expect((await reg(b, shared, { p256dh: 'k2', auth: 'a2' })).error).toBeNull()
    expect(await rowsOf(shared)).toEqual([expect.objectContaining({ user_id: b.id, p256dh: 'k2', auth: 'a2' })])
    expect((await b.client.from('push_subscriptions').select('id').eq('endpoint', shared)).data).toHaveLength(1)
    expect((await a.client.from('push_subscriptions').select('id').eq('endpoint', shared)).data).toEqual([])
  })

  it('a signed-out client is refused (42501) and nothing is stored', async () => {
    const e = ep(HOSTS[0]![1])
    expect((await reg({ client: anon() }, e)).error?.code).toBe(PERMISSION_DENIED)
    expect(await rowsOf(e)).toEqual([])
  })

  it.each(HOSTS)('accepts an endpoint on %s', async (_n, prefix) => {
    const e = ep(prefix)
    expect((await reg(a, e)).error).toBeNull()
    expect(await rowsOf(e)).toEqual([expect.objectContaining({ user_id: a.id })])
  })

  it.each(REFUSED.filter(([, e]) => e))('refuses %s with 23514', async (_n, endpoint) => {
    expect((await reg(a, endpoint)).error?.code).toBe('23514')
    expect(await rowsOf(endpoint)).toEqual([])
  })

  it('accepts the default port written out (:443) through the RPC', async () => {
    const e = `https://fcm.googleapis.com:443/x/${crypto.randomUUID()}`
    expect((await reg(a, e)).error).toBeNull()
    expect(await rowsOf(e)).toEqual([expect.objectContaining({ user_id: a.id })])
  })

  it('refuses a non-default port (:8443) through the RPC with 23514 (unique per run)', async () => {
    const e = `https://fcm.googleapis.com:8443/x/${crypto.randomUUID()}`
    expect((await reg(a, e)).error?.code).toBe('23514')
    expect(await rowsOf(e)).toEqual([])
  })

  it('refuses an oversized endpoint and empty keys (23514)', async () => {
    const big = 'https://fcm.googleapis.com/fcm/send/' + 'x'.repeat(2100)
    expect((await reg(a, big)).error?.code).toBe('23514')
    const e = ep(HOSTS[0]![1])
    expect((await reg(a, e, { p256dh: '' })).error?.code).toBe('23514')
    expect((await reg(a, e, { auth: '' })).error?.code).toBe('23514')
    expect(await rowsOf(e)).toEqual([])
  })

  // N3 owner decision: the RPC evicts the caller's oldest at the cap instead of refusing (detail in push-subscriptions-n3).
  it('at the cap of 10 an 11th new endpoint through the RPC succeeds and the user still has 10; re-registering an owned one works', async () => {
    const u = await makeUser()
    const first = ep(HOSTS[0]![1])
    expect((await reg(u, first)).error).toBeNull()
    for (let i = 0; i < 9; i++) expect((await reg(u, ep(HOSTS[0]![1]))).error).toBeNull()
    expect((await reg(u, ep(HOSTS[0]![1]))).error).toBeNull()
    expect(await countOf(u)).toBe(10)
    const second = ep(HOSTS[0]![1])
    expect((await reg(u, second)).error).toBeNull()
    expect((await reg(u, second, { p256dh: 'k9' })).error).toBeNull() // own row: update
    expect(await countOf(u)).toBe(10)
  }, SLOW)

  it('a takeover by a taker at the cap (same keys) succeeds and evicts the taker\'s own oldest, so the taker stays at 10', async () => {
    const [u, victim] = await Promise.all([makeUser(), makeUser()])
    const mine = ep(HOSTS[0]![1])
    expect((await reg(u, mine)).error).toBeNull()
    for (let i = 0; i < 9; i++) expect((await reg(u, ep(HOSTS[0]![1]))).error).toBeNull()
    const theirs = ep(HOSTS[1]![1])
    expect((await reg(victim, theirs)).error).toBeNull()
    expect((await reg(u, theirs)).error).toBeNull()
    expect(await rowsOf(theirs)).toEqual([expect.objectContaining({ user_id: u.id })])
    expect(await rowsOf(mine)).toEqual([])
    expect(await countOf(u)).toBe(10)
    expect(await countOf(victim)).toBe(0)
  }, SLOW)
})
