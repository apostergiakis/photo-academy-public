import { beforeAll, describe, expect, it } from 'vitest'
import { boardCode, createBoard, joinBoard } from './boards-fixtures'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED, SLOW } from './notifications-fixtures'

// Red first (N1): before the migration notification_prefs and notification_board_mutes do not exist (PGRST205), so every
// test fails. Contract: notification_prefs (user_id pk -> auth.users cascade, friends, board_invites, board_shots boolean
// not null default true); notification_board_mutes (user_id -> auth.users cascade, board_id -> boards cascade, primary
// key (user_id, board_id)). Both: RLS on, owner-only select, insert (as self), update (prefs), delete; nothing for another
// user or a signed-out client. admin() arranges and reads state back.

type Prefs = { user_id: string; friends: boolean; board_invites: boolean; board_shots: boolean }
const prefsOf = async (u: TestUser) => {
  const { data, error } = await admin().from('notification_prefs').select('*').eq('user_id', u.id)
  expect(error).toBeNull()
  return ((data ?? []) as Prefs[])[0]
}
const mutesOf = async (u: TestUser) => {
  const { data, error } = await admin().from('notification_board_mutes').select('board_id').eq('user_id', u.id)
  expect(error).toBeNull()
  return ((data ?? []) as { board_id: string }[]).map((r) => r.board_id)
}

describe('notification_prefs', () => {
  let a: TestUser
  let b: TestUser

  beforeAll(async () => {
    ;[a, b] = await Promise.all([makeUser(), makeUser()])
  }, SLOW)

  it('the owner inserts their row and every kind defaults to on', async () => {
    expect((await a.client.from('notification_prefs').insert({ user_id: a.id })).error).toBeNull()
    expect(await prefsOf(a)).toEqual({ user_id: a.id, friends: true, board_invites: true, board_shots: true })
  })

  it('the owner reads it, another user and a signed-out client read nothing', async () => {
    const own = await a.client.from('notification_prefs').select('*')
    expect(own.error).toBeNull()
    expect(own.data).toEqual([{ user_id: a.id, friends: true, board_invites: true, board_shots: true }])
    expect((await b.client.from('notification_prefs').select('*').eq('user_id', a.id)).data).toEqual([])
    const out = await anon().from('notification_prefs').select('*')
    expect(out.data ?? []).toEqual([])
    expect(out.error?.code).toBe(PERMISSION_DENIED)
  })

  it('a second row for the same user is a primary-key violation (23505)', async () => {
    expect((await a.client.from('notification_prefs').insert({ user_id: a.id })).error?.code).toBe('23505')
  })

  it('a user cannot insert a row for another user (42501), signed out either', async () => {
    expect((await b.client.from('notification_prefs').insert({ user_id: a.id })).error?.code).toBe(PERMISSION_DENIED)
    const c = await makeUser()
    expect((await anon().from('notification_prefs').insert({ user_id: c.id })).error?.code).toBe(PERMISSION_DENIED)
    expect(await prefsOf(c)).toBeUndefined()
  })

  it('the owner turns one kind off and the others stay on', async () => {
    expect((await a.client.from('notification_prefs').update({ board_shots: false }).eq('user_id', a.id)).error).toBeNull()
    expect(await prefsOf(a)).toMatchObject({ friends: true, board_invites: true, board_shots: false })
  })

  it('another user and a signed-out client change nothing', async () => {
    await b.client.from('notification_prefs').update({ friends: false }).eq('user_id', a.id)
    await anon().from('notification_prefs').update({ friends: false }).eq('user_id', a.id)
    expect((await prefsOf(a))?.friends).toBe(true)
  })

  it('the owner cannot hand the row to another user (with check) and cannot store a non-boolean', async () => {
    const move = await a.client.from('notification_prefs').update({ user_id: b.id }).eq('user_id', a.id)
    expect(move.error).not.toBeNull()
    expect(await prefsOf(a)).toBeDefined()
    expect(await prefsOf(b)).toBeUndefined()
    const bad = await a.client.from('notification_prefs').update({ friends: 'maybe' }).eq('user_id', a.id)
    expect(bad.error).not.toBeNull()
    expect((await prefsOf(a))?.friends).toBe(true)
  })

  it('another user and a signed-out client delete nothing; the owner deletes their row', async () => {
    await b.client.from('notification_prefs').delete().eq('user_id', a.id)
    await anon().from('notification_prefs').delete().eq('user_id', a.id)
    expect(await prefsOf(a)).toBeDefined()
    expect((await a.client.from('notification_prefs').delete().eq('user_id', a.id)).error).toBeNull()
    expect(await prefsOf(a)).toBeUndefined()
  })

  it('deleting the user cascades to the row', async () => {
    const u = await makeUser()
    expect((await u.client.from('notification_prefs').insert({ user_id: u.id })).error).toBeNull()
    expect((await admin().auth.admin.deleteUser(u.id)).error).toBeNull()
    expect(await prefsOf(u)).toBeUndefined()
  })
})

