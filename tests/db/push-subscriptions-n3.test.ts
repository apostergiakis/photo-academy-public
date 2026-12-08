import { afterAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED, SLOW } from './notifications-fixtures'

// N3 (DL-0063, DL-0065, owner decision on the cap). Red first against the N1 migration. Contract:
//  1. Apple: any subdomain of push.apple.com is allowed (web.push.apple.com, api.push.apple.com, a.b.push.apple.com),
//     https only, optional :443; refused with 23514 by direct insert and by the RPC: push.apple.com.evil.example,
//     evilpush.apple.com (not a subdomain), push.apple.com@evil (userinfo).
//  2. Takeover: register_push_subscription(E, p256dh, auth, ua) by a user who does not own E succeeds only when p256dh
//     AND auth equal the stored row's (the same browser holds the same keys); otherwise it raises 42501 and the owner's
//     row is unchanged. The row then belongs to the caller. The owner re-registering E with new keys updates the keys.
//  3. Cap: the RPC at 10 subscriptions evicts the caller's OLDEST (by created_at) and succeeds, so the caller still has
//     10; it never deletes another user's rows. A takeover by a caller at the cap also evicts the caller's oldest.
//     A DIRECT insert at the cap is unchanged: 23514 and nothing is evicted.
// admin() arranges and reads state back only.

const FCM = 'https://fcm.googleapis.com/fcm/send/'
const ep = (prefix = FCM) => `${prefix}${crypto.randomUUID()}`
const reg = (u: { client: TestUser['client'] }, endpoint: string, keys: { p256dh?: string; auth?: string } = {}) =>
  u.client.rpc('register_push_subscription', { p_endpoint: endpoint, p_p256dh: keys.p256dh ?? 'k1', p_auth: keys.auth ?? 'a1', p_user_agent: 'vitest-n3' })
type Sub = { id: string; endpoint: string; user_id: string; p256dh: string; auth: string; created_at: string }
const rowsOf = async (endpoint: string) => ((await admin().from('push_subscriptions').select('*').eq('endpoint', endpoint)).data ?? []) as Sub[]
const subsOf = async (u: TestUser) =>
  ((await admin().from('push_subscriptions').select('*').eq('user_id', u.id).order('created_at', { ascending: true })).data ?? []) as Sub[]
const insert = (u: TestUser, endpoint: string) =>
  u.client.from('push_subscriptions').insert({ user_id: u.id, endpoint, p256dh: 'k1', auth: 'a1', user_agent: 'vitest-n3' })
/** Registers n fresh endpoints one after another (so created_at is strictly ordered) and returns them oldest first. */
const fill = async (u: TestUser, n: number) => {
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const e = ep()
    expect((await reg(u, e)).error).toBeNull()
    out.push(e)
  }
  return out
}

afterAll(async () => {
  await admin().from('push_subscriptions').delete().eq('user_agent', 'vitest-n3')
})

describe('DL-0065: any subdomain of push.apple.com', () => {
  const ACCEPTED: [string, string][] = [
    ['web.push.apple.com', 'https://web.push.apple.com/'],
    ['api.push.apple.com', 'https://api.push.apple.com/'],
    ['a.b.push.apple.com', 'https://a.b.push.apple.com/'],
  ]
  const REFUSED: [string, string][] = [
    ['push.apple.com as a prefix of another host', 'https://push.apple.com.evil.example/x'],
    ['a host that only ends like it (evilpush.apple.com)', 'https://evilpush.apple.com/x'],
    ['push.apple.com in the userinfo', 'https://push.apple.com@evil/x'],
    ['an upper-case host', 'https://WEB.push.apple.com/x'],
    ['a trailing dot on the host', 'https://web.push.apple.com./x'],
    ['the apex push.apple.com (no subdomain)', 'https://push.apple.com/x'],
    ['a non-default port', 'https://web.push.apple.com:8443/x'],
  ]

  it.each(ACCEPTED)('direct insert accepts %s', async (_n, prefix) => {
    const u = await makeUser()
    const e = ep(prefix)
    expect((await insert(u, e)).error).toBeNull()
    expect(await rowsOf(e)).toHaveLength(1)
  })

  it.each(ACCEPTED)('the RPC accepts %s', async (_n, prefix) => {
    const u = await makeUser()
    const e = ep(prefix)
    expect((await reg(u, e)).error).toBeNull()
    expect(await rowsOf(e)).toEqual([expect.objectContaining({ user_id: u.id })])
  })

  it.each(REFUSED)('both paths refuse %s with 23514 and store nothing', async (_n, prefix) => {
    const u = await makeUser()
    const e = ep(prefix)
    expect((await insert(u, e)).error?.code).toBe('23514')
    expect((await reg(u, e)).error?.code).toBe('23514')
    expect(await rowsOf(e)).toEqual([])
  })
})

