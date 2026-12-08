import { beforeAll, describe, expect, it } from 'vitest'
import { boardEl, postShot } from './board-shots-fixtures'
import { invite, scene } from './board-invites-fixtures'
import { boardCode, createBoard, joinBoard, removeMember } from './boards-fixtures'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { myNotifications, PERMISSION_DENIED, rowsFor, SLOW } from './notifications-fixtures'

// N1 round 1 rework (CR-M1, CR-M2, SA-M2/SA-M3). Characterisation vs red is stated per describe: against the first
// migration (20261019141057) the my_notifications and mute tests already hold and PIN behaviour; the unlink, relink and
// Shot-delete tests are red until a board_shot row can be tied to its Shot (the migration needs a shot reference on
// notifications, e.g. shot_id uuid null references shots on delete cascade, plus an AFTER DELETE trigger on shot_links
// that deletes the row for that Shot and Board). admin() arranges and reads state back only.

const boardName = async (id: string) => {
  const { data, error } = await admin().from('boards').select('name').eq('id', id).single()
  expect(error).toBeNull()
  return (data as { name: string }).name
}

describe('my_notifications: board_name and the A member fallback (pins CR-M1)', () => {
  it('board_name is the Board\'s name for board_invite and board_shot, and null for both friend kinds', async () => {
    const { owner, friends, boardId } = await scene(1)
    const [f] = friends as [TestUser]
    const name = await boardName(boardId)
    expect((await invite(owner, boardId, f.username)).error).toBeNull()
    const forF = await myNotifications(f) // read before accepting: joining consumes the invite and its row
    await joinBoard(f, await boardCode(owner, boardId))
    expect(forF.find((r) => r.kind === 'board_invite')?.board_name).toBe(name)
    expect(forF.find((r) => r.kind === 'friend_accepted')?.board_name).toBeNull()
    // owner: friend_request rows (befriend: the friend sent, the owner accepted) and a board_shot from f
    await postShot(f, [boardEl(boardId)])
    const forOwner = await myNotifications(owner)
    expect(forOwner.find((r) => r.kind === 'board_shot')?.board_name).toBe(name)
    expect(forOwner.find((r) => r.kind === 'friend_request')?.board_name).toBeNull()
  }, SLOW)

  it('an actor with no Display name and no users.invalid email shows as "A member", never an address', async () => {
    const recipient = await makeUser()
    const email = `real_${crypto.randomUUID().slice(0, 8)}@example.test`
    const password = `pw-${crypto.randomUUID()}`
    const created = await admin().auth.admin.createUser({ email, password, email_confirm: true })
    expect(created.error).toBeNull()
    const actor: TestUser = { id: created.data.user!.id, username: 'unused', client: anon() }
    expect((await actor.client.auth.signInWithPassword({ email, password })).error).toBeNull()
    expect((await actor.client.rpc('send_friend_request', { p_username: recipient.username })).data).toBe('sent')
    const rows = await myNotifications(recipient)
    expect(rows).toEqual([expect.objectContaining({ kind: 'friend_request', actor_name: 'A member' })])
    expect(JSON.stringify(rows)).not.toContain(email.split('@')[0])
  }, SLOW)
})

describe('notification_board_mutes: only a member mutes (pins CR-M2 / SA-M3)', () => {
  let a: TestUser // Board creator and member
  let c: TestUser // not a member
  let board: string

  beforeAll(async () => {
    ;[a, c] = await Promise.all([makeUser(), makeUser()])
    board = await createBoard(a)
  }, SLOW)

  const stored = async (u: TestUser) =>
    (await admin().from('notification_board_mutes').select('board_id').eq('user_id', u.id)).data ?? []

  it('a member mutes (positive twin)', async () => {
    expect((await a.client.from('notification_board_mutes').insert({ user_id: a.id, board_id: board })).error).toBeNull()
    expect(await stored(a)).toHaveLength(1)
  })

  it('a non-member muting an existing Board is refused with 42501 and nothing is stored', async () => {
    const res = await c.client.from('notification_board_mutes').insert({ user_id: c.id, board_id: board })
    expect(res.error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(c)).toEqual([])
  })

  it('muting a Board id that does not exist is 42501 too (not 23503), so it is no existence oracle', async () => {
    const real = (await c.client.from('notification_board_mutes').insert({ user_id: c.id, board_id: board })).error?.code
    const fake = (await c.client.from('notification_board_mutes').insert({ user_id: c.id, board_id: crypto.randomUUID() })).error?.code
    expect(fake).toBe(PERMISSION_DENIED)
    expect(fake).toBe(real)
    expect(await stored(c)).toEqual([])
  })
})

