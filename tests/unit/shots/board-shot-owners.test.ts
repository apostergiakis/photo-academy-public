import { beforeEach, describe, expect, it, vi } from 'vitest'

// B6 rework (code review MEDIUM: missing query coverage). Characterisation of boardShotOwners: who posted each Shot on one
// Board, in posting order, ids only. The client is a recorder; RLS is covered by tests/db. It pins the Board filter and the
// ordering the wall's grouping relies on, the uuid guard (no read for junk), and that a failed read throws without row data.
type Res = { data: unknown; error: { code: string; message: string } | null }
const db = vi.hoisted(() => ({
  res: { data: [], error: null } as Res,
  clients: 0,
  call: null as null | { table: string; select: string; eqs: [string, unknown][]; orders: unknown[][] },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    db.clients += 1
    return {
      from: (table: string) => {
        const call = { table, select: '', eqs: [] as [string, unknown][], orders: [] as unknown[][] }
        db.call = call
        const q = {
          select: (s: string) => ((call.select = s), q),
          eq: (c: string, v: unknown) => (call.eqs.push([c, v]), q),
          order: (...a: unknown[]) => (call.orders.push(a), q),
          then: (ok: (v: Res) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(db.res).then(ok, ko),
        }
        return q
      },
    }
  },
}))

const { boardShotOwners } = await import('@/domains/shots')

const BOARD = '33333333-3333-4333-8333-333333333333'
const ANNA = '00000000-0000-4000-8000-0000000000a1'
const BEN = '00000000-0000-4000-8000-0000000000b2'
const CELL = '55555555-5555-4555-8555-5555555555c1'

beforeEach(() => {
  db.res = { data: [], error: null }
  db.clients = 0
  db.call = null
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('boardShotOwners', () => {
  it('reads the Shots linked to this Board only, oldest first with id as the tie-break', async () => {
    await boardShotOwners(BOARD)
    expect(db.call).toMatchObject({ table: 'shots', eqs: [['shot_links.board_id', BOARD]], orders: [['created_at'], ['id']] })
    expect(db.call?.select).toContain('shot_links!inner(')
    expect(db.call?.select).toContain('board_id')
  })
  it('maps each row to its id, owner and the cell its link carries (null for none), in the order the read returned them, and nothing else', async () => {
    // B7: the card needs the link's cell. A row whose link has no board_cell_id key at all reads as null, never undefined.
    db.res = {
      data: [
        { id: 's1', owner_id: BEN, shot_links: [{ board_id: BOARD, board_cell_id: CELL }] },
        { id: 's2', owner_id: ANNA, shot_links: [{ board_id: BOARD, board_cell_id: null }] },
        { id: 's3', owner_id: ANNA, shot_links: [{ board_id: BOARD }] },
      ],
      error: null,
    }
    expect(await boardShotOwners(BOARD)).toEqual([
      { id: 's1', ownerId: BEN, cellId: CELL }, { id: 's2', ownerId: ANNA, cellId: null }, { id: 's3', ownerId: ANNA, cellId: null },
    ])
  })
  it('selects the link\'s board_cell_id next to its board_id, still filtered to this Board', async () => {
    await boardShotOwners(BOARD)
    expect(db.call?.select).toContain('board_cell_id')
    expect(db.call?.eqs).toEqual([['shot_links.board_id', BOARD]])
  })
  it('a row with no links (nothing to read a cell from) maps to a null cell', async () => {
    db.res = { data: [{ id: 's1', owner_id: BEN, shot_links: [] }], error: null }
    expect(await boardShotOwners(BOARD)).toEqual([{ id: 's1', ownerId: BEN, cellId: null }])
  })
  it('gives [] for a Board nobody posted to', async () => {
    expect(await boardShotOwners(BOARD)).toEqual([])
  })
  it.each([['a non-uuid', 'nope'], ['undefined', undefined], ['null', null], ['a number', 7], ['an object', { id: BOARD }], ['an array', [BOARD]], ['empty', '']])(
    'gives [] for %s without reading anything',
    async (_n, input) => {
      expect(await boardShotOwners(input)).toEqual([])
      expect(db.clients).toBe(0)
    },
  )
  it('throws without row data or database text when the read fails, and logs only the code', async () => {
    db.res = { data: null, error: { code: 'XX007', message: 'secret row detail: SELECT * FROM shots' } }
    const e = await boardShotOwners(BOARD).then(() => null, (x: unknown) => x as Error)
    expect(e).toBeInstanceOf(Error)
    expect(e?.message).toBe('boardShotOwners failed')
    expect(e?.message).not.toMatch(/secret|SELECT/)
    expect(console.error).toHaveBeenCalledWith('boardShotOwners failed', { code: 'XX007' })
  })
})
