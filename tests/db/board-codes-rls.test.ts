import { beforeAll, describe, expect, it } from 'vitest'
import { BOARD_CODE, boardCodeArgs, boardIdArgs } from '@/domains/challenges/domain/board-rpc'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED } from './shots-fixtures'
import { BOARD_CODE_INVALID, boardCode, castBoard, createBoard, joinBoard, RAISED, type Cast } from './boards-fixtures'

// Red first: before the boards migration PostgREST answers PGRST202/PGRST205 and every test fails.
// board_codes: the creator alone reads the code; nobody writes it directly (a chosen code would not be CSPRNG), so a
// new code comes only from regenerate_board_code, which kills the old one. admin() reads state back only.

let cast: Cast
let boardId: string
let otherCreator: TestUser
let otherBoardId: string

const adminCode = async (id: string) =>
  ((await admin().from('board_codes').select('code').eq('board_id', id).single()).data as { code: string } | null)?.code

beforeAll(async () => {
  const c = await castBoard()
  cast = c
  boardId = c.boardId
  otherCreator = await makeUser()
  otherBoardId = await createBoard(otherCreator)
})

describe('board_codes: read', () => {
  it('the creator reads the code: 20 lowercase hex characters (80 bits)', async () => {
    const { data, error } = await cast.creator.client.from('board_codes').select('board_id, code').eq('board_id', boardId)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]?.code).toMatch(BOARD_CODE)
  })

  for (const who of ['member', 'removed', 'leaver', 'outsider'] as const) {
    it(`${who}: cannot read the code`, async () => {
      const { data, error } = await cast[who].client.from('board_codes').select('code').eq('board_id', boardId)
      expect(error).toBeNull()
      expect(data).toEqual([])
    })
  }

  it('a member listing every code sees none', async () => {
    expect((await cast.member.client.from('board_codes').select('code')).data).toEqual([])
  })

  it('a signed-out client cannot read the code', async () => {
    expect((await anon().from('board_codes').select('code').eq('board_id', boardId)).data ?? []).toEqual([])
  })

  it("the creator of one board cannot read another board's code", async () => {
    expect((await cast.creator.client.from('board_codes').select('code').eq('board_id', otherBoardId)).data).toEqual([])
  })

  it('codes are distinct across boards', async () => {
    const ids = [boardId, otherBoardId, await createBoard(cast.creator), await createBoard(cast.creator)]
    const codes = await Promise.all(ids.map(adminCode))
    expect(new Set(codes).size).toBe(ids.length)
    for (const code of codes) expect(code).toMatch(BOARD_CODE)
  })
})

describe('board_codes: no direct writes', () => {
  it('the creator cannot choose a code', async () => {
    const before = await adminCode(boardId)
    const { error } = await cast.creator.client.from('board_codes').update({ code: '0'.repeat(20) }).eq('board_id', boardId)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminCode(boardId)).toBe(before)
  })

  it('nobody inserts or deletes a code directly', async () => {
    const id = await createBoard(cast.creator)
    const before = await adminCode(id)
    expect((await cast.creator.client.from('board_codes').delete().eq('board_id', id)).error?.code).toBe(PERMISSION_DENIED)
    expect((await cast.creator.client.from('board_codes').insert({ board_id: id, code: '1'.repeat(20) })).error?.code)
      .toBe(PERMISSION_DENIED)
    expect(await adminCode(id)).toBe(before)
  })
})

describe('regenerate_board_code', () => {
  it('the creator regenerates: a new code works and the old one fails like a wrong code', async () => {
    const id = await createBoard(cast.creator)
    const old = await boardCode(cast.creator, id)
    const { data, error } = await cast.creator.client.rpc('regenerate_board_code', boardIdArgs(id))
    expect(error).toBeNull()
    expect(data).toMatch(BOARD_CODE)
    expect(data).not.toBe(old)
    expect(await boardCode(cast.creator, id)).toBe(data)

    const joiner = await makeUser()
    const stale = await joiner.client.rpc('join_board', boardCodeArgs(old))
    expect(stale.error?.code).toBe(RAISED)
    expect(stale.error?.message).toBe(BOARD_CODE_INVALID)
    expect((await joiner.client.rpc('join_board_preview', boardCodeArgs(old))).data).toEqual([])
    await joinBoard(joiner, data as string)
  })

  it('a member, a removed member, a non-member and a signed-out client cannot regenerate', async () => {
    const before = await adminCode(boardId)
    for (const u of [cast.member, cast.removed, cast.leaver, cast.outsider]) {
      expect((await u.client.rpc('regenerate_board_code', boardIdArgs(boardId))).error?.code).toBe(PERMISSION_DENIED)
    }
    expect((await anon().rpc('regenerate_board_code', boardIdArgs(boardId))).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminCode(boardId)).toBe(before)
  })

  it("the creator of one board cannot regenerate another board's code", async () => {
    const before = await adminCode(otherBoardId)
    expect((await cast.creator.client.rpc('regenerate_board_code', boardIdArgs(otherBoardId))).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminCode(otherBoardId)).toBe(before)
  })
})
