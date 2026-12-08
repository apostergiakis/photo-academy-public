import { beforeAll, describe, expect, it } from 'vitest'
import { removeBoardMemberArgs } from '@/domains/challenges/domain/board-rpc'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED } from './shots-fixtures'
import { boardCodeArgs } from '@/domains/challenges/domain/board-rpc'
import {
  BOARD_CODE_INVALID, boardCode, castBoard, cellsFor, createBoard, joinBoard, OWNER_CANNOT_LEAVE, RAISED, removeMember, type Cast,
} from './boards-fixtures'
import { boardSettingsFixtures } from '../fixtures/board-settings'

// Red first: before the boards migration PostgREST answers PGRST202/PGRST205 and every test fails.
// board_members: members read every member row of their board (private.is_board_member, no self-recursion);
// nobody inserts, updates or deletes directly; joining is join_board, removal and Leave are remove_board_member.
// admin() reads state back after a denial only.

let cast: Cast
let boardId: string

const memberIds = async (u: TestUser, id = boardId) =>
  ((await u.client.from('board_members').select('user_id').eq('board_id', id)).data ?? []).map((r) => r.user_id).sort()
const adminMemberIds = async (id = boardId) =>
  ((await admin().from('board_members').select('user_id').eq('board_id', id)).data ?? []).map((r) => r.user_id).sort()

beforeAll(async () => {
  const c = await castBoard()
  cast = c
  boardId = c.boardId
})

describe('board_members: read', () => {
  it('the creator is a member from the start and reads every member', async () => {
    expect(await memberIds(cast.creator)).toEqual([cast.creator.id, cast.member.id].sort())
  })

  it('a member reads every member of their board', async () => {
    expect(await memberIds(cast.member)).toEqual([cast.creator.id, cast.member.id].sort())
  })

  for (const who of ['removed', 'leaver', 'outsider'] as const) {
    it(`${who}: reads no member row`, async () => {
      const { data, error } = await cast[who].client.from('board_members').select('user_id').eq('board_id', boardId)
      expect(error).toBeNull()
      expect(data).toEqual([])
    })
  }

  it('a signed-out client reads no member row', async () => {
    expect((await anon().from('board_members').select('user_id').eq('board_id', boardId)).data ?? []).toEqual([])
  })
})

describe('board_members: no direct writes', () => {
  it('a non-member cannot add themselves', async () => {
    const { error } = await cast.outsider.client.from('board_members').insert({ board_id: boardId, user_id: cast.outsider.id })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminMemberIds()).not.toContain(cast.outsider.id)
  })

  it('the creator cannot add someone directly', async () => {
    const { error } = await cast.creator.client.from('board_members').insert({ board_id: boardId, user_id: cast.outsider.id })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminMemberIds()).not.toContain(cast.outsider.id)
  })

  it('a member cannot set their own target directly', async () => {
    const { error } = await cast.member.client.from('board_members')
      .update({ target_ref: 'colours/red', target_text: 'Red', target_source: 'self' })
      .eq('board_id', boardId).eq('user_id', cast.member.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    const { data } = await admin().from('board_members').select('target_ref').eq('board_id', boardId).eq('user_id', cast.member.id)
    expect(data).toEqual([{ target_ref: null }])
  })

  it('nobody deletes a member row directly (removal goes through remove_board_member)', async () => {
    expect((await cast.member.client.from('board_members').delete().eq('board_id', boardId)).error?.code).toBe(PERMISSION_DENIED)
    expect((await cast.creator.client.from('board_members').delete().eq('board_id', boardId).eq('user_id', cast.member.id)).error?.code)
      .toBe(PERMISSION_DENIED)
    expect(await adminMemberIds()).toEqual([cast.creator.id, cast.member.id].sort())
  })
})

