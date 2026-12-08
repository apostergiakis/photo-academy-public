import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED, SLOW } from './notifications-fixtures'

// Red first (N1): before the migration push_subscriptions does not exist (PGRST205), so every test fails, the positive
// twins on `error` null and the denials on their 42501 or on the missing row. Contract: push_subscriptions (id,
// user_id -> auth.users on delete cascade, endpoint text unique, p256dh, auth, user_agent, created_at); RLS on;
// authenticated has select, insert and delete on own rows only and NO update. Endpoint and keys are device secrets:
// no other user, and no signed-out client, may read them. admin() arranges and reads state back.

const sub = (u: TestUser, over: Record<string, unknown> = {}) => ({
  user_id: u.id,
  endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`,
  p256dh: `p256dh-${crypto.randomUUID()}`,
  auth: `auth-${crypto.randomUUID()}`,
  user_agent: 'vitest',
  ...over,
})
const adminRows = async (userId: string) => {
  const { data, error } = await admin().from('push_subscriptions').select('*').eq('user_id', userId)
  expect(error).toBeNull()
  return (data ?? []) as { id: string; endpoint: string; p256dh: string; auth: string; user_id: string }[]
}
const adminRow = async (id: string) => {
  const { data } = await admin().from('push_subscriptions').select('*').eq('id', id)
  return (data ?? [])[0] as { id: string; endpoint: string; p256dh: string } | undefined
}

let a: TestUser
let b: TestUser
let aSub: { id: string; endpoint: string; p256dh: string }

beforeAll(async () => {
  ;[a, b] = await Promise.all([makeUser(), makeUser()])
  const { data, error } = await a.client.from('push_subscriptions').insert(sub(a)).select('id, endpoint, p256dh').single()
  expect(error).toBeNull()
  aSub = data as typeof aSub
}, SLOW)

describe('push_subscriptions: select', () => {
  it('the owner reads their own Push subscription', async () => {
    const { data, error } = await a.client.from('push_subscriptions').select('id, endpoint').eq('id', aSub.id)
    expect(error).toBeNull()
    expect(data).toEqual([{ id: aSub.id, endpoint: aSub.endpoint }])
  })

  it('another user reads none, not even by endpoint or id', async () => {
    expect((await b.client.from('push_subscriptions').select('*')).data).toEqual([])
    expect((await b.client.from('push_subscriptions').select('*').eq('endpoint', aSub.endpoint)).data).toEqual([])
    expect((await b.client.from('push_subscriptions').select('*').eq('id', aSub.id)).data).toEqual([])
  })

  it('a signed-out client reads none (permission error or empty, never a row)', async () => {
    const res = await anon().from('push_subscriptions').select('*')
    expect(res.data ?? []).toEqual([])
    expect(res.error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('push_subscriptions: insert', () => {
  it('the owner inserts a subscription for themselves', async () => {
    const row = sub(a)
    expect((await a.client.from('push_subscriptions').insert(row)).error).toBeNull()
    expect((await adminRows(a.id)).map((r) => r.endpoint)).toContain(row.endpoint)
  })

  it('a user cannot insert a subscription owned by another user (42501) and nothing is stored', async () => {
    const row = sub(a)
    const res = await b.client.from('push_subscriptions').insert(row)
    expect(res.error?.code).toBe(PERMISSION_DENIED)
    expect((await adminRows(a.id)).map((r) => r.endpoint)).not.toContain(row.endpoint)
  })

  it('a signed-out client cannot insert (42501)', async () => {
    const row = sub(a)
    expect((await anon().from('push_subscriptions').insert(row)).error?.code).toBe(PERMISSION_DENIED)
    expect((await adminRows(a.id)).map((r) => r.endpoint)).not.toContain(row.endpoint)
  })

  it('the endpoint is unique: the same user and another user are both refused, and the owner\'s row is untouched', async () => {
    const mine = await a.client.from('push_subscriptions').insert(sub(a, { endpoint: aSub.endpoint }))
    expect(mine.error?.code).toBe('23505')
    const theirs = await b.client.from('push_subscriptions').insert(sub(b, { endpoint: aSub.endpoint }))
    expect(theirs.error).not.toBeNull()
    expect(await adminRow(aSub.id)).toMatchObject({ endpoint: aSub.endpoint, p256dh: aSub.p256dh })
    expect(await adminRows(b.id)).toEqual([])
  })
})

describe('push_subscriptions: update is not offered', () => {
  it('neither the owner nor another user can change the keys (42501) and the row is unchanged', async () => {
    for (const u of [a, b]) {
      const res = await u.client.from('push_subscriptions').update({ p256dh: 'tampered' }).eq('id', aSub.id)
      expect(res.error?.code).toBe(PERMISSION_DENIED)
    }
    expect((await adminRow(aSub.id))?.p256dh).toBe(aSub.p256dh)
  })

  it('a user cannot hand their subscription to another user either (42501)', async () => {
    expect((await a.client.from('push_subscriptions').update({ user_id: b.id }).eq('id', aSub.id)).error?.code).toBe(PERMISSION_DENIED)
    expect((await adminRows(a.id)).some((r) => r.id === aSub.id)).toBe(true)
    expect((await adminRows(b.id))).toEqual([])
  })
})

describe('push_subscriptions: delete', () => {
  let target: { id: string }

  beforeAll(async () => {
    const { data, error } = await a.client.from('push_subscriptions').insert(sub(a)).select('id').single()
    expect(error).toBeNull()
    target = data as { id: string }
  })

  it('another user and a signed-out client delete nothing', async () => {
    await b.client.from('push_subscriptions').delete().eq('id', target.id)
    await anon().from('push_subscriptions').delete().eq('id', target.id)
    expect(await adminRow(target.id)).toBeDefined()
  })

  it('the owner deletes their own subscription', async () => {
    expect((await a.client.from('push_subscriptions').delete().eq('id', target.id)).error).toBeNull()
    expect(await adminRow(target.id)).toBeUndefined()
    expect(await adminRow(aSub.id)).toBeDefined()
  })
})

describe('push_subscriptions: account delete', () => {
  it('deleting the user cascades to their subscriptions', async () => {
    const u = await makeUser()
    expect((await u.client.from('push_subscriptions').insert(sub(u))).error).toBeNull()
    expect(await adminRows(u.id)).toHaveLength(1)
    expect((await admin().auth.admin.deleteUser(u.id)).error).toBeNull()
    expect(await adminRows(u.id)).toEqual([])
  }, SLOW)
})