describe('board_shot rows follow the Shot\'s Board link (SA-M2)', () => {
  let owner: TestUser
  let p: TestUser // poster
  let board: string
  let s1: string
  let s2: string
  const ownerRows = async () => rowsFor(owner, 'board_shot')

  beforeAll(async () => {
    ;[owner, p] = await Promise.all([makeUser(), makeUser()])
    board = await createBoard(owner)
    await joinBoard(p, await boardCode(owner, board))
    s1 = await postShot(p, [boardEl(board)])
    s2 = await postShot(p, [boardEl(board)])
    expect(await ownerRows()).toHaveLength(2) // positive twin
  }, SLOW)

  it('unlinking one Shot deletes only its row; relinking it leaves exactly one row per Shot (no duplicates)', async () => {
    expect((await p.client.from('shot_links').delete().eq('shot_id', s1).eq('board_id', board)).error).toBeNull()
    expect(await ownerRows()).toHaveLength(1) // s2's row stays
    expect((await p.client.from('shot_links').insert({ shot_id: s1, board_id: board })).error).toBeNull()
    expect(await ownerRows()).toHaveLength(2)
  }, SLOW)

  it('unlinking a Shot leaves the poster with no row of their own and the other Board links untouched', async () => {
    const other = await createBoard(p)
    await joinBoard(owner, await boardCode(p, other))
    const s3 = await postShot(p, [boardEl(board), boardEl(other)])
    expect(await ownerRows()).toHaveLength(4) // s1, s2, s3 in board; s3 in other
    expect((await p.client.from('shot_links').delete().eq('shot_id', s3).eq('board_id', other)).error).toBeNull()
    const left = await ownerRows()
    expect(left).toHaveLength(3)
    expect(left.filter((r) => r.board_id === other)).toEqual([])
    expect(await rowsFor(p)).toEqual([])
  }, SLOW)

  it('deleting a Shot removes its board_shot rows', async () => {
    const before = (await ownerRows()).length
    expect((await p.client.from('shots').delete().eq('id', s2)).error).toBeNull()
    expect(await ownerRows()).toHaveLength(before - 1)
  }, SLOW)
})

describe('batching survives an unlink (SA-M5): the window is not erased with the rows', () => {
  let owner: TestUser
  let p: TestUser // poster, member
  let board: string
  const dueOf = async (u: TestUser) => (await rowsFor(u, 'board_shot')).map((r) => r.push_due)

  beforeAll(async () => {
    ;[owner, p] = await Promise.all([makeUser(), makeUser()])
    board = await createBoard(owner)
    await joinBoard(p, await boardCode(owner, board))
  }, SLOW)

  it('post S1 (push_due), unlink S1, post S2 within 30 minutes: S2 is not push_due; relinking S1 is not either', async () => {
    const s1 = await postShot(p, [boardEl(board)])
    expect(await dueOf(owner)).toEqual([true]) // positive twin: the first Shot of a burst is due
    expect((await p.client.from('shot_links').delete().eq('shot_id', s1).eq('board_id', board)).error).toBeNull()
    expect(await dueOf(owner)).toEqual([]) // its row went with the unlink
    await postShot(p, [boardEl(board)])
    expect(await dueOf(owner)).toEqual([false])
    expect((await p.client.from('shot_links').insert({ shot_id: s1, board_id: board })).error).toBeNull()
    expect(await dueOf(owner)).toEqual([false, false])
  }, SLOW)

  it('holds for every co-member, each with their own window', async () => {
    const [o2, a, c] = await Promise.all([makeUser(), makeUser(), makeUser()])
    const b2 = await createBoard(o2)
    const code = await boardCode(o2, b2)
    await joinBoard(a, code)
    await joinBoard(c, code)
    const s1 = await postShot(a, [boardEl(b2)])
    for (const u of [o2, c]) expect(await dueOf(u)).toEqual([true])
    expect((await a.client.from('shot_links').delete().eq('shot_id', s1).eq('board_id', b2)).error).toBeNull()
    await postShot(a, [boardEl(b2)])
    for (const u of [o2, c]) expect(await dueOf(u)).toEqual([false])
    // a was never a recipient of a's own Shots; a Shot from c is a's first, so it is due for a alone
    await postShot(c, [boardEl(b2)])
    expect(await dueOf(a)).toEqual([true])
    expect(await dueOf(o2)).toEqual([false, false])
  }, SLOW)
})

