import { beforeAll, describe, expect, it } from 'vitest'
import { boardEl, postShot } from './board-shots-fixtures'
import { accept, cancel, decline, invite, makeUsers, scene } from './board-invites-fixtures'
import { boardCode, createBoard, joinBoard, removeMember } from './boards-fixtures'
import { admin, makeUser, type TestUser } from './helpers'
import {
  removeFriend, respondOk, rowsFor, rowsOfActor, sendExpect, sendRequest, SLOW, undoDecline, myNotifications,
} from './notifications-fixtures'
import { ownShot } from './shots-fixtures'

// Red first (N1): before the migration there is no notifications table, so every rowsFor() read errors (PGRST205) and
// every test fails, the "creates nothing" ones included (they cannot pass vacuously). Contract (Blueprint 261019b N1,
// ADR 0041, DL-0052, DL-0058): AFTER triggers on friendships, board_invites and shot_links write one notifications row
// per event for the right recipient through private.raise_notification, actor_id = auth.uid() of the acting session
// (a null uid, e.g. service role, raises nothing; recipient = actor is skipped); AFTER UPDATE/DELETE cleanup triggers
// delete rows that refer to a friendship, invite or Board membership that no longer exists; board_shot rows carry
// push_due per the 30-minute rule. Rows are read back with admin() (state, not access); events run as real users.

const two = async () => (await makeUsers(2)) as [TestUser, TestUser]
const kinds = async (u: TestUser) => (await rowsFor(u)).map((r) => r.kind)

describe('friend_request: a new request, and a request that starts again', () => {
  it('a new request raises one friend_request for the addressee only, naming the requester', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    const rows = await rowsFor(b)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'friend_request', actor_id: a.id, board_id: null, push_due: true, pushed_at: null, read_at: null })
    expect(await rowsFor(a)).toEqual([])
    expect(await myNotifications(b)).toEqual([expect.objectContaining({ kind: 'friend_request', actor_name: a.username })])
  }, SLOW)

  it('a repeat from the requester (already_requested) raises nothing more', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    await sendExpect(a, b, 'already_requested')
    expect(await rowsFor(b)).toHaveLength(1)
    expect(await rowsFor(a)).toEqual([])
  }, SLOW)

  it('a withdrawn pending request deletes the row, and asking again raises a fresh one', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    const first = (await rowsFor(b))[0]!.id
    expect((await removeFriend(a, b)).error).toBeNull()
    expect(await rowsFor(b)).toEqual([])
    await sendExpect(a, b, 'sent')
    const again = await rowsFor(b)
    expect(again).toHaveLength(1)
    expect(again[0]!.id).not.toBe(first)
    expect(await rowsFor(a)).toEqual([])
  }, SLOW)

  it('after a decline and a withdraw, the decliner asking on the withdrawn row raises a friend_request for the original requester (requester changes)', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    await respondOk(b, a, false)
    expect((await removeFriend(a, b)).error).toBeNull() // withdraws the declined request: an UPDATE of withdrawn
    await sendExpect(b, a, 'sent') // the decliner's own fresh pending request, on the same row
    const rows = await rowsFor(a)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'friend_request', actor_id: b.id, push_due: true })
    expect(await rowsFor(b)).toEqual([])
  }, SLOW)
})

describe('friend_accepted: through respond_friend_request and through send_friend_request', () => {
  it('respond_friend_request(accept) raises one friend_accepted for the requester, actor = the accepter', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    await respondOk(b, a, true)
    const rows = await rowsFor(a)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'friend_accepted', actor_id: b.id, board_id: null, push_due: true })
    expect(await kinds(b)).not.toContain('friend_accepted')
  }, SLOW)

  it('a mutual request (send_friend_request answers accepted) raises one friend_accepted for the first requester only', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    await sendExpect(b, a, 'accepted')
    const rows = await rowsFor(a, 'friend_accepted')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: b.id, push_due: true })
    expect(await rowsFor(b, 'friend_accepted')).toEqual([])
  }, SLOW)

  it('the decliner sending to the requester (declined to accepted) raises a friend_accepted for the requester', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    await respondOk(b, a, false)
    expect(await rowsFor(a)).toEqual([]) // the decline itself is silent
    await sendExpect(b, a, 'accepted')
    const rows = await rowsFor(a)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'friend_accepted', actor_id: b.id })
  }, SLOW)

  it('an accept that fails (the requester answering their own request) raises nothing', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    expect((await a.client.rpc('respond_friend_request', { p_username: b.username, p_accept: true })).error?.code).toBe('P0001')
    expect(await rowsFor(a)).toEqual([])
    expect(await rowsFor(b)).toHaveLength(1)
  }, SLOW)
})

