import { beforeAll, describe, expect, it } from 'vitest'
import { boardCodeArgs } from '@/domains/challenges/domain/board-rpc'
import {
  INVALID, INVITABLE_COLUMNS, INVITE_COLUMNS, MALFORMED, SLOW, accept, befriend, cancel, closeBoardAs, decline,
  expectInvalid, invitable, invitableStates, invite, inviteCount, isMember, makeUsers, memberCount, myInvites, scene, setName, startSwap,
  swapScene,
} from './board-invites-fixtures'
import { BOARD_CODE_INVALID, boardCode, createBoard, joinBoard, PLAIN, removeMember } from './boards-fixtures'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED } from './shots-fixtures'

// Red first (F3): the migration `board_invites` does not exist, so every invite RPC answers PGRST202 (function
// missing) and every test below that calls one fails on its `error` null or on its expected errcode. The join_board
// regression block at the end is characterisation: it passes before the change by design (the refactor must keep it).
// Contract: docs/planning/completed/261017c_friends.md section 4 F3 plus the pinned f3-contract.md (rows of the RPC table).
// Each describe uses fresh users: F1's lookup limit is per user.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const guess = () => `nouser_${Math.random().toString(36).slice(2, 8)}`

describe('invite_to_board: the owner invites an accepted friend', () => {
  let owner: TestUser
  let fay: TestUser
  let gus: TestUser
  let stranger: TestUser
  let boardId: string

  beforeAll(async () => {
    const s = await scene(2)
    owner = s.owner
    ;[fay, gus] = s.friends as [TestUser, TestUser]
    stranger = await makeUser()
    boardId = s.boardId
    await setName(owner, 'Olly Owner')
    await setName(fay, 'Fay Friend')
  }, SLOW)

  it('before the invite the owner sees both friends as invitable, ordered by username', async () => {
    const names = [fay.username, gus.username].sort()
    expect(await invitableStates(owner, boardId)).toEqual(names.map((n) => `${n}:invitable`))
    expect(await myInvites(fay)).toEqual([])
    expect(await inviteCount(fay)).toBe(0)
  })

  it('invites an accepted friend; the owner then sees them as invited and the other still invitable', async () => {
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    const rows = await invitable(owner, boardId)
    expect(rows.find((r) => r.username === fay.username)).toEqual({ username: fay.username, display_name: 'Fay Friend', state: 'invited' })
    expect(rows.find((r) => r.username === gus.username)?.state).toBe('invitable')
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(INVITABLE_COLUMNS)
  })

  it('the invitee sees exactly one invite with the Board name and the inviter, and a count of 1', async () => {
    const rows = await myInvites(fay)
    expect(rows).toEqual([
      { board_id: boardId, board_name: PLAIN.name, inviter_username: owner.username, inviter_display_name: 'Olly Owner', created_at: expect.any(String) },
    ])
    expect(Object.keys(rows[0]!).sort()).toEqual(INVITE_COLUMNS)
    expect(await inviteCount(fay)).toBe(1)
  })

  it('the friend who was not invited and a stranger have nothing', async () => {
    for (const u of [gus, stranger]) {
      expect(await myInvites(u)).toEqual([])
      expect(await inviteCount(u)).toBe(0)
    }
  })

  it('inviting again (any case, with spaces) is a no-op success that keeps the original created_at', async () => {
    const before = (await myInvites(fay))[0]!.created_at
    await sleep(30)
    expect((await invite(owner, boardId, `  ${fay.username.toUpperCase()} `)).error).toBeNull()
    const rows = await myInvites(fay)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.created_at).toBe(before)
    expect(await inviteCount(fay)).toBe(1)
  })

  it('the invite does not make the invitee a member', async () => {
    expect(await myInvites(fay)).toHaveLength(1)
    expect(await isMember(fay, boardId)).toBe(false)
  })

  it('a non-owner member cannot invite (42501), even a friend of theirs', async () => {
    await joinBoard(stranger, await boardCode(owner, boardId))
    await befriend(gus, stranger)
    expect((await invite(stranger, boardId, gus.username)).error?.code).toBe(PERMISSION_DENIED)
    expect(await myInvites(gus)).toEqual([])
  })
})