describe('removal and Leave', () => {
  let creator: TestUser
  let a: TestUser
  let b: TestUser
  let c: TestUser
  let d: TestUser
  let id: string

  beforeAll(async () => {
    ;[creator, a, b, c, d] = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser(), makeUser()])
    const bingo = boardSettingsFixtures(new Date()).valid.find((f) => f.label === 'bingo 3, pool 9')
    if (!bingo) throw new Error('fixture missing')
    id = await createBoard(creator, bingo.settings, cellsFor(9))
    const code = await boardCode(creator, id)
    for (const u of [a, b, c, d]) await joinBoard(u, code)
  })

  const reads = async (u: TestUser) => ({
    boards: ((await u.client.from('boards').select('id').eq('id', id)).data ?? []).length,
    members: ((await u.client.from('board_members').select('user_id').eq('board_id', id)).data ?? []).length,
    cells: ((await u.client.from('board_cells').select('id').eq('board_id', id)).data ?? []).length,
  })

  it('a removed member loses every read at once', async () => {
    expect(await reads(a)).toEqual({ boards: 1, members: 5, cells: 9 })
    await removeMember(creator, id, a.id)
    expect(await reads(a)).toEqual({ boards: 0, members: 0, cells: 0 })
    expect(await adminMemberIds(id)).not.toContain(a.id)
  })

  it('a member who leaves loses every read at once', async () => {
    expect(await reads(b)).toEqual({ boards: 1, members: 4, cells: 9 })
    await removeMember(b, id, b.id)
    expect(await reads(b)).toEqual({ boards: 0, members: 0, cells: 0 })
  })

  it('the creator cannot leave their own board', async () => {
    const { error } = await creator.client.rpc('remove_board_member', removeBoardMemberArgs(id, creator.id))
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(OWNER_CANNOT_LEAVE)
    expect(await adminMemberIds(id)).toContain(creator.id)
  })

  it('a member cannot remove another member or the creator', async () => {
    for (const target of [creator.id, d.id]) {
      const { error } = await c.client.rpc('remove_board_member', removeBoardMemberArgs(id, target))
      expect(error?.code).toBe(PERMISSION_DENIED)
    }
    expect(await adminMemberIds(id)).toEqual([creator.id, c.id, d.id].sort())
  })

  it('a non-member, a removed member and a signed-out client cannot remove anyone', async () => {
    for (const u of [cast.outsider, a]) {
      expect((await u.client.rpc('remove_board_member', removeBoardMemberArgs(id, c.id))).error?.code).toBe(PERMISSION_DENIED)
    }
    expect((await anon().rpc('remove_board_member', removeBoardMemberArgs(id, c.id))).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminMemberIds(id)).toContain(c.id)
  })

  it("the creator of one board cannot remove a member of another creator's board", async () => {
    expect((await creator.client.rpc('remove_board_member', removeBoardMemberArgs(boardId, cast.member.id))).error?.code)
      .toBe(PERMISSION_DENIED)
    expect(await adminMemberIds()).toContain(cast.member.id)
  })
})