describe('friend events that stay silent (DL-0052)', () => {
  it('a decline raises nothing for the requester and nothing new for the decliner', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    const before = (await rowsFor(b)).length
    await respondOk(b, a, false)
    expect(await rowsFor(a)).toEqual([])
    expect(await rowsFor(b)).toHaveLength(before)
    await sendExpect(a, b, 'already_requested') // the requester's repeat on a declined row
    expect(await rowsFor(a)).toEqual([])
    expect(await rowsFor(b)).toHaveLength(before)
  }, SLOW)

  it('undo_decline raises nothing for either side (the request is incoming again)', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    await respondOk(b, a, false)
    const before = (await rowsFor(b)).length
    expect((await undoDecline(b, a)).error).toBeNull()
    expect(await rowsFor(a)).toEqual([])
    expect(await rowsFor(b)).toHaveLength(before)
  }, SLOW)

  it('withdrawing a declined request deletes the pair\'s friend rows and raises nothing', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    expect(await rowsFor(b)).toHaveLength(1)
    await respondOk(b, a, false)
    expect((await removeFriend(a, b)).error).toBeNull() // UPDATE withdrawn = true
    expect(await rowsFor(b)).toEqual([])
    expect(await rowsFor(a)).toEqual([])
  }, SLOW)

  it('a withdrawn resend that keeps the request declined raises nothing for the decliner', async () => {
    const [a, b] = await two()
    await sendExpect(a, b, 'sent')
    await respondOk(b, a, false)
    expect((await removeFriend(a, b)).error).toBeNull()
    await sendExpect(a, b, 'sent') // looks new to the requester, the decliner still sees declined
    expect(await rowsFor(b)).toEqual([])
    expect(await rowsFor(a)).toEqual([])
  }, SLOW)

  it('removing a friend deletes both members\' friend rows for that pair only and raises nothing', async () => {
    const [a, b, c] = (await makeUsers(3)) as [TestUser, TestUser, TestUser]
    await sendExpect(a, b, 'sent')
    await respondOk(b, a, true) // b: friend_request from a; a: friend_accepted from b
    await sendExpect(c, b, 'sent') // b: a second friend_request, from c
    expect(await rowsFor(a, 'friend_accepted')).toHaveLength(1)
    expect(await rowsFor(b, 'friend_request')).toHaveLength(2)
    expect((await removeFriend(b, a)).error).toBeNull()
    expect(await rowsFor(a)).toEqual([])
    const left = await rowsFor(b)
    expect(left.map((r) => [r.kind, r.actor_id])).toEqual([['friend_request', c.id]])
  }, SLOW)

  it('a refused send (self, unknown username) raises nothing', async () => {
    const a = await makeUser()
    await sendExpect(a, a, 'self')
    expect((await sendRequest(a, { ...a, username: 'nobody_zz_9' })).error).toBeNull()
    expect(await rowsFor(a)).toEqual([])
  }, SLOW)
})

