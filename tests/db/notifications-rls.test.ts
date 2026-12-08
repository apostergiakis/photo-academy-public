import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import {
  MY_NOTIFICATION_COLUMNS, myNotifications, PERMISSION_DENIED, respondOk, rowById, rowsFor, sendExpect, SLOW,
} from './notifications-fixtures'
import { setName } from './board-invites-fixtures'

// Red first (N1): before the notifications migration the table and both functions do not exist, so PostgREST answers
// PGRST205 / PGRST202 and every test here fails (a positive twin on `error` null, a denial on its expected 42501).
// Contract: notifications has RLS on; authenticated has NO insert, NO delete, update on (read_at) only, select on every
// column EXCEPT actor_id (so `select actor_id` and `select *` are refused); recipients read through my_notifications()
// (id, kind, actor_name, board_name, target_path, read_at, created_at) which never returns actor_id or user_id;
// mark_notifications_read(p_id default null) touches the caller's rows only; private.raise_notification and
// public.actor_username are not callable by anon or authenticated. Rows are made by REAL events (a Friend request), never
// by a service-role insert, so a passing test also proves the trigger path. admin() only arranges and reads state back.

let a: TestUser // requests b, so b has a friend_request row; a has b's friend_accepted row after b accepts
let b: TestUser // addressee, no display name
let c: TestUser // stranger with no rows
let bRow: string // b's friend_request row id
let aRow: string // a's friend_accepted row id

beforeAll(async () => {
  ;[a, b, c] = await Promise.all([makeUser(), makeUser(), makeUser()])
  await setName(a, 'Anna Notif')
  await sendExpect(a, b, 'sent')
  await respondOk(b, a, true)
  // Positive twin: the rows exist, so every refusal below is the grant or policy, not a missing row.
  const bRows = await rowsFor(b, 'friend_request')
  const aRows = await rowsFor(a, 'friend_accepted')
  expect(bRows).toHaveLength(1)
  expect(aRows).toHaveLength(1)
  bRow = bRows[0]!.id
  aRow = aRows[0]!.id
}, SLOW)

describe('my_notifications: the recipient reads their own rows with names, never an id', () => {
  it('b reads one friend_request with the sender\'s Display name and the Friends path, in exactly the contract columns', async () => {
    const rows = await myNotifications(b)
    expect(rows).toEqual([expect.objectContaining({ id: bRow, kind: 'friend_request', actor_name: 'Anna Notif', board_name: null, target_path: '/friends', read_at: null })])
    expect(Object.keys(rows[0]!).sort()).toEqual(MY_NOTIFICATION_COLUMNS)
  })

  it('a reads one friend_accepted that falls back to b\'s Username (b has no Display name)', async () => {
    const rows = await myNotifications(a)
    expect(rows).toEqual([expect.objectContaining({ id: aRow, kind: 'friend_accepted', actor_name: b.username, target_path: '/friends' })])
  })

  it('a stranger gets no rows', async () => {
    expect(await myNotifications(c)).toEqual([])
  })

  it('never returns another user\'s id', async () => {
    const forB = JSON.stringify(await myNotifications(b))
    expect(forB).not.toContain(a.id)
    expect(forB).not.toContain(c.id)
    const forA = JSON.stringify(await myNotifications(a))
    expect(forA).not.toContain(b.id)
  })

  it('is refused for a signed-out client (42501)', async () => {
    const { data, error } = await anon().rpc('my_notifications')
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data).toBeNull()
  })
})