// DL-0045: the Board code is the join secret, so removing someone must not leave them holding a working key.
describe('removal and the Board code', () => {
  let creator: TestUser
  let id: string

  beforeAll(async () => {
    creator = await makeUser()
    id = await createBoard(creator)
  })

  it('the owner removing a member rotates the code: the removed member cannot rejoin with the old one', async () => {
    const m = await makeUser()
    const old = await boardCode(creator, id)
    await joinBoard(m, old)
    await removeMember(creator, id, m.id)

    const now = await boardCode(creator, id)
    expect(now).not.toBe(old)

    const rejoin = await m.client.rpc('join_board', boardCodeArgs(old))
    expect(rejoin.error?.code).toBe(RAISED)
    expect(rejoin.error?.message).toBe(BOARD_CODE_INVALID)
    expect((await m.client.rpc('join_board_preview', boardCodeArgs(old))).data).toEqual([])
    expect(await adminMemberIds(id)).not.toContain(m.id)
  })

  it('after an owner removal the new code still lets a fresh user join, and the old one lets nobody', async () => {
    const m = await makeUser()
    const old = await boardCode(creator, id)
    await joinBoard(m, old)
    await removeMember(creator, id, m.id)
    const now = await boardCode(creator, id)

    const stranger = await makeUser()
    expect((await stranger.client.rpc('join_board', boardCodeArgs(old))).error?.message).toBe(BOARD_CODE_INVALID)
    expect((await stranger.client.rpc('join_board_preview', boardCodeArgs(now))).data).toEqual([{ board_id: id, name: expect.any(String) }])
    await joinBoard(stranger, now)
    expect(await adminMemberIds(id)).toContain(stranger.id)
  })

  it('the remaining members stay members when the code rotates', async () => {
    const keep = await makeUser()
    const gone = await makeUser()
    const code = await boardCode(creator, id)
    await joinBoard(keep, code)
    await joinBoard(gone, code)
    await removeMember(creator, id, gone.id)
    expect(await memberIds(keep, id)).toContain(keep.id)
  })

  it('a member who leaves does not rotate the code, and can rejoin with it', async () => {
    const leaver = await makeUser()
    const code = await boardCode(creator, id)
    await joinBoard(leaver, code)
    await removeMember(leaver, id, leaver.id)

    expect(await boardCode(creator, id)).toBe(code)
    expect((await leaver.client.rpc('join_board_preview', boardCodeArgs(code))).data).toEqual([{ board_id: id, name: expect.any(String) }])
    await joinBoard(leaver, code)
    expect(await adminMemberIds(id)).toContain(leaver.id)
  })

  it('a refused removal (a member removing another member) does not rotate the code', async () => {
    const a = await makeUser()
    const b = await makeUser()
    const code = await boardCode(creator, id)
    await joinBoard(a, code)
    await joinBoard(b, code)
    const { error } = await a.client.rpc('remove_board_member', removeBoardMemberArgs(id, b.id))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await boardCode(creator, id)).toBe(code)
    expect(await adminMemberIds(id)).toContain(b.id)
  })
})

// Security MEDIUM: membership is per board. A member or creator of a DIFFERENT board reads none of this board's rows,
// filtered by its id and when listing everything. Guard tests: they pass on the correct helper and fail if
// private.is_board_member ever answers "is a member of any board".
describe('a member of another board reads nothing of this board', () => {
  let owner: TestUser
  let other: TestUser
  let otherMember: TestUser
  let bingoId: string
  let otherBoardId: string

  beforeAll(async () => {
    ;[owner, other, otherMember] = await Promise.all([makeUser(), makeUser(), makeUser()])
    const bingo = boardSettingsFixtures(new Date()).valid.find((f) => f.label === 'bingo 3, pool 9')
    if (!bingo) throw new Error('fixture missing')
    bingoId = await createBoard(owner, bingo.settings, cellsFor(9))
    otherBoardId = await createBoard(other)
    await joinBoard(otherMember, await boardCode(other, otherBoardId))
    // Positive twin: the board has rows to read, and its owner reads them.
    expect((await owner.client.from('board_cells').select('id').eq('board_id', bingoId)).data).toHaveLength(9)
  })

  for (const who of ['other', 'otherMember'] as const) {
    const user = () => (who === 'other' ? other : otherMember)
    const label = who === 'other' ? "another board's creator" : "another board's member"

    it(`${label}: reads no boards, board_members or board_cells row filtered by this board`, async () => {
      for (const [table, col] of [['boards', 'id'], ['board_members', 'board_id'], ['board_cells', 'board_id']] as const) {
        const { data, error } = await user().client.from(table).select('*').eq(col, bingoId)
        expect(error).toBeNull()
        expect(data).toEqual([])
      }
    })

    it(`${label}: listing everything shows only their own board`, async () => {
      const u = user()
      const boards = (await u.client.from('boards').select('id')).data ?? []
      expect(boards.map((r) => r.id)).toEqual([otherBoardId])
      const members = (await u.client.from('board_members').select('board_id, user_id')).data ?? []
      expect(members.every((r) => r.board_id === otherBoardId)).toBe(true)
      expect(members.map((r) => r.user_id)).not.toContain(owner.id)
      expect((await u.client.from('board_cells').select('id')).data ?? []).toEqual([])
    })

    it(`${label}: cannot read this board's code`, async () => {
      expect((await user().client.from('board_codes').select('code').eq('board_id', bingoId)).data).toEqual([])
    })
  }
})
