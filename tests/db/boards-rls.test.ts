import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon } from './helpers'
import { PERMISSION_DENIED } from './shots-fixtures'
import { boardCode, castBoard, cellsFor, createBoard, endBoard, joinBoard, PLAIN, type Cast } from './boards-fixtures'
import { boardSettingsFixtures } from '../fixtures/board-settings'

// Red first: before the boards migration PostgREST answers PGRST202/PGRST205 and every test fails.
// boards: members read (private.is_board_member); the owner may only set closed_at, only while open; nobody inserts
// directly (create_board) or deletes. board_cells: members read; written only by create_board.
// admin() arranges (dates) and reads state back after a denial, never asserts access.

let cast: Cast
let boardId: string
let bingoId: string

const adminBoard = async (id: string) => (await admin().from('boards').select('*').eq('id', id).single()).data

beforeAll(async () => {
  const bingo = boardSettingsFixtures(new Date()).valid.find((f) => f.label === 'bingo 3, pool 9')
  if (!bingo) throw new Error('fixture missing')
  const c = await castBoard(bingo.settings, cellsFor(9))
  cast = c
  bingoId = c.boardId
  boardId = await createBoard(cast.creator)
  // The member joins the plain Board too, so update denials below are a member's, not an outsider's.
  await joinBoard(cast.member, await boardCode(cast.creator, boardId))
})

describe('boards: read', () => {
  it('the creator reads their board', async () => {
    const { data, error } = await cast.creator.client.from('boards').select('id, owner_id, name').eq('id', bingoId)
    expect(error).toBeNull()
    expect(data).toEqual([{ id: bingoId, owner_id: cast.creator.id, name: PLAIN.name }])
  })

  it('a member reads the board', async () => {
    expect((await cast.member.client.from('boards').select('id').eq('id', bingoId)).data).toEqual([{ id: bingoId }])
  })

  for (const who of ['removed', 'leaver', 'outsider'] as const) {
    it(`a ${who === 'outsider' ? 'non-member' : who === 'removed' ? 'removed member' : 'member who left'} reads nothing`, async () => {
      const { data, error } = await cast[who].client.from('boards').select('id').eq('id', bingoId)
      expect(error).toBeNull()
      expect(data).toEqual([])
    })
  }

  it('a non-member listing every board sees none of this one', async () => {
    const { data } = await cast.outsider.client.from('boards').select('id')
    expect((data ?? []).map((r) => r.id)).not.toContain(bingoId)
  })

  it('a signed-out client reads nothing', async () => {
    const { data } = await anon().from('boards').select('id').eq('id', bingoId)
    expect(data ?? []).toEqual([])
  })
})

describe('board_cells: read', () => {
  it('a member reads the cells in grid order', async () => {
    const { data, error } = await cast.member.client
      .from('board_cells').select('position, prompt_ref, prompt_text').eq('board_id', bingoId).order('position')
    expect(error).toBeNull()
    expect(data).toEqual(cellsFor(9).map((c, i) => ({ position: i, prompt_ref: c.ref, prompt_text: c.text })))
  })

  it('the creator reads the cells', async () => {
    expect((await cast.creator.client.from('board_cells').select('id').eq('board_id', bingoId)).data).toHaveLength(9)
  })

  for (const who of ['removed', 'leaver', 'outsider'] as const) {
    it(`${who}: reads no cell`, async () => {
      const { data, error } = await cast[who].client.from('board_cells').select('id').eq('board_id', bingoId)
      expect(error).toBeNull()
      expect(data).toEqual([])
    })
  }

  it('a signed-out client reads no cell', async () => {
    expect((await anon().from('board_cells').select('id').eq('board_id', bingoId)).data ?? []).toEqual([])
  })

  it('nobody inserts a cell directly, not even the creator', async () => {
    const row = { board_id: bingoId, position: 9, prompt_ref: 'colours/extra', prompt_text: 'Extra' }
    expect((await cast.creator.client.from('board_cells').insert(row)).error?.code).toBe(PERMISSION_DENIED)
    expect((await cast.member.client.from('board_cells').insert(row)).error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('board_cells').select('id').eq('board_id', bingoId)).data).toHaveLength(9)
  })

  it('nobody edits or deletes a cell directly', async () => {
    expect((await cast.creator.client.from('board_cells').update({ prompt_text: 'pwned' }).eq('board_id', bingoId)).error?.code)
      .toBe(PERMISSION_DENIED)
    expect((await cast.creator.client.from('board_cells').delete().eq('board_id', bingoId)).error?.code).toBe(PERMISSION_DENIED)
    const { data } = await admin().from('board_cells').select('prompt_text').eq('board_id', bingoId)
    expect(data).toHaveLength(9)
    expect((data ?? []).map((r) => r.prompt_text)).not.toContain('pwned')
  })
})

describe('boards: write', () => {
  it('nobody inserts a board directly (create_board is the only way in)', async () => {
    const { error } = await cast.creator.client.from('boards').insert({
      owner_id: cast.creator.id, name: 'Direct', template: 'plain', target_mode: 'same',
      shared_target_ref: 'colours/red', shared_target_text: 'Red', deck_refs: ['colours'], pool_size: 1,
    })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('boards').select('id').eq('name', 'Direct')).data).toEqual([])
  })

  it('the creator cannot delete their board', async () => {
    expect((await cast.creator.client.from('boards').delete().eq('id', boardId)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminBoard(boardId)).not.toBeNull()
  })

  it('the creator cannot change any column but closed_at', async () => {
    for (const change of [{ name: 'Renamed' }, { owner_id: cast.member.id }, { ends_at: null }, { timer_minutes: 30 }, { pool_size: 99 }]) {
      expect((await cast.creator.client.from('boards').update(change).eq('id', boardId)).error?.code).toBe(PERMISSION_DENIED)
    }
    const b = await adminBoard(boardId)
    expect(b).toMatchObject({ name: PLAIN.name, owner_id: cast.creator.id, pool_size: PLAIN.poolSize, timer_minutes: null })
  })

  it('a member cannot close the board directly', async () => {
    await cast.member.client.from('boards').update({ closed_at: new Date().toISOString() }).eq('id', boardId)
    expect((await adminBoard(boardId))?.closed_at).toBeNull()
  })

  it('a non-member and a signed-out client cannot close the board directly', async () => {
    await cast.outsider.client.from('boards').update({ closed_at: new Date().toISOString() }).eq('id', boardId)
    await anon().from('boards').update({ closed_at: new Date().toISOString() }).eq('id', boardId)
    expect((await adminBoard(boardId))?.closed_at).toBeNull()
  })

  it('the creator closes an open board by setting closed_at, and cannot reopen it', async () => {
    const id = await createBoard(cast.creator)
    const { data, error } = await cast.creator.client.from('boards').update({ closed_at: new Date().toISOString() }).eq('id', id).select('id')
    expect(error).toBeNull()
    expect(data).toEqual([{ id }])
    await cast.creator.client.from('boards').update({ closed_at: null }).eq('id', id)
    expect((await adminBoard(id))?.closed_at).not.toBeNull()
  })

  it('the creator cannot set closed_at on a board whose end date has passed', async () => {
    const id = await createBoard(cast.creator)
    await endBoard(id)
    await cast.creator.client.from('boards').update({ closed_at: new Date().toISOString() }).eq('id', id)
    expect((await adminBoard(id))?.closed_at).toBeNull()
  })
})