describe('invite_to_board: refusals are board_invite_invalid and change nothing', () => {
  let owner: TestUser
  let friend: TestUser
  let linkMember: TestUser
  let outgoing: TestUser
  let incoming: TestUser
  let stranger: TestUser
  let outsider: TestUser
  let boardId: string

  beforeAll(async () => {
    const s = await scene(2)
    owner = s.owner
    ;[friend, linkMember] = s.friends as [TestUser, TestUser]
    ;[outgoing, incoming, stranger, outsider] = await makeUsers(4) as [TestUser, TestUser, TestUser, TestUser]
    boardId = s.boardId
    await joinBoard(linkMember, s.code)
    // Pending only, in both directions: neither is an accepted friend.
    expect((await owner.client.rpc('send_friend_request', { p_username: outgoing.username })).error).toBeNull()
    expect((await incoming.client.rpc('send_friend_request', { p_username: owner.username })).error).toBeNull()
  }, SLOW)

  it.each([
    ['a user who is not a friend', () => stranger.username],
    ['a friend request the owner sent that is still pending', () => outgoing.username],
    ['a friend request sent to the owner that is still pending', () => incoming.username],
    ['an unknown username', () => guess()],
    ['the owner themself', () => owner.username],
    ['a friend who is already a member', () => linkMember.username],
  ])('inviting %s is board_invite_invalid', async (_n, name) => {
    expectInvalid(await invite(owner, boardId, name()))
  })

  it('none of those refusals created an invite', async () => {
    for (const u of [stranger, outgoing, incoming, linkMember]) expect(await myInvites(u)).toEqual([])
    expect(await invitableStates(owner, boardId)).toEqual([`${friend.username}:invitable`])
  })

  it('the error never echoes the username', async () => {
    const name = guess()
    const res = await invite(owner, boardId, name)
    expectInvalid(res)
    expect(JSON.stringify(res.error)).not.toContain(name)
  })

  it.each([['too short', 'ab'], ['a space inside', 'bad name'], ['punctuation', "x'; drop"], ['21 characters', 'x'.repeat(21)], ['empty', ''], ['non-ASCII', 'café_user']])(
    'a malformed username (%s) is 22023',
    async (_n, name) => {
      expect((await invite(owner, boardId, name)).error?.code).toBe(MALFORMED)
    },
  )

  it('a non-owner member and a stranger get 42501, and so does a Board that does not exist', async () => {
    expect((await invite(linkMember, boardId, friend.username)).error?.code).toBe(PERMISSION_DENIED)
    expect((await invite(outsider, boardId, friend.username)).error?.code).toBe(PERMISSION_DENIED)
    expect((await invite(owner, crypto.randomUUID(), friend.username)).error?.code).toBe(PERMISSION_DENIED)
    expect(await myInvites(friend)).toEqual([])
  })
})

describe('invite_to_board: at most 11 pending invites per Board', () => {
  it('refuses the 12th, and accepts it again once one is cancelled', async () => {
    const { owner, friends, boardId } = await scene(12)
    for (const f of friends.slice(0, 11)) expect((await invite(owner, boardId, f.username)).error).toBeNull()
    const twelfth = friends[11]!
    expectInvalid(await invite(owner, boardId, twelfth.username))
    expect(await myInvites(twelfth)).toEqual([])
    // Re-inviting one of the 11 stays idempotent at the cap.
    expect((await invite(owner, boardId, friends[0]!.username)).error).toBeNull()
    expect((await cancel(owner, boardId, friends[0]!.username)).error).toBeNull()
    expect((await invite(owner, boardId, twelfth.username)).error).toBeNull()
    expect(await myInvites(twelfth)).toHaveLength(1)
  }, SLOW)
})