describe('notifications table: no direct select of actor_id, no client insert or delete', () => {
  it('the recipient cannot select actor_id (column grant) nor select *', async () => {
    const actor = await b.client.from('notifications').select('actor_id')
    expect(actor.error?.code).toBe(PERMISSION_DENIED)
    expect(actor.data).toBeNull()
    const all = await b.client.from('notifications').select('*')
    expect(all.error?.code).toBe(PERMISSION_DENIED)
    expect(all.data).toBeNull()
  })

  it('another user and a signed-out client cannot read the row either', async () => {
    for (const client of [c.client, anon()]) {
      const res = await client.from('notifications').select('*')
      expect(res.data).toBeNull()
      expect(res.error?.code).toBe(PERMISSION_DENIED)
    }
    // Columns the grant does allow still return no foreign row (RLS), never b's.
    const filtered = await c.client.from('notifications').select('id, kind').eq('id', bRow)
    expect(filtered.data ?? []).toEqual([])
  })

  it('the recipient cannot insert a row for themselves or for another user (42501), and nothing is stored', async () => {
    const before = (await rowsFor(b)).length
    const own = await b.client.from('notifications').insert({ user_id: b.id, kind: 'board_shot', actor_id: c.id })
    expect(own.error?.code).toBe(PERMISSION_DENIED)
    const other = await b.client.from('notifications').insert({ user_id: c.id, kind: 'board_shot', actor_id: b.id })
    expect(other.error?.code).toBe(PERMISSION_DENIED)
    const signedOut = await anon().from('notifications').insert({ user_id: b.id, kind: 'board_shot', actor_id: c.id })
    expect(signedOut.error?.code).toBe(PERMISSION_DENIED)
    expect(await rowsFor(b)).toHaveLength(before)
    expect(await rowsFor(c)).toEqual([])
  })

  it('nobody deletes a row from the client (42501), the recipient included', async () => {
    for (const client of [b.client, c.client, anon()]) {
      const res = await client.from('notifications').delete().eq('id', bRow)
      expect(res.error?.code).toBe(PERMISSION_DENIED)
    }
    expect(await rowById(bRow)).toBeDefined()
  })
})

describe('notifications table: the owner updates read_at only', () => {
  it('the recipient marks their own row read through the table', async () => {
    const res = await a.client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', aRow)
    expect(res.error).toBeNull()
    expect((await rowById(aRow))?.read_at).not.toBeNull()
    expect((await myNotifications(a))[0]?.read_at).not.toBeNull()
  })

  it('another user and a signed-out client change nothing', async () => {
    for (const client of [c.client, a.client, anon()]) {
      await client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', bRow)
    }
    expect((await rowById(bRow))?.read_at).toBeNull()
  })

  it.each([
    ['kind', { kind: 'board_shot' }],
    ['user_id', { user_id: 'c' }],
    ['actor_id', { actor_id: 'c' }],
    ['push_due', { push_due: false }],
    ['pushed_at', { pushed_at: '2026-10-19T10:00:00Z' }],
    ['created_at', { created_at: '2020-01-01T00:00:00Z' }],
  ])('the recipient cannot update %s (42501) and the row is unchanged', async (_col, patch) => {
    const values = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === 'c' ? c.id : v]))
    const before = await rowById(bRow)
    const res = await b.client.from('notifications').update(values).eq('id', bRow)
    expect(res.error?.code).toBe(PERMISSION_DENIED)
    expect(await rowById(bRow)).toEqual(before)
  })
})

