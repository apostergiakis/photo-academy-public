import { beforeAll, describe, expect, it } from 'vitest'
import { boardIdArgs, removeBoardMemberArgs } from '@/domains/challenges/domain/board-rpc'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { createBoard, endBoard, joinBoard, boardCode } from './boards-fixtures'
import {
  adminLinkRows, bingoBoard, BOARD_NOT_POSTABLE, boardEl, cellIds, FOREIGN_KEY_VIOLATION, postShot,
} from './board-shots-fixtures'
import { spin } from './challenges-fixtures'
import { CHECK_VIOLATION, createShotArgs, grantUpload, ownShot, PERMISSION_DENIED, QUOTA_EXCEEDED, UNIQUE_VIOLATION } from './shots-fixtures'

// B3 (Blueprint 261016g): shot_links gains board_id (-> boards on delete cascade) and board_cell_id, a composite FK
// (board_cell_id, board_id) -> board_cells (id, board_id), check num_nonnulls(assignment_slug, spin_id, board_id) = 1,
// check board_cell_id is null or board_id is not null, partial unique (shot_id, board_id), an insert policy clause
// board_id is null or private.can_post_to_board(board_id) (member and open), select/insert grants on both columns.
// create_shot accepts { board_id, board_cell_id? } elements and raises PB001 for a closed Board or a non-member, one
// error for both. enforce_link_limit counts every kind.
// Red first: before the migration the columns do not exist (PGRST204 / 42703 on insert, 23514 or 23502 through
// create_shot) and PB001 never appears. admin() arranges, ends or deletes Boards and reads state back after a denial;
// it never asserts access.

let a: TestUser // poster; creates and is a member of boardA, boardA2 and the closed Board
let b: TestUser // another user
let boardA: string // a's own open Board with nine cells
let boardA2: string // a second open Board of a's
let boardB: string // b's Board with nine cells; a is NOT a member
let boardClosed: string // a is a member, the owner closed it
let boardEnded: string // a is a member, its end date has passed
let cellsA: string[]
let cellsB: string[]

const asg = (slug: string, techniques: string[] = []) => ({ assignment_slug: slug, techniques })
const spinEl = (spin_id: string) => ({ spin_id })
const adminShots = async (id: string) => (await admin().from('shots').select('id').eq('id', id)).data ?? []
const call = async (links: Record<string, unknown>[], u: TestUser = a) => {
  const id = await grantUpload(u)
  const { error } = await u.client.rpc('create_shot', createShotArgs(id, { p_links: links }))
  return { id, error }
}
async function ownSpin(u: TestUser): Promise<string> {
  const row = spin(u)
  expect((await u.client.from('spins').insert(row)).error).toBeNull()
  return row.id
}
const kinds = (rows: Awaited<ReturnType<typeof adminLinkRows>>) =>
  rows.map((r) => r.board_id ? `board:${r.board_id}:${r.board_cell_id ?? ''}` : r.spin_id ? `spin:${r.spin_id}` : `asg:${r.assignment_slug}`).sort()

beforeAll(async () => {
  ;[a, b] = await Promise.all([makeUser(), makeUser()])
  ;[boardA, boardA2, boardB, boardClosed, boardEnded] = await Promise.all([
    bingoBoard(a), createBoard(a), bingoBoard(b), createBoard(a), createBoard(a),
  ])
  cellsA = await cellIds(a, boardA)
  cellsB = await cellIds(b, boardB)
  expect((await a.client.rpc('close_board', boardIdArgs(boardClosed))).error).toBeNull()
  await endBoard(boardEnded)
})