describe('invite_to_board and accept_board_invite on a closed Board', () => {
  let owner: TestUser
  let fay: TestUser
  let gus: TestUser
  let boardId: string

  beforeAll(async () => {
    const s = await scene(2)
    owner = s.owner
    ;[fay, gus] = s.friends as [TestUser, TestUser]
    boardId = s.boardId
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect((await closeBoardAs(owner, boardId)).error).toBeNull()
  }, SLOW)

  it('a new invite is board_invite_invalid and the owner has nothing to invite from', async () => {
    expectInvalid(await invite(owner, boardId, gus.username))
    expect(await invitable(owner, boardId)).toEqual([])
    expect(await myInvites(gus)).toEqual([])
  })

  it('the earlier invite is hidden from the invitee and not counted', async () => {
    expect(await myInvites(fay)).toEqual([])
    expect(await inviteCount(fay)).toBe(0)
  })

  it('accepting it is board_invite_invalid and the invitee does not join', async () => {
    expectInvalid(await accept(fay, boardId))
    expect(await isMember(fay, boardId)).toBe(false)
  })
})

describe('invite_to_board and accept_board_invite once the swap started', () => {
  let owner: TestUser
  let member: TestUser
  let fay: TestUser
  let gus: TestUser
  let boardId: string
  let code: string

  beforeAll(async () => {
    ;[owner, member, fay, gus] = (await makeUsers(4)) as [TestUser, TestUser, TestUser, TestUser]
    const s = await swapScene(owner, [member])
    boardId = s.boardId
    code = s.code
    await befriend(fay, owner)
    await befriend(gus, owner)
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect((await startSwap(owner, boardId)).error).toBeNull()
  }, SLOW)

  it('a new invite is board_invite_invalid and nothing is invitable', async () => {
    expectInvalid(await invite(owner, boardId, gus.username))
    expect(await invitable(owner, boardId)).toEqual([])
  })

  it('the pending invite is hidden and cannot be accepted', async () => {
    expect(await myInvites(fay)).toEqual([])
    expect(await inviteCount(fay)).toBe(0)
    expectInvalid(await accept(fay, boardId))
    expect(await isMember(fay, boardId)).toBe(false)
  })

  it('join_board by the code still refuses with board_code_invalid', async () => {
    const res = await gus.client.rpc('join_board', boardCodeArgs(code))
    expect(res.error?.code).toBe(INVALID)
    expect(res.error?.message).toBe(BOARD_CODE_INVALID)
  })
})