describe('DL-0063: a takeover needs the stored keys', () => {
  it('B with the same p256dh and auth takes the row over; A can no longer read it', async () => {
    const [a, b] = await Promise.all([makeUser(), makeUser()])
    const e = ep()
    expect((await reg(a, e, { p256dh: 'kk-p', auth: 'kk-a' })).error).toBeNull()
    expect((await reg(b, e, { p256dh: 'kk-p', auth: 'kk-a' })).error).toBeNull()
    expect(await rowsOf(e)).toEqual([expect.objectContaining({ user_id: b.id, p256dh: 'kk-p', auth: 'kk-a' })])
    expect((await a.client.from('push_subscriptions').select('id').eq('endpoint', e)).data).toEqual([])
    expect((await b.client.from('push_subscriptions').select('id').eq('endpoint', e)).data).toHaveLength(1)
  })

  it.each([
    ['a different p256dh', { p256dh: 'other-p', auth: 'kk-a' }],
    ['a different auth', { p256dh: 'kk-p', auth: 'other-a' }],
    ['both different', { p256dh: 'other-p', auth: 'other-a' }],
  ])('B with %s is refused with 42501 and A\'s row is unchanged', async (_n, keys) => {
    const [a, b] = await Promise.all([makeUser(), makeUser()])
    const e = ep()
    expect((await reg(a, e, { p256dh: 'kk-p', auth: 'kk-a' })).error).toBeNull()
    const before = await rowsOf(e)
    expect((await reg(b, e, keys)).error?.code).toBe(PERMISSION_DENIED)
    expect(await rowsOf(e)).toEqual(before)
    expect(await subsOf(b)).toEqual([])
    expect((await a.client.from('push_subscriptions').select('id').eq('endpoint', e)).data).toHaveLength(1)
  })

  it('a signed-out client is refused with 42501 on a stored endpoint', async () => {
    const a = await makeUser()
    const e = ep()
    expect((await reg(a, e)).error).toBeNull()
    expect((await reg({ client: anon() }, e)).error?.code).toBe(PERMISSION_DENIED)
    expect(await rowsOf(e)).toEqual([expect.objectContaining({ user_id: a.id })])
  })

  it('the owner re-registering with new keys still updates their own row', async () => {
    const a = await makeUser()
    const e = ep()
    expect((await reg(a, e, { p256dh: 'old-p', auth: 'old-a' })).error).toBeNull()
    expect((await reg(a, e, { p256dh: 'new-p', auth: 'new-a' })).error).toBeNull()
    expect(await rowsOf(e)).toEqual([expect.objectContaining({ user_id: a.id, p256dh: 'new-p', auth: 'new-a' })])
    expect(await subsOf(a)).toHaveLength(1)
  })
})

describe('owner decision: the RPC evicts the caller\'s oldest at the cap', () => {
  it('an 11th endpoint succeeds, Z still has 10, the oldest is gone and the other nine are untouched', async () => {
    const z = await makeUser()
    const eps = await fill(z, 10)
    expect(await subsOf(z)).toHaveLength(10) // positive twin: the cap is reached
    const fresh = ep()
    expect((await reg(z, fresh)).error).toBeNull()
    const now = (await subsOf(z)).map((r) => r.endpoint)
    expect(now).toHaveLength(10)
    expect(now).not.toContain(eps[0])
    expect([...now].sort()).toEqual([...eps.slice(1), fresh].sort())
  }, SLOW)

  it('the next registration evicts the next oldest, in created_at order', async () => {
    const z = await makeUser()
    const eps = await fill(z, 10)
    const f1 = ep()
    const f2 = ep()
    expect((await reg(z, f1)).error).toBeNull()
    expect((await reg(z, f2)).error).toBeNull()
    const now = (await subsOf(z)).map((r) => r.endpoint)
    expect(now).toHaveLength(10)
    expect(now).not.toContain(eps[0])
    expect(now).not.toContain(eps[1])
    expect(now).toEqual(expect.arrayContaining([f1, f2]))
  }, SLOW)

  it('never deletes another user\'s rows, even when theirs are older', async () => {
    const w = await makeUser()
    const theirs = await fill(w, 3) // created before Z's, so globally the oldest
    const z = await makeUser()
    await fill(z, 10)
    expect((await reg(z, ep())).error).toBeNull()
    expect((await subsOf(w)).map((r) => r.endpoint).sort()).toEqual([...theirs].sort())
    expect(await subsOf(z)).toHaveLength(10)
  }, SLOW)

  it('re-registering an owned endpoint at the cap evicts nothing', async () => {
    const z = await makeUser()
    const eps = await fill(z, 10)
    expect((await reg(z, eps[5]!, { p256dh: 'nk', auth: 'na' })).error).toBeNull()
    expect((await subsOf(z)).map((r) => r.endpoint).sort()).toEqual([...eps].sort())
  }, SLOW)

  it('a direct insert at the cap is still refused with 23514 and evicts nothing', async () => {
    const z = await makeUser()
    const eps = await fill(z, 10)
    expect((await insert(z, ep())).error?.code).toBe('23514')
    expect((await subsOf(z)).map((r) => r.endpoint).sort()).toEqual([...eps].sort())
  }, SLOW)

  it('a takeover (same keys) by a caller at the cap evicts the caller\'s oldest; the previous owner loses only that row', async () => {
    const [z, victim] = await Promise.all([makeUser(), makeUser()])
    const mine = await fill(z, 10)
    const theirs = ep()
    const other = ep()
    expect((await reg(victim, theirs, { p256dh: 'vp', auth: 'va' })).error).toBeNull()
    expect((await reg(victim, other)).error).toBeNull()
    expect((await reg(z, theirs, { p256dh: 'vp', auth: 'va' })).error).toBeNull()
    const now = (await subsOf(z)).map((r) => r.endpoint)
    expect(now).toHaveLength(10)
    expect(now).toContain(theirs)
    expect(now).not.toContain(mine[0])
    expect((await subsOf(victim)).map((r) => r.endpoint)).toEqual([other])
  }, SLOW)
})