describe('create_shot: every link shape', () => {
  it('creates a board link from { board_id }', async () => {
    const { id, error } = await call([boardEl(boardA)])
    expect(error).toBeNull()
    expect(await adminLinkRows(id)).toEqual([{ assignment_slug: null, spin_id: null, board_id: boardA, board_cell_id: null }])
  })

  it('creates a board link to a cell from { board_id, board_cell_id }', async () => {
    const { id, error } = await call([boardEl(boardA, cellsA[3])])
    expect(error).toBeNull()
    expect(await adminLinkRows(id)).toEqual([{ assignment_slug: null, spin_id: null, board_id: boardA, board_cell_id: cellsA[3] }])
  })

  it('a mixed payload creates assignment, spin, board and board-cell links in one call', async () => {
    const s = await ownSpin(a)
    const { id, error } = await call([asg('c/framing', ['c/side-light']), spinEl(s), boardEl(boardA), boardEl(boardA2)])
    expect(error).toBeNull()
    expect(kinds(await adminLinkRows(id))).toEqual([`asg:c/framing`, `board:${boardA}:`, `board:${boardA2}:`, `spin:${s}`].sort())
    const withCell = await call([asg('c/framing'), boardEl(boardA, cellsA[0])])
    expect(withCell.error).toBeNull()
    expect(kinds(await adminLinkRows(withCell.id))).toEqual([`asg:c/framing`, `board:${boardA}:${cellsA[0]}`].sort())
  })

  it('links one Shot to two Boards, one with a cell', async () => {
    const { id, error } = await call([boardEl(boardA, cellsA[1]), boardEl(boardA2)])
    expect(error).toBeNull()
    expect(await adminLinkRows(id)).toHaveLength(2)
  })

  it('an assignment-only and a spin-only payload still work (earlier shapes)', async () => {
    expect((await call([asg('c/framing')])).error).toBeNull()
    expect((await call([spinEl(await ownSpin(a))])).error).toBeNull()
  })

  it('a retry with the same id and payload is a no-op: one Shot, one set of links, board and cell included', async () => {
    const id = await grantUpload(a)
    const args = createShotArgs(id, { p_links: [asg('c/framing'), boardEl(boardA), boardEl(boardA2)] })
    expect((await a.client.rpc('create_shot', args)).error).toBeNull()
    expect((await a.client.rpc('create_shot', args)).error).toBeNull()
    expect(await adminShots(id)).toHaveLength(1)
    expect(await adminLinkRows(id)).toHaveLength(3)
  })

  it('a duplicated board id inside one payload leaves one link', async () => {
    const { id, error } = await call([boardEl(boardA), boardEl(boardA)])
    expect(error).toBeNull()
    expect(await adminLinkRows(id)).toHaveLength(1)
  })

  it('ignores extra keys on a board element and stores no location data anywhere', async () => {
    const { id, error } = await call([{ ...boardEl(boardA), latitude: 37.98, longitude: 23.72, gps: '37.98,23.72' }])
    expect(error).toBeNull()
    const shot = (await admin().from('shots').select('*').eq('id', id).single()).data ?? {}
    const link = (await admin().from('shot_links').select('*').eq('shot_id', id)).data?.[0] ?? {}
    for (const key of [...Object.keys(shot), ...Object.keys(link)]) expect(key).not.toMatch(/gps|lat|lon|location/i)
    expect(JSON.stringify(link)).not.toContain('37.98')
  })
})

describe('the link cap of 10 counts every kind', () => {
  const eleven = async () => {
    const spins = await Promise.all([1, 2, 3].map(() => ownSpin(a)))
    const boards = await Promise.all([1, 2].map(() => createBoard(a)))
    return [
      ...[1, 2, 3, 4].map((i) => asg(`c/link-${i}`)),
      ...spins.map(spinEl),
      boardEl(boardA, cellsA[0]), boardEl(boardA2), ...boards.map((id) => boardEl(id)),
    ] // 4 + 3 + 4 = 11
  }

  it('10 links across assignment, spin, board and board-cell kinds succeed, and a retry at the cap still succeeds', async () => {
    const links = (await eleven()).slice(0, 10)
    const id = await grantUpload(a)
    const args = createShotArgs(id, { p_links: links })
    expect((await a.client.rpc('create_shot', args)).error).toBeNull()
    expect((await a.client.rpc('create_shot', args)).error).toBeNull()
    expect(await adminLinkRows(id)).toHaveLength(10)
  })

  it('11 links across the kinds fail atomically with 53400: no Shot, no links', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: await eleven() }))
    expect(error?.code).toBe(QUOTA_EXCEEDED)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinkRows(id)).toEqual([])
  })

  it('a new board link on a Shot already at 10 links is refused (direct insert), an existing one is not double counted', async () => {
    const links = (await eleven()).slice(0, 10)
    const { id, error } = await call(links)
    expect(error).toBeNull()
    const extra = await createBoard(a)
    const over = await a.client.from('shot_links').insert({ shot_id: id, board_id: extra })
    expect(over.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await adminLinkRows(id)).toHaveLength(10)
  })
})