describe('mark_notifications_read: one row or all of the caller\'s, never another user\'s', () => {
  let u: TestUser // receives three Friend requests
  let v: TestUser // receives one
  let senders: TestUser[]
  let uRows: string[]
  let vRow: string

  beforeAll(async () => {
    ;[u, v, ...senders] = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser(), makeUser()])
    for (const s of senders) await sendExpect(s, u, 'sent')
    await sendExpect(senders[0]!, v, 'sent')
    uRows = (await rowsFor(u, 'friend_request')).map((r) => r.id)
    vRow = (await rowsFor(v, 'friend_request'))[0]!.id
    expect(uRows).toHaveLength(3)
  }, SLOW)

  const unread = async (ids: string[]) => (await Promise.all(ids.map(rowById))).filter((r) => r?.read_at === null).length

  it('another user passing the id changes nothing', async () => {
    await v.client.rpc('mark_notifications_read', { p_id: uRows[0] })
    await anon().rpc('mark_notifications_read', { p_id: uRows[0] })
    expect(await unread(uRows)).toBe(3)
  })

  it('a signed-out client is refused (42501) and changes nothing', async () => {
    expect((await anon().rpc('mark_notifications_read')).error?.code).toBe(PERMISSION_DENIED)
    expect(await unread([...uRows, vRow])).toBe(4)
  })

  it('marks exactly one of the caller\'s rows read', async () => {
    expect((await u.client.rpc('mark_notifications_read', { p_id: uRows[1] })).error).toBeNull()
    expect((await rowById(uRows[1]!))?.read_at).not.toBeNull()
    expect(await unread([uRows[0]!, uRows[2]!])).toBe(2)
    const mine = await myNotifications(u)
    expect(mine.filter((r) => r.read_at !== null).map((r) => r.id)).toEqual([uRows[1]])
    expect(await unread([vRow])).toBe(1)
  })

  it('with no id marks all of the caller\'s rows and none of another user\'s', async () => {
    expect((await u.client.rpc('mark_notifications_read')).error).toBeNull()
    expect(await unread(uRows)).toBe(0)
    expect(await unread([vRow])).toBe(1)
    expect((await v.client.rpc('mark_notifications_read')).error).toBeNull()
    expect(await unread([vRow])).toBe(0)
  })
})

describe('private.raise_notification is not callable by a client', () => {
  it('a real event raised a row (the helper works), but neither anon nor authenticated can call it, in public or private', async () => {
    const before = await rowsFor(c)
    expect(await rowsFor(b, 'friend_request')).toHaveLength(1) // positive twin: the event path reaches the helper
    const args = { p_recipient: c.id, p_kind: 'board_shot', p_actor: b.id }
    for (const client of [b.client, anon()]) {
      const viaPublic = await client.rpc('raise_notification', args)
      expect(viaPublic.error).not.toBeNull()
      expect(viaPublic.data).toBeNull()
      const viaPrivate = await client.schema('private').rpc('raise_notification', args)
      expect(viaPrivate.error).not.toBeNull()
      expect(viaPrivate.data).toBeNull()
    }
    expect(await rowsFor(c)).toEqual(before)
  })
})

describe('public.actor_username: service_role only (ADR 0041)', () => {
  it('service_role gets the Username for a users.invalid account and null for any other address', async () => {
    const own = await admin().rpc('actor_username', { p_user_id: a.id })
    expect(own.error).toBeNull()
    expect(own.data).toBe(a.username)
    const email = `real_${crypto.randomUUID().slice(0, 8)}@example.test`
    const created = await admin().auth.admin.createUser({ email, password: `pw-${crypto.randomUUID()}`, email_confirm: true })
    expect(created.error).toBeNull()
    const other = await admin().rpc('actor_username', { p_user_id: created.data.user?.id })
    expect(other.error).toBeNull()
    expect(other.data).toBeNull()
  })

  it('an authenticated user is refused (42501) and learns nothing', async () => {
    const { data, error } = await c.client.rpc('actor_username', { p_user_id: a.id })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data).toBeNull()
  })

  it('a signed-out client is refused (42501) and learns nothing', async () => {
    const { data, error } = await anon().rpc('actor_username', { p_user_id: a.id })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data).toBeNull()
  })
})

describe('account delete cascades notifications', () => {
  it('deleting the recipient removes their rows, and deleting the actor removes the rows that name them', async () => {
    const [x, y, z] = await Promise.all([makeUser(), makeUser(), makeUser()])
    await sendExpect(x, y, 'sent') // y has a row, actor x
    await sendExpect(z, y, 'sent') // y has a row, actor z
    expect(await rowsFor(y)).toHaveLength(2)
    expect((await admin().auth.admin.deleteUser(x.id)).error).toBeNull()
    expect((await rowsFor(y)).map((r) => r.actor_id)).toEqual([z.id])
    expect((await admin().auth.admin.deleteUser(y.id)).error).toBeNull()
    expect(await rowsFor(y)).toEqual([])
  }, SLOW)
})