describe('board_invite', () => {
  it('invite_to_board raises one board_invite for the invitee, actor = the Board creator, naming the Board', async () => {
    const { owner, friends, boardId } = await scene(2)
    const [f1, f2] = friends as [TestUser, TestUser]
    expect((await invite(owner, boardId, f1.username)).error).toBeNull()
    const rows = await rowsFor(f1, 'board_invite')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: owner.id, board_id: boardId, push_due: true, read_at: null })
    expect(await rowsFor(owner, 'board_invite')).toEqual([])
    expect(await rowsFor(f2, 'board_invite')).toEqual([])
    expect(await myNotifications(f1)).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'board_invite', target_path: '/boards' })]),
    )
  }, SLOW)

  it('inviting the same friend again (a no-op) raises nothing more', async () => {
    const { owner, friends, boardId } = await scene(1)
    const [f1] = friends as [TestUser]
    expect((await invite(owner, boardId, f1.username)).error).toBeNull()
    expect((await invite(owner, boardId, f1.username)).error).toBeNull()
    expect(await rowsFor(f1, 'board_invite')).toHaveLength(1)
  }, SLOW)

  it('cancelling the invite deletes its row and raises nothing for the creator', async () => {
    const { owner, friends, boardId } = await scene(1)
    const [f1] = friends as [TestUser]
    expect((await invite(owner, boardId, f1.username)).error).toBeNull()
    expect((await cancel(owner, boardId, f1.username)).error).toBeNull()
    expect(await rowsFor(f1, 'board_invite')).toEqual([])
    expect(await rowsFor(owner, 'board_invite')).toEqual([])
  }, SLOW)

  it('the invitee declining deletes the row and raises nothing for the creator', async () => {
    const { owner, friends, boardId } = await scene(1)
    const [f1] = friends as [TestUser]
    expect((await invite(owner, boardId, f1.username)).error).toBeNull()
    expect(await rowsFor(f1, 'board_invite')).toHaveLength(1)
    expect((await decline(f1, boardId)).error).toBeNull()
    expect(await rowsFor(f1, 'board_invite')).toEqual([])
    expect(await rowsFor(owner, 'board_invite')).toEqual([])
  }, SLOW)

  it('removing the friend deletes the pending invite and with it its row', async () => {
    const { owner, friends, boardId } = await scene(1)
    const [f1] = friends as [TestUser]
    expect((await invite(owner, boardId, f1.username)).error).toBeNull()
    expect(await rowsFor(f1, 'board_invite')).toHaveLength(1)
    expect((await removeFriend(owner, f1)).error).toBeNull()
    expect(await rowsFor(f1, 'board_invite')).toEqual([])
  }, SLOW)

  it('an invite that is refused (a non-friend) raises nothing', async () => {
    const { owner, boardId } = await scene(0)
    const stranger = await makeUser()
    expect((await invite(owner, boardId, stranger.username)).error?.code).toBe('P0001')
    expect(await rowsFor(stranger)).toEqual([])
  }, SLOW)

  it('accepting the invite raises nothing for the creator', async () => {
    const { owner, friends, boardId } = await scene(1)
    const [f1] = friends as [TestUser]
    expect((await invite(owner, boardId, f1.username)).error).toBeNull()
    expect((await accept(f1, boardId)).error).toBeNull()
    expect(await rowsFor(owner, 'board_invite')).toEqual([])
    expect(await rowsFor(owner, 'board_shot')).toEqual([])
  }, SLOW)
})