describe('accept_board_invite', () => {
  let owner: TestUser
  let fay: TestUser
  let gus: TestUser
  let boardId: string

  beforeAll(async () => {
    const s = await scene(2)
    owner = s.owner
    ;[fay, gus] = s.friends as [TestUser, TestUser]
    boardId = s.boardId
  }, SLOW)

  it('without an invite is board_invite_invalid (a friend, an unknown Board)', async () => {
    expectInvalid(await accept(gus, boardId))
    expectInvalid(await accept(fay, crypto.randomUUID()))
    expect(await isMember(gus, boardId)).toBe(false)
  })

  it('a stranger cannot accept someone else\'s invite', async () => {
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expectInvalid(await accept(gus, boardId))
    expect(await myInvites(fay)).toHaveLength(1)
    expect(await isMember(gus, boardId)).toBe(false)
  })

  it('joins the invitee, removes the invite and returns the Board id', async () => {
    const res = await accept(fay, boardId)
    expect(res.error).toBeNull()
    expect(res.data).toBe(boardId)
    expect(await isMember(fay, boardId)).toBe(true)
    expect(await myInvites(fay)).toEqual([])
    expect(await inviteCount(fay)).toBe(0)
  })

  it('the new member is no longer listed as invitable, and a second accept is board_invite_invalid', async () => {
    expect(await invitableStates(owner, boardId)).toEqual([`${gus.username}:invitable`])
    expectInvalid(await accept(fay, boardId))
    expect(await memberCount(owner, boardId)).toBe(2)
  })

  it('a member cannot be invited again (board_invite_invalid)', async () => {
    expectInvalid(await invite(owner, boardId, fay.username))
  })

  it('anyone signed out gets 42501', async () => {
    expect((await anon().rpc('accept_board_invite', { p_board_id: boardId })).error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('accept_board_invite after the friendship ended', () => {
  it.each(['invitee', 'owner'] as const)('is board_invite_invalid when the %s unfriended and nothing changes', async (who) => {
    const { owner, friends, boardId } = await scene(1)
    const fay = friends[0]!
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    const actor = who === 'invitee' ? fay : owner
    const other = who === 'invitee' ? owner : fay
    expect((await actor.client.rpc('remove_friend', { p_username: other.username })).error).toBeNull()
    expectInvalid(await accept(fay, boardId))
    expect(await isMember(fay, boardId)).toBe(false)
    expect(await myInvites(fay)).toEqual([])
  }, SLOW)
})

// Stale state the RPCs cannot create: admin() writes it for SETUP only; every assertion is a real user's anon-key call.
// remove_friend deletes the invites with the friendship, so these guards are otherwise unreachable.
describe('stale invite rows: the friendship and creator guards hold on their own', () => {
  it('a friendship row deleted while the invite stays hides it, counts 0, refuses accept, and the invite comes back with the friendship', async () => {
    const { owner, friends, boardId } = await scene(1)
    const fay = friends[0]!
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect(await myInvites(fay)).toHaveLength(1) // positive twin: visible while the friendship exists
    expect(await inviteCount(fay)).toBe(1)

    const [low, high] = owner.id < fay.id ? [owner.id, fay.id] : [fay.id, owner.id]
    expect((await admin().from('friendships').delete().eq('user_low', low).eq('user_high', high)).error).toBeNull()

    expect(await myInvites(fay)).toEqual([])
    expect(await inviteCount(fay)).toBe(0)
    expectInvalid(await accept(fay, boardId))
    expect(await isMember(fay, boardId)).toBe(false)

    // Hidden, not deleted: the same friendship again shows the same invite.
    await befriend(fay, owner)
    expect(await myInvites(fay)).toHaveLength(1)
  }, SLOW)

  it('an invite whose inviter is a friend of the invitee but not the Board creator is hidden, uncounted and refused', async () => {
    const { owner, friends, boardId } = await scene(1)
    const fay = friends[0]!
    const [xena] = await makeUsers(1)
    await befriend(xena!, fay) // are_friends(inviter, invitee) holds; only the creator guard can refuse
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect(await myInvites(fay)).toHaveLength(1) // positive twin: the genuine invite from the creator is visible
    expect((await admin().from('board_invites').delete().eq('board_id', boardId).eq('invitee_id', fay.id)).error).toBeNull()
    expect((await admin().from('board_invites').insert({ board_id: boardId, invitee_id: fay.id, inviter_id: xena!.id })).error).toBeNull()

    expect(await myInvites(fay)).toEqual([])
    expect(await inviteCount(fay)).toBe(0)
    expectInvalid(await accept(fay, boardId))
    expect(await isMember(fay, boardId)).toBe(false)
  }, SLOW)
})

describe('accept_board_invite on a full Board', () => {
  it('is board_invite_invalid at 12 members, changes nothing, and join_board refuses a 13th as before', async () => {
    const { owner, friends, boardId, code } = await scene(1)
    const fay = friends[0]!
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    for (const m of await makeUsers(11)) await joinBoard(m, code)
    expect(await memberCount(owner, boardId)).toBe(12)

    expectInvalid(await accept(fay, boardId))
    expect(await isMember(fay, boardId)).toBe(false)
    expect(await memberCount(owner, boardId)).toBe(12)

    const thirteenth = await makeUser()
    const res = await thirteenth.client.rpc('join_board', boardCodeArgs(code))
    expect(res.error?.code).toBe(INVALID)
    expect(res.error?.message).toBe(BOARD_CODE_INVALID)
  }, SLOW)
})

describe('decline_board_invite', () => {
  let owner: TestUser
  let fay: TestUser
  let gus: TestUser
  let boardId: string

  beforeAll(async () => {
    const s = await scene(2)
    owner = s.owner
    ;[fay, gus] = s.friends as [TestUser, TestUser]
    boardId = s.boardId
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
  }, SLOW)

  it('someone who was not invited declining changes nothing (no-op success)', async () => {
    expect((await decline(gus, boardId)).error).toBeNull()
    expect(await myInvites(fay)).toHaveLength(1)
  })

  it('deletes the invitee\'s invite; the owner sees them as invitable again; they are not a member', async () => {
    expect((await decline(fay, boardId)).error).toBeNull()
    expect(await myInvites(fay)).toEqual([])
    expect(await inviteCount(fay)).toBe(0)
    expect(await invitableStates(owner, boardId)).toContain(`${fay.username}:invitable`)
    expect(await isMember(fay, boardId)).toBe(false)
  })

  it('with no row, or on a Board that does not exist, is a no-op success', async () => {
    expect((await decline(fay, boardId)).error).toBeNull()
    expect((await decline(fay, crypto.randomUUID())).error).toBeNull()
  })

  it('after a decline the invitee cannot accept, and the owner can invite again', async () => {
    expectInvalid(await accept(fay, boardId))
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect(await myInvites(fay)).toHaveLength(1)
  })

  it('anyone signed out gets 42501', async () => {
    expect((await anon().rpc('decline_board_invite', { p_board_id: boardId })).error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('cancel_board_invite', () => {
  let owner: TestUser
  let fay: TestUser
  let member: TestUser
  let stranger: TestUser
  let boardId: string

  beforeAll(async () => {
    const s = await scene(2)
    owner = s.owner
    ;[fay, member] = s.friends as [TestUser, TestUser]
    stranger = await makeUser()
    boardId = s.boardId
    await joinBoard(member, s.code)
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
  }, SLOW)

  it('a non-owner member, the invitee and a stranger get 42501 and the invite stays', async () => {
    for (const u of [member, fay, stranger]) expect((await cancel(u, boardId, fay.username)).error?.code).toBe(PERMISSION_DENIED)
    expect(await myInvites(fay)).toHaveLength(1)
  })

  it('a Board that does not exist is 42501; a malformed username is 22023', async () => {
    expect((await cancel(owner, crypto.randomUUID(), fay.username)).error?.code).toBe(PERMISSION_DENIED)
    expect((await cancel(owner, boardId, 'x y')).error?.code).toBe(MALFORMED)
  })

  it('the owner deletes the invite; the friend is invitable again and the invitee sees nothing', async () => {
    expect((await cancel(owner, boardId, fay.username)).error).toBeNull()
    expect(await myInvites(fay)).toEqual([])
    expect(await invitableStates(owner, boardId)).toContain(`${fay.username}:invitable`)
    expectInvalid(await accept(fay, boardId))
  })

  it('with no row or an unknown username is a no-op success', async () => {
    expect((await cancel(owner, boardId, fay.username)).error).toBeNull()
    expect((await cancel(owner, boardId, guess())).error).toBeNull()
  })

  it('anyone signed out gets 42501', async () => {
    expect((await anon().rpc('cancel_board_invite', { p_board_id: boardId, p_username: fay.username })).error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('a member the owner removed can be invited again (G7)', () => {
  it('invites, joins, is removed, is invited again and accepts', async () => {
    const { owner, friends, boardId } = await scene(1)
    const fay = friends[0]!
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect((await accept(fay, boardId)).error).toBeNull()
    await removeMember(owner, boardId, fay.id)
    expect(await isMember(fay, boardId)).toBe(false)

    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect(await myInvites(fay)).toHaveLength(1)
    expect((await accept(fay, boardId)).data).toBe(boardId)
    expect(await isMember(fay, boardId)).toBe(true)
  }, SLOW)
})

describe('joining by the invite link deletes a pending invite', () => {
  it('the invitee joins with the code; the invite is gone for good', async () => {
    const { owner, friends, boardId, code } = await scene(1)
    const fay = friends[0]!
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    await joinBoard(fay, code)
    expect(await isMember(fay, boardId)).toBe(true)
    expect(await myInvites(fay)).toEqual([])
    expect(await inviteCount(fay)).toBe(0)

    // The row is deleted, not merely hidden: after the owner removes the member the friend is `invitable`, not `invited`.
    await removeMember(owner, boardId, fay.id)
    expect(await invitableStates(owner, boardId)).toEqual([`${fay.username}:invitable`])
    expect(await myInvites(fay)).toEqual([])
  }, SLOW)
})

describe('remove_friend and board invites', () => {
  it.each(['requester', 'addressee'] as const)(
    'when the %s removes an accepted friend, invites between the two go in both directions; others stay',
    async (who) => {
      const [a, b, c] = await makeUsers(3) as [TestUser, TestUser, TestUser]
      await befriend(a, b)
      await befriend(c, a)
      const boardA = await createBoard(a, PLAIN)
      const boardB = await createBoard(b, PLAIN)
      expect((await invite(a, boardA, b.username)).error).toBeNull()
      expect((await invite(b, boardB, a.username)).error).toBeNull()
      expect((await invite(a, boardA, c.username)).error).toBeNull()
      expect(await myInvites(a)).toHaveLength(1)
      expect(await myInvites(b)).toHaveLength(1)

      const actor = who === 'requester' ? a : b
      const other = who === 'requester' ? b : a
      expect((await actor.client.rpc('remove_friend', { p_username: other.username })).error).toBeNull()

      expect(await myInvites(a)).toEqual([])
      expect(await myInvites(b)).toEqual([])
      expect(await inviteCount(a)).toBe(0)
      expect(await inviteCount(b)).toBe(0)
      expect(await myInvites(c)).toHaveLength(1) // the unrelated friend's invite stays

      // The rows are deleted, not hidden: befriending again does not bring them back.
      await befriend(b, a)
      expect(await myInvites(a)).toEqual([])
      expect(await myInvites(b)).toEqual([])
    },
    SLOW,
  )

  it('removing a friend does not remove them from a Board they already joined', async () => {
    const { owner, friends, boardId } = await scene(1)
    const fay = friends[0]!
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect((await accept(fay, boardId)).error).toBeNull()
    expect((await owner.client.rpc('remove_friend', { p_username: fay.username })).error).toBeNull()
    expect(await isMember(fay, boardId)).toBe(true)
  }, SLOW)

  it('withdrawing a pending friend request still works as in F1 and leaves unrelated invites alone', async () => {
    const { owner, friends, boardId } = await scene(1)
    const fay = friends[0]!
    const [pending] = await makeUsers(1)
    expect((await invite(owner, boardId, fay.username)).error).toBeNull()
    expect((await owner.client.rpc('send_friend_request', { p_username: pending!.username })).error).toBeNull()
    expect((await owner.client.rpc('remove_friend', { p_username: pending!.username })).error).toBeNull()
    const { data } = await owner.client.rpc('my_friends')
    expect((data as { username: string }[]).map((r) => r.username)).toEqual([fay.username])
    expect(await myInvites(fay)).toHaveLength(1)
  }, SLOW)
})

describe('join_board (regression: unchanged behaviour after the shared helper)', () => {
  it('a wrong code and a closed Board both raise board_code_invalid; a member rejoining is ok', async () => {
    const { owner, boardId, code } = await scene(0)
    const [joiner, late] = await makeUsers(2) as [TestUser, TestUser]
    const wrong = await joiner.client.rpc('join_board', boardCodeArgs('0'.repeat(20)))
    expect(wrong.error?.code).toBe(INVALID)
    expect(wrong.error?.message).toBe(BOARD_CODE_INVALID)

    expect((await joiner.client.rpc('join_board', boardCodeArgs(code))).data).toBe(boardId)
    expect((await joiner.client.rpc('join_board', boardCodeArgs(code))).data).toBe(boardId)

    expect((await closeBoardAs(owner, boardId)).error).toBeNull()
    const closed = await late.client.rpc('join_board', boardCodeArgs(code))
    expect(closed.error?.code).toBe(INVALID)
    expect(closed.error?.message).toBe(BOARD_CODE_INVALID)
  }, SLOW)
})

describe('signed-out clients cannot call any invite RPC', () => {
  const id = '00000000-0000-4000-8000-000000000001'
  it.each([
    ['invite_to_board', { p_board_id: id, p_username: 'ben_test' }],
    ['accept_board_invite', { p_board_id: id }],
    ['decline_board_invite', { p_board_id: id }],
    ['cancel_board_invite', { p_board_id: id, p_username: 'ben_test' }],
    ['board_invitable_friends', { p_board_id: id }],
    ['my_board_invites', {}],
    ['pending_board_invite_count', {}],
  ])('%s is 42501', async (fn, args) => {
    expect((await anon().rpc(fn, args)).error?.code).toBe(PERMISSION_DENIED)
  })
})
