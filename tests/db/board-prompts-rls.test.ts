import { beforeAll, describe, expect, it } from 'vitest'
import { MAX_POOL, POOL_SET, REFS, poolOf, setPool, settingsFor, textOf } from './board-targets-fixtures'
import { castBoard, closeBoardAsAdmin, createBoard, endBoard, RAISED, type Cast } from './boards-fixtures'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, PERMISSION_DENIED } from './shots-fixtures'

// B5 (Rework R1, M1). board_prompts (board_id, ref, text) is the Board's pool snapshot: drawn targets come from it and
// a creator-set target must be in it, so a target's text is never caller-supplied. Members read it; nobody writes it
// directly. set_board_pool(p_board_id, p_prompts [{ref, text}]): owner only (42501), once (P0001 pool_set),
// 1..2000 prompts with distinct refs and the board_members ref/text CHECKs (23514); sets boards.pool_size = count.

type Prompt = { ref: string; text: string }
type Board = Cast & { boardId: string; code: string }

const adminPool = async (boardId: string) => {
  const { data } = await admin().from('board_prompts').select('ref, text').eq('board_id', boardId)
  return ((data ?? []) as Prompt[]).sort((a, b) => a.ref.localeCompare(b.ref))
}
const poolSize = async (boardId: string) =>
  ((await admin().from('boards').select('pool_size').eq('id', boardId).single()).data as { pool_size: number }).pool_size
const sorted = (p: Prompt[]) => [...p].sort((a, b) => a.ref.localeCompare(b.ref))

describe('set_board_pool and reading the pool', () => {
  let c: Board
  beforeAll(async () => {
    c = await castBoard(settingsFor('spin'))
    expect(await poolSize(c.boardId)).not.toBe(3)
  })

  it('a member cannot set the pool (42501), nor can a non-member or a signed-out client', async () => {
    for (const who of ['member', 'outsider', 'removed', 'leaver'] as const) {
      expect((await setPool(c[who], c.boardId, poolOf(3))).error?.code).toBe(PERMISSION_DENIED)
    }
    expect((await setPool({ client: anon() }, c.boardId, poolOf(3))).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPool(c.boardId)).toEqual([])
  })

  it('the owner sets the pool; pool_size becomes its count', async () => {
    expect((await setPool(c.creator, c.boardId, poolOf(3))).error).toBeNull()
    expect(await adminPool(c.boardId)).toEqual(sorted(poolOf(3)))
    expect(await poolSize(c.boardId)).toBe(3)
  })

  it('a second set is refused with pool_set and keeps the first snapshot', async () => {
    const { error } = await setPool(c.creator, c.boardId, poolOf(5))
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(POOL_SET)
    expect(await adminPool(c.boardId)).toEqual(sorted(poolOf(3)))
    expect(await poolSize(c.boardId)).toBe(3)
  })

  it.each(['creator', 'member'] as const)('%s reads the pool', async (who) => {
    const { data, error } = await c[who].client.from('board_prompts').select('ref, text').eq('board_id', c.boardId)
    expect(error).toBeNull()
    expect(sorted(data as Prompt[])).toEqual(sorted(poolOf(3)))
  })

  for (const who of ['outsider', 'removed', 'leaver'] as const) {
    it(`${who}: reads nothing`, async () => {
      const { data, error } = await c[who].client.from('board_prompts').select('ref').eq('board_id', c.boardId)
      expect(error).toBeNull()
      expect(data).toEqual([])
    })
  }

  it('a signed-out client reads nothing', async () => {
    const { data, error } = await anon().from('board_prompts').select('ref').eq('board_id', c.boardId)
    if (error) expect(error.code).toBe(PERMISSION_DENIED)
    else expect(data).toEqual([])
  })
})

describe('board_prompts: no direct writes', () => {
  let c: Board
  beforeAll(async () => {
    c = await castBoard(settingsFor('spin'))
    expect((await setPool(c.creator, c.boardId, poolOf(2))).error).toBeNull()
  })

  it.each(['creator', 'member'] as const)('%s cannot insert, update or delete a prompt', async (who) => {
    const u: TestUser = c[who]
    const ins = await u.client.from('board_prompts').insert({ board_id: c.boardId, ref: REFS[4], text: 'mine' })
    expect(ins.error?.code).toBe(PERMISSION_DENIED)
    const upd = await u.client.from('board_prompts').update({ text: 'changed' }).eq('board_id', c.boardId)
    if (upd.error) expect(upd.error.code).toBe(PERMISSION_DENIED)
    const del = await u.client.from('board_prompts').delete().eq('board_id', c.boardId)
    if (del.error) expect(del.error.code).toBe(PERMISSION_DENIED)
    expect(await adminPool(c.boardId)).toEqual(sorted(poolOf(2)))
  })
})

describe('set_board_pool: bad input is 23514 and writes nothing', () => {
  let c: Board
  beforeAll(async () => { c = await castBoard(settingsFor('spin')) })

  it.each([
    ['empty', []],
    ['null', null],
    ['an object', { ref: REFS[0], text: 'x' }],
    ['a string element', ['colours/red']],
    ['a duplicate ref', [{ ref: REFS[0], text: 'a' }, { ref: REFS[0], text: 'b' }]],
    ['a malformed ref', [{ ref: 'not a ref!', text: 'a' }]],
    ['a missing ref', [{ text: 'a' }]],
    ['a missing text', [{ ref: REFS[0] }]],
    ['a blank text', [{ ref: REFS[0], text: '   ' }]],
    ['a 121-character text', [{ ref: REFS[0], text: 't'.repeat(121) }]],
    [`${MAX_POOL + 1} prompts`, Array.from({ length: MAX_POOL + 1 }, (_, i) => ({ ref: `deck/p${i}`, text: `P ${i}` }))],
  ])('%s', async (_label, prompts) => {
    expect((await setPool(c.creator, c.boardId, prompts)).error?.code).toBe(CHECK_VIOLATION)
    expect(await adminPool(c.boardId)).toEqual([])
  })

  it(`the positive twin: exactly ${MAX_POOL} prompts are accepted`, async () => {
    const prompts = Array.from({ length: MAX_POOL }, (_, i) => ({ ref: `deck/p${i}`, text: textOf(`p${i}`) }))
    expect((await setPool(c.creator, c.boardId, prompts)).error).toBeNull()
    expect(await poolSize(c.boardId)).toBe(MAX_POOL)
  })
})

// R2: a closed or ended Board takes no new pool, as set_member_target refuses a closed Board (42501, one error for all).
describe('set_board_pool: the Board must be open', () => {
  it.each([
    ['closed', closeBoardAsAdmin],
    ['ended', endBoard],
  ] as const)('the owner of a %s Board is refused (42501) and nothing is stored; the open Board takes it', async (_label, close) => {
    const owner = await makeUser()
    const closedId = await createBoard(owner, settingsFor('spin'))
    const openId = await createBoard(owner, settingsFor('spin'))
    await close(closedId)
    expect((await setPool({ client: owner.client }, closedId, poolOf(3))).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPool(closedId)).toEqual([])
    expect(await poolSize(closedId)).not.toBe(3)
    expect((await setPool({ client: owner.client }, openId, poolOf(3))).error).toBeNull()
    expect(await adminPool(openId)).toEqual(sorted(poolOf(3)))
  })
})