describe('board_shot: every other current member, through create_shot and through a direct shot_links insert', () => {
  let owner: TestUser
  let m1: TestUser // poster
  let m2: TestUser
  let board: string
  let code: string

  beforeAll(async () => {
    ;[owner, m1, m2] = (await makeUsers(3)) as [TestUser, TestUser, TestUser]
    board = await createBoard(owner)
    code = await boardCode(owner, board)
    await joinBoard(m1, code)
    await joinBoard(m2, code)
  }, SLOW)

  it('create_shot to the Board raises one board_shot for each other member, actor = the poster, and none for the poster', async () => {
    await postShot(m1, [boardEl(board)])
    for (const u of [owner, m2]) {
      const rows = await rowsFor(u, 'board_shot')
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ actor_id: m1.id, board_id: board, push_due: true, read_at: null, pushed_at: null })
    }
    expect(await rowsFor(m1)).toEqual([])
    expect(await rowsOfActor(m1)).toHaveLength(2)
  }, SLOW)

  it('a direct shot_links insert by the Shot owner raises the same rows (the owner this time, as poster)', async () => {
    const shot = await ownShot(owner)
    expect((await owner.client.from('shot_links').insert({ shot_id: shot, board_id: board })).error).toBeNull()
    for (const u of [m1, m2]) {
      const rows = await rowsFor(u, 'board_shot')
      expect(rows.filter((r) => r.actor_id === owner.id)).toHaveLength(1)
    }
    expect((await rowsFor(owner, 'board_shot')).filter((r) => r.actor_id === owner.id)).toEqual([])
  }, SLOW)

  it('recipients see it in my_notifications with the poster\'s name and the Board path', async () => {
    expect(await myNotifications(m2)).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'board_shot', actor_name: m1.username, target_path: `/boards/${board}` })]),
    )
  })

  it('a Shot linked to an assignment only raises nothing', async () => {
    const before = (await rowsFor(owner)).length
    const shot = await ownShot(m1)
    expect((await m1.client.from('shot_links').insert({ shot_id: shot, assignment_slug: 'c/light-and-shadow', techniques: [] })).error).toBeNull()
    expect(await rowsFor(owner)).toHaveLength(before)
  }, SLOW)

  it('a Shot linked to two Boards raises one row per Board for each member of that Board', async () => {
    const other = await createBoard(m1)
    await joinBoard(m2, await boardCode(m1, other))
    const beforeOwner = (await rowsFor(owner, 'board_shot')).length
    const beforeM2 = (await rowsFor(m2, 'board_shot')).length
    await postShot(m1, [boardEl(board), boardEl(other)])
    expect(await rowsFor(owner, 'board_shot')).toHaveLength(beforeOwner + 1) // not in `other`
    const m2Rows = await rowsFor(m2, 'board_shot')
    expect(m2Rows).toHaveLength(beforeM2 + 2)
    expect(m2Rows.filter((r) => r.board_id === other)).toHaveLength(1)
  }, SLOW)

  it('a null uid (the service role linking a Shot) raises nothing, while the same link by the member does', async () => {
    const shot = await ownShot(m1)
    const before = (await rowsFor(owner, 'board_shot')).length
    expect((await admin().from('shot_links').insert({ shot_id: shot, board_id: board })).error).toBeNull()
    expect(await rowsFor(owner, 'board_shot')).toHaveLength(before)
    const second = await ownShot(m1)
    expect((await m1.client.from('shot_links').insert({ shot_id: second, board_id: board })).error).toBeNull()
    expect(await rowsFor(owner, 'board_shot')).toHaveLength(before + 1)
  }, SLOW)

  it('a late joiner gets no row for earlier Shots, only for later ones', async () => {
    const late = await makeUser()
    await joinBoard(late, code)
    expect(await rowsFor(late)).toEqual([])
    await postShot(m2, [boardEl(board)])
    const rows = await rowsFor(late, 'board_shot')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: m2.id, board_id: board })
  }, SLOW)

  it('a member the creator removed gets no row for later Shots, the others still do', async () => {
    const gone = await makeUser()
    await joinBoard(gone, code)
    await removeMember(owner, board, gone.id)
    const before = (await rowsFor(m2, 'board_shot')).length
    await postShot(m1, [boardEl(board)])
    expect(await rowsFor(gone)).toEqual([])
    expect(await rowsFor(m2, 'board_shot')).toHaveLength(before + 1)
  }, SLOW)
})

