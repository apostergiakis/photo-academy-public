import { beforeAll, describe, expect, it } from 'vitest'
import { anon, makeUser, type TestUser } from './helpers'
import {
  INVITABLE_COLUMNS, INVITE_COLUMNS, SLOW, befriend, invitable, invite, inviteCount, makeUsers, myInvites, scene, setName,
} from './board-invites-fixtures'
import { joinBoard } from './boards-fixtures'
import { PERMISSION_DENIED } from './shots-fixtures'

// Red first (F3): before the migration board_invites does not exist and the RPCs answer PGRST202, so every test fails.
// Contract (f3-contract.md): board_invites has RLS on, NO policies and every grant revoked from anon and authenticated:
// the owner would otherwise read the invitee's user_id. Every read and write goes through the invite RPCs. The tests
// assert 42501 (permission denied) exactly, so "table missing" cannot pass as "no rows".

describe('board_invites: no one touches the table directly', () => {
  let owner: TestUser
  let invitee: TestUser
  let member: TestUser
  let stranger: TestUser
  let boardId: string

  beforeAll(async () => {
    const s = await scene(2)
    owner = s.owner
    ;[invitee, member] = s.friends as [TestUser, TestUser]
    stranger = await makeUser()
    boardId = s.boardId
    await joinBoard(member, s.code)
    expect((await invite(owner, boardId, invitee.username)).error).toBeNull()
  }, SLOW)

  const clients = (): [string, { client: TestUser['client'] }][] => [
    ['the owner', owner], ['the invitee', invitee], ['another member', member], ['a stranger', stranger], ['an anonymous client', { client: anon() }],
  ]

  it.each(['the owner', 'the invitee', 'another member', 'a stranger', 'an anonymous client'])('%s cannot select board_invites', async (who) => {
    const c = clients().find(([n]) => n === who)![1]
    const { data, error } = await c.client.from('board_invites').select('*')
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data).toBeNull()
  })

  it.each(['the owner', 'the invitee', 'another member', 'a stranger', 'an anonymous client'])('%s cannot insert into board_invites', async (who) => {
    const c = clients().find(([n]) => n === who)![1]
    const { error } = await c.client.from('board_invites').insert({ board_id: boardId, invitee_id: stranger.id, inviter_id: owner.id })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it.each(['the owner', 'the invitee', 'another member', 'a stranger', 'an anonymous client'])('%s cannot update board_invites', async (who) => {
    const c = clients().find(([n]) => n === who)![1]
    const { error } = await c.client.from('board_invites').update({ inviter_id: stranger.id }).eq('board_id', boardId)
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it.each(['the owner', 'the invitee', 'another member', 'a stranger', 'an anonymous client'])('%s cannot delete from board_invites', async (who) => {
    const c = clients().find(([n]) => n === who)![1]
    const { error } = await c.client.from('board_invites').delete().eq('board_id', boardId)
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  // Pins "no grant", not just "no policy": 42501 alone cannot tell them apart (an insert under RLS with no policy is also
  // 42501), so the message is asserted. Postgres words a missing privilege "permission denied for table X" and an RLS
  // refusal "new row violates row-level security policy". (private_table_privileges() audits only the private schema,
  // so it cannot see public.board_invites; the message is the seam that needs no migration.)
  it.each(['authenticated', 'anon'] as const)('%s holds no table privilege on board_invites: every operation is "permission denied for table"', async (who) => {
    const client = who === 'authenticated' ? owner.client : anon()
    const denied = 'permission denied for table board_invites'
    expect((await client.from('board_invites').select('*')).error?.message).toBe(denied)
    expect((await client.from('board_invites').insert({ board_id: boardId, invitee_id: stranger.id, inviter_id: owner.id })).error?.message).toBe(denied)
    expect((await client.from('board_invites').update({ inviter_id: stranger.id }).eq('board_id', boardId)).error?.message).toBe(denied)
    expect((await client.from('board_invites').delete().eq('board_id', boardId)).error?.message).toBe(denied)
  })

  it('after every attempt the invitee still has exactly the one invite', async () => {
    expect(await myInvites(invitee)).toHaveLength(1)
    expect(await inviteCount(invitee)).toBe(1)
  })
})

describe('the invite RPCs show each user only their own side', () => {
  let owner: TestUser
  let invitee: TestUser
  let member: TestUser
  let stranger: TestUser
  let boardId: string

  beforeAll(async () => {
    const s = await scene(2)
    owner = s.owner
    ;[invitee, member] = s.friends as [TestUser, TestUser]
    stranger = await makeUser()
    boardId = s.boardId
    await setName(owner, 'Olly Owner')
    await setName(invitee, 'Ina Invitee')
    await joinBoard(member, s.code)
    expect((await invite(owner, boardId, invitee.username)).error).toBeNull()
  }, SLOW)

  it('a non-owner member reads nothing: no invites, no invitable friends, count 0', async () => {
    expect(await myInvites(member)).toEqual([])
    expect(await invitable(member, boardId)).toEqual([])
    expect(await inviteCount(member)).toBe(0)
  })

  it('a stranger reads nothing from any of the three', async () => {
    expect(await myInvites(stranger)).toEqual([])
    expect(await invitable(stranger, boardId)).toEqual([])
    expect(await inviteCount(stranger)).toBe(0)
  })

  it('the owner sees no invites of their own (they sent, they did not receive)', async () => {
    expect(await myInvites(owner)).toEqual([])
    expect(await inviteCount(owner)).toBe(0)
  })

  it('a friend of the invitee who is not the invitee sees nothing of the invite', async () => {
    const [third] = await makeUsers(1)
    await befriend(third!, invitee)
    expect(await myInvites(third!)).toEqual([])
    expect(await invitable(third!, boardId)).toEqual([])
  })

  it('no RPC is callable signed out', async () => {
    const a = anon()
    const results = await Promise.all([
      a.rpc('my_board_invites'),
      a.rpc('pending_board_invite_count'),
      a.rpc('board_invitable_friends', { p_board_id: boardId }),
    ])
    for (const r of results) expect(r.error?.code).toBe(PERMISSION_DENIED)
  })

  it('my_board_invites returns exactly five columns and no user id', async () => {
    const rows = await myInvites(invitee)
    expect(rows).toHaveLength(1)
    expect(Object.keys(rows[0]!).sort()).toEqual(INVITE_COLUMNS)
    expect(rows[0]).toMatchObject({ board_id: boardId, inviter_username: owner.username, inviter_display_name: 'Olly Owner' })
    const text = JSON.stringify(rows)
    for (const u of [owner, invitee, member, stranger]) expect(text).not.toContain(u.id)
  })

  it('board_invitable_friends returns exactly username, display_name and state, and no user id', async () => {
    const rows = await invitable(owner, boardId)
    expect(rows).toHaveLength(1) // the member joined by link is not invitable; the invitee is `invited`
    expect(Object.keys(rows[0]!).sort()).toEqual(INVITABLE_COLUMNS)
    expect(rows[0]).toEqual({ username: invitee.username, display_name: 'Ina Invitee', state: 'invited' })
    const text = JSON.stringify(rows)
    for (const u of [owner, invitee, member, stranger]) expect(text).not.toContain(u.id)
  })

  it('the invitee cannot list the Board\'s invitable friends (only the owner can)', async () => {
    expect(await invitable(invitee, boardId)).toEqual([])
  })
})