describe('create_shot: a Board the member may not post to (PB001)', () => {
  it('a Board of another user raises PB001 and creates no Shot and no links', async () => {
    const { id, error } = await call([boardEl(boardB)])
    expect(error?.code).toBe(BOARD_NOT_POSTABLE)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinkRows(id)).toEqual([])
    // positive twin: its owner posts to it with the same call
    expect((await call([boardEl(boardB)], b)).error).toBeNull()
  })

  it.each([['closed', () => boardClosed], ['ended', () => boardEnded]])('a %s Board raises PB001 and creates nothing', async (_n, board) => {
    const { id, error } = await call([boardEl(board())])
    expect(error?.code).toBe(BOARD_NOT_POSTABLE)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinkRows(id)).toEqual([])
  })

  it('a former member (removed) raises PB001 as well', async () => {
    const owner = await makeUser()
    const id = await createBoard(owner)
    await joinBoard(a, await boardCode(owner, id))
    expect((await call([boardEl(id)])).error).toBeNull() // member: allowed
    expect((await a.client.rpc('remove_board_member', removeBoardMemberArgs(id, a.id))).error).toBeNull()
    expect((await call([boardEl(id)])).error?.code).toBe(BOARD_NOT_POSTABLE)
  })

  it('PB001 is one error: non-member, closed and nonexistent Boards answer with the same message, which carries no board detail', async () => {
    const missing = crypto.randomUUID()
    const results = await Promise.all([boardB, boardClosed, missing].map((id) => call([boardEl(id)])))
    for (const r of results) expect(r.error?.code).toBe(BOARD_NOT_POSTABLE)
    const messages = results.map((r) => r.error?.message)
    expect(new Set(messages).size).toBe(1)
    for (const id of [boardB, boardClosed, missing]) expect(messages[0]).not.toContain(id)
    expect(`${results[0]?.error?.details ?? ''}${results[0]?.error?.hint ?? ''}`).not.toContain(boardB)
  })

  it('one bad Board among good links aborts the whole call', async () => {
    const { id, error } = await call([asg('c/framing'), boardEl(boardA), boardEl(boardB)])
    expect(error?.code).toBe(BOARD_NOT_POSTABLE)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinkRows(id)).toEqual([])
  })

  it('a retry by another user cannot attach their Board to the owner\'s existing Shot', async () => {
    const mine = await postShot(a, [asg('c/framing')])
    const { error } = await b.client.rpc('create_shot', createShotArgs(mine, { p_links: [boardEl(boardB)] }))
    expect(error).not.toBeNull()
    expect(await adminLinkRows(mine)).toEqual([{ assignment_slug: 'c/framing', spin_id: null, board_id: null, board_cell_id: null }])
  })

  it('an anonymous client cannot call create_shot with a board payload', async () => {
    const { error } = await anon().rpc('create_shot', createShotArgs(crypto.randomUUID(), { p_links: [boardEl(boardA)] }))
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('create_shot: cells and malformed elements', () => {
  it('a cell of another Board (composite FK) is refused, nothing is created, and the same cell works on its own Board', async () => {
    const { id, error } = await call([boardEl(boardA, cellsB[0])])
    expect(error?.code).toBe(FOREIGN_KEY_VIOLATION)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinkRows(id)).toEqual([])
    expect((await call([boardEl(boardB, cellsB[0])], b)).error).toBeNull()
  })

  it('a cell id that exists nowhere is refused by the composite FK', async () => {
    const { id, error } = await call([boardEl(boardA, crypto.randomUUID())])
    expect(error?.code).toBe(FOREIGN_KEY_VIOLATION)
    expect(await adminShots(id)).toEqual([])
  })

  it('a cell of a Board the caller is not in, with that Board id, is PB001 (the membership check comes first)', async () => {
    const { error } = await call([boardEl(boardB, cellsB[0])])
    expect(error?.code).toBe(BOARD_NOT_POSTABLE)
  })

  it('a board_cell_id without a board_id (no target) fails the one-target CHECK and creates nothing', async () => {
    const { id, error } = await call([{ board_cell_id: cellsA[0] }])
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminShots(id)).toEqual([])
  })

  it.each([
    ['an assignment_slug and a board_id', () => ({ assignment_slug: 'c/framing', techniques: [], board_id: boardA })],
    ['a spin_id and a board_id', async () => ({ spin_id: await ownSpin(a), board_id: boardA })],
  ])('an element with %s fails the exactly-one CHECK and creates nothing', async (_n, make) => {
    const { id, error } = await call([await make()])
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinkRows(id)).toEqual([])
  })

  it('a board_id that is not a uuid is an error and creates nothing', async () => {
    const { id, error } = await call([{ board_id: 'not-a-uuid' }])
    expect(error).not.toBeNull()
    expect(await adminShots(id)).toEqual([])
  })
})