describe('board_shot batching: push_due (DL-0058)', () => {
  let owner: TestUser
  let p1: TestUser
  let p2: TestUser
  let board: string
  const dueOf = async (u: TestUser, boardId: string) => (await rowsFor(u, 'board_shot')).filter((r) => r.board_id === boardId).map((r) => r.push_due)
  const age = async (id: string, minutes: number) =>
    expect((await admin().from('notifications').update({ created_at: new Date(Date.now() - minutes * 60_000).toISOString() }).eq('id', id)).error).toBeNull()

  beforeAll(async () => {
    ;[owner, p1, p2] = (await makeUsers(3)) as [TestUser, TestUser, TestUser]
    board = await createBoard(owner)
    const code = await boardCode(owner, board)
    await joinBoard(p1, code)
    await joinBoard(p2, code)
  }, SLOW)

  it('the first Shot is push_due, a second and a third within 30 minutes (from anyone) are not', async () => {
    await postShot(p1, [boardEl(board)])
    expect(await dueOf(owner, board)).toEqual([true])
    await postShot(p2, [boardEl(board)])
    expect(await dueOf(owner, board)).toEqual([true, false])
    await postShot(p1, [boardEl(board)])
    expect(await dueOf(owner, board)).toEqual([true, false, false])
  }, SLOW)

  it('is counted per recipient: p2 had no earlier row, so p1\'s Shot was push_due for p2', async () => {
    expect((await dueOf(p2, board))[0]).toBe(true)
    expect(await dueOf(p1, board)).toEqual([true]) // p1 only received p2's Shot
  })

  it('another Board is batched on its own: the first Shot there is push_due', async () => {
    const other = await createBoard(owner)
    await joinBoard(p1, await boardCode(owner, other))
    await postShot(p1, [boardEl(other)])
    expect(await dueOf(owner, other)).toEqual([true])
  }, SLOW)

  it('an earlier push_due row 29 minutes old still batches, even once it was pushed', async () => {
    const first = (await rowsFor(owner, 'board_shot')).find((r) => r.board_id === board && r.push_due)!
    await age(first.id, 29)
    expect((await admin().from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', first.id)).error).toBeNull()
    await postShot(p1, [boardEl(board)])
    expect((await dueOf(owner, board)).at(-1)).toBe(false)
  }, SLOW)

  it('after 30 minutes the next Shot is push_due again; rows that were not due do not extend the window', async () => {
    const first = (await rowsFor(owner, 'board_shot')).find((r) => r.board_id === board && r.push_due)!
    await age(first.id, 31) // the recent push_due = false rows remain inside the window
    await postShot(p2, [boardEl(board)])
    expect((await dueOf(owner, board)).at(-1)).toBe(true)
    await postShot(p2, [boardEl(board)])
    expect((await dueOf(owner, board)).at(-1)).toBe(false)
  }, SLOW)
})

describe('leaving a Board deletes the Board rows that name the leaver', () => {
  it('removes rows where the leaver is the recipient or the actor, on that Board only', async () => {
    const [owner, m1, leaver] = (await makeUsers(3)) as [TestUser, TestUser, TestUser]
    const board = await createBoard(owner)
    const other = await createBoard(owner)
    const code = await boardCode(owner, board)
    await joinBoard(m1, code)
    await joinBoard(leaver, code)
    await joinBoard(leaver, await boardCode(owner, other))
    await postShot(m1, [boardEl(board)]) // leaver is a recipient
    await postShot(leaver, [boardEl(board)]) // leaver is the actor, for owner and m1
    await postShot(owner, [boardEl(other)]) // leaver is a recipient on another Board
    expect(await rowsFor(leaver, 'board_shot')).toHaveLength(2)
    expect((await rowsFor(owner, 'board_shot')).filter((r) => r.actor_id === leaver.id)).toHaveLength(1)
    expect((await rowsFor(m1, 'board_shot')).filter((r) => r.actor_id === leaver.id)).toHaveLength(1)

    await removeMember(leaver, board, leaver.id) // leaves
    expect((await rowsFor(leaver, 'board_shot')).map((r) => r.board_id)).toEqual([other])
    expect((await rowsFor(owner, 'board_shot')).filter((r) => r.board_id === board)).toHaveLength(1) // m1's, not the leaver's
    expect((await rowsFor(owner, 'board_shot')).filter((r) => r.actor_id === leaver.id)).toEqual([])
    expect((await rowsFor(m1, 'board_shot')).filter((r) => r.actor_id === leaver.id)).toEqual([])
    expect((await rowsFor(m1, 'board_shot'))).toEqual([]) // m1 only ever got the leaver's Shot
  }, SLOW)

  it('a member the creator removes loses their rows the same way', async () => {
    const [owner, m1] = await two()
    const board = await createBoard(owner)
    await joinBoard(m1, await boardCode(owner, board))
    await postShot(owner, [boardEl(board)])
    await postShot(m1, [boardEl(board)])
    expect(await rowsFor(m1, 'board_shot')).toHaveLength(1)
    expect(await rowsFor(owner, 'board_shot')).toHaveLength(1)
    await removeMember(owner, board, m1.id)
    expect(await rowsFor(m1, 'board_shot')).toEqual([])
    expect(await rowsFor(owner, 'board_shot')).toEqual([])
  }, SLOW)
})