describe('batching survives deleting the Shot itself (SA-M5, shot_id FK deferred, no cascade)', () => {
  it('post S1, delete S1, post S2 within 30 minutes: S2 is not push_due for any co-member, S1\'s rows are gone, the Board still deletes', async () => {
    const [owner, a, c] = await Promise.all([makeUser(), makeUser(), makeUser()])
    const board = await createBoard(owner)
    const code = await boardCode(owner, board)
    await joinBoard(a, code)
    await joinBoard(c, code)
    const due = async (u: TestUser) => (await rowsFor(u, 'board_shot')).map((r) => r.push_due)
    const s1 = await postShot(a, [boardEl(board)])
    for (const u of [owner, c]) expect(await due(u)).toEqual([true]) // positive twin
    expect((await a.client.from('shots').delete().eq('id', s1)).error).toBeNull() // the Shot row, not just the link
    for (const u of [owner, c]) expect(await due(u)).toEqual([]) // S1's rows are gone
    await postShot(a, [boardEl(board)])
    for (const u of [owner, c]) expect(await due(u)).toEqual([false]) // the window outlived S1
    expect((await admin().from('boards').delete().eq('id', board)).error).toBeNull()
    for (const u of [owner, c]) expect(await rowsFor(u, 'board_shot')).toEqual([])
  }, SLOW)
})

describe('batching survives leaving and rejoining the Board (round 4)', () => {
  const setup = async () => {
    const [owner, a, c] = await Promise.all([makeUser(), makeUser(), makeUser()])
    const board = await createBoard(owner)
    const code = await boardCode(owner, board) // a leaver keeps the code, so the same one rejoins
    await joinBoard(a, code)
    await joinBoard(c, code)
    const due = async (u: TestUser) => (await rowsFor(u, 'board_shot')).map((r) => r.push_due)
    return { owner, a, c, board, code, due }
  }

  it('the poster leaves and rejoins: the next Shot within 30 minutes is not push_due for the owner or the co-member', async () => {
    const { owner, a, c, board, code, due } = await setup()
    await postShot(a, [boardEl(board)])
    for (const u of [owner, c]) expect(await due(u)).toEqual([true]) // positive twin
    await removeMember(a, board, a.id) // leave: remove_board_member(board, self)
    for (const u of [owner, c]) expect(await due(u)).toEqual([]) // the leaver's rows went with them
    await joinBoard(a, code)
    await postShot(a, [boardEl(board)])
    for (const u of [owner, c]) expect(await due(u)).toEqual([false])
  }, SLOW)

  it('a recipient leaves and rejoins: their own window is kept, so their next row within 30 minutes is not due', async () => {
    const { a, c, board, code, due } = await setup()
    await postShot(a, [boardEl(board)])
    expect(await due(c)).toEqual([true])
    await removeMember(c, board, c.id)
    expect(await due(c)).toEqual([])
    await joinBoard(c, code)
    await postShot(a, [boardEl(board)])
    expect(await due(c)).toEqual([false])
  }, SLOW)
})