describe('shot_links: direct insert obeys the same board rules', () => {
  let shot: string
  const insert = (row: Record<string, unknown>, u: TestUser = a) => u.client.from('shot_links').insert({ shot_id: shot, ...row })

  beforeAll(async () => {
    shot = await ownShot(a)
  })

  it('a member links their own Shot to an open Board, and to a cell of it', async () => {
    expect((await insert({ board_id: boardA })).error).toBeNull()
    const second = await ownShot(a)
    expect((await a.client.from('shot_links').insert({ shot_id: second, board_id: boardA, board_cell_id: cellsA[2] })).error).toBeNull()
    expect(await adminLinkRows(second)).toEqual([{ assignment_slug: null, spin_id: null, board_id: boardA, board_cell_id: cellsA[2] }])
  })

  it.each([['a Board they are not in', () => boardB], ['a closed Board', () => boardClosed], ['an ended Board', () => boardEnded], ['a Board that does not exist', () => crypto.randomUUID()]])(
    'refuses a link to %s with 42501 and stores nothing',
    async (_n, board) => {
      const s = await ownShot(a)
      const { error } = await a.client.from('shot_links').insert({ shot_id: s, board_id: board() })
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(await adminLinkRows(s)).toEqual([])
    },
  )

  it('refuses a cell of another Board on one of their Boards (composite FK)', async () => {
    const s = await ownShot(a)
    const { error } = await a.client.from('shot_links').insert({ shot_id: s, board_id: boardA, board_cell_id: cellsB[0] })
    expect(error?.code).toBe(FOREIGN_KEY_VIOLATION)
    expect(await adminLinkRows(s)).toEqual([])
  })

  it('refuses a board_cell_id on an assignment link (the cell needs a board_id)', async () => {
    const s = await ownShot(a)
    const { error } = await a.client.from('shot_links').insert({ shot_id: s, assignment_slug: 'c/framing', techniques: [], board_cell_id: cellsA[0] })
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminLinkRows(s)).toEqual([])
  })

  it.each([
    ['board_id with an assignment_slug', () => ({ assignment_slug: 'c/framing', techniques: [], board_id: boardA })],
    ['board_id with a spin_id', async () => ({ spin_id: await ownSpin(a), board_id: boardA })],
    ['no target at all', () => ({})],
  ])('refuses %s (exactly one target)', async (_n, make) => {
    const s = await ownShot(a)
    const { error } = await a.client.from('shot_links').insert({ shot_id: s, ...(await make()) })
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminLinkRows(s)).toEqual([])
  })

  it('refuses a second link of the same Shot to the same Board (23505), with or without a cell', async () => {
    const s = await ownShot(a)
    expect((await a.client.from('shot_links').insert({ shot_id: s, board_id: boardA })).error).toBeNull()
    expect((await a.client.from('shot_links').insert({ shot_id: s, board_id: boardA })).error?.code).toBe(UNIQUE_VIOLATION)
    expect((await a.client.from('shot_links').insert({ shot_id: s, board_id: boardA, board_cell_id: cellsA[0] })).error?.code).toBe(UNIQUE_VIOLATION)
    expect(await adminLinkRows(s)).toHaveLength(1)
  })

  it('another user cannot link a Shot that is not theirs, even to a Board they are in', async () => {
    const mine = await ownShot(a)
    const { error } = await b.client.from('shot_links').insert({ shot_id: mine, board_id: boardB })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminLinkRows(mine)).toEqual([])
  })

  it('a signed-out client cannot insert a board link', async () => {
    const { error } = await anon().from('shot_links').insert({ shot_id: shot, board_id: boardA2 })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('a link cannot be moved to another Board: there is no update grant on board_id or board_cell_id', async () => {
    const s = await ownShot(a)
    expect((await a.client.from('shot_links').insert({ shot_id: s, board_id: boardA })).error).toBeNull()
    const moved = await a.client.from('shot_links').update({ board_id: boardA2 }).eq('shot_id', s)
    expect(moved.error?.code).toBe(PERMISSION_DENIED)
    const celled = await a.client.from('shot_links').update({ board_cell_id: cellsA[0] }).eq('shot_id', s)
    expect(celled.error?.code).toBe(PERMISSION_DENIED)
    expect((await adminLinkRows(s)).map((l) => l.board_id)).toEqual([boardA])
  })

  it('the owner deletes their own board link, and the Shot stays', async () => {
    const s = await postShot(a, [boardEl(boardA)])
    expect((await a.client.from('shot_links').delete().eq('shot_id', s)).error).toBeNull()
    expect(await adminLinkRows(s)).toEqual([])
    expect(await adminShots(s)).toHaveLength(1)
  })
})

describe('shot_links: board cascade', () => {
  it('deleting a Board deletes its links and cell links, never the Shot', async () => {
    const owner = await makeUser()
    const id = await bingoBoard(owner)
    const [cell] = await cellIds(owner, id)
    const s = await postShot(owner, [boardEl(id, cell), asg('c/framing')])
    expect(await adminLinkRows(s)).toHaveLength(2)
    expect((await admin().from('boards').delete().eq('id', id)).error).toBeNull()
    expect((await adminLinkRows(s)).map((l) => l.assignment_slug)).toEqual(['c/framing'])
    expect(await adminShots(s)).toHaveLength(1)
  })
})