describe('notification_board_mutes', () => {
  let a: TestUser // Board creator, mutes the Board
  let b: TestUser // member of the same Board, another user
  let c: TestUser // stranger
  let board: string
  let board2: string

  beforeAll(async () => {
    ;[a, b, c] = await Promise.all([makeUser(), makeUser(), makeUser()])
    board = await createBoard(a)
    board2 = await createBoard(a)
    await joinBoard(b, await boardCode(a, board))
  }, SLOW)

  it('the owner mutes a Board they are in', async () => {
    expect((await a.client.from('notification_board_mutes').insert({ user_id: a.id, board_id: board })).error).toBeNull()
    expect(await mutesOf(a)).toEqual([board])
  })

  it('the owner reads their mutes; a co-member, a stranger and a signed-out client read none', async () => {
    const own = await a.client.from('notification_board_mutes').select('user_id, board_id')
    expect(own.error).toBeNull()
    expect(own.data).toEqual([{ user_id: a.id, board_id: board }])
    for (const u of [b, c]) {
      expect((await u.client.from('notification_board_mutes').select('*').eq('user_id', a.id)).data).toEqual([])
    }
    const out = await anon().from('notification_board_mutes').select('*')
    expect(out.data ?? []).toEqual([])
    expect(out.error?.code).toBe(PERMISSION_DENIED)
  })

  it('muting the same Board twice is a primary-key violation (23505)', async () => {
    expect((await a.client.from('notification_board_mutes').insert({ user_id: a.id, board_id: board })).error?.code).toBe('23505')
  })

  it('a user cannot mute for another user (42501), signed out either', async () => {
    expect((await b.client.from('notification_board_mutes').insert({ user_id: a.id, board_id: board2 })).error?.code).toBe(PERMISSION_DENIED)
    expect((await anon().from('notification_board_mutes').insert({ user_id: a.id, board_id: board2 })).error?.code).toBe(PERMISSION_DENIED)
    expect(await mutesOf(a)).toEqual([board])
  })

  it('another user and a signed-out client unmute nothing; the owner unmutes', async () => {
    await b.client.from('notification_board_mutes').delete().eq('user_id', a.id)
    await anon().from('notification_board_mutes').delete().eq('user_id', a.id)
    expect(await mutesOf(a)).toEqual([board])
    expect((await a.client.from('notification_board_mutes').delete().eq('board_id', board)).error).toBeNull()
    expect(await mutesOf(a)).toEqual([])
  })

  it('deleting the Board removes its mutes', async () => {
    expect((await a.client.from('notification_board_mutes').insert({ user_id: a.id, board_id: board2 })).error).toBeNull()
    expect(await mutesOf(a)).toEqual([board2])
    expect((await admin().from('boards').delete().eq('id', board2)).error).toBeNull()
    expect(await mutesOf(a)).toEqual([])
  })

  it('deleting the user removes their mutes', async () => {
    const u = await makeUser()
    const own = await createBoard(u)
    expect((await u.client.from('notification_board_mutes').insert({ user_id: u.id, board_id: own })).error).toBeNull()
    expect((await admin().auth.admin.deleteUser(u.id)).error).toBeNull()
    expect(await mutesOf(u)).toEqual([])
  })
})
