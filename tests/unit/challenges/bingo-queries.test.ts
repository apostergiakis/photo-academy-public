import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (B7, design spec B7-bingo.md §7 "Changed: server/board-queries.ts"): `boardCells` is a stub that throws, and
// `boardDetail` does not return the Board's target mode and card size yet. The Supabase client is a recorder with a canned
// result per table (RLS is covered by tests/db/boards-rls.test.ts: board_cells "members read", no write policy); these pin which
// Board each read is filtered by, the order, how rows map, and that a failed read throws the error code only. No migration and
// no new table in B7, so there is no new RLS test.
type Res = { data: unknown; error: { code: string; message: string } | null }
type Call = { table: string; select: string; eqs: [string, unknown][]; orders: unknown[][] }
const db = vi.hoisted(() => ({ byTable: {} as Record<string, Res>, calls: [] as Call[], clients: 0 }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    db.clients += 1
    return {
      from: (table: string) => {
        const call: Call = { table, select: '', eqs: [], orders: [] }
        db.calls.push(call)
        const res = () => db.byTable[table] ?? { data: [], error: null }
        const q = {
          select: (s: string) => ((call.select = s), q),
          eq: (c: string, v: unknown) => (call.eqs.push([c, v]), q),
          order: (...a: unknown[]) => (call.orders.push(a), q),
          maybeSingle: () => Promise.resolve(res()),
          then: (ok: (v: Res) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(res()).then(ok, ko),
        }
        return q
      },
    }
  },
}))

const { boardCells, boardDetail } = await import('@/domains/challenges/server/board-queries')

const BOARD = '66666666-6666-4666-8666-666666666666'
const ok = (data: unknown): Res => ({ data, error: null })
const bad = (code = 'XX000'): Res => ({ data: null, error: { code, message: 'secret row detail: SELECT * FROM board_cells' } })
const thrown = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as Error)
const cellRow = (n: number, text = `Prompt ${n}`) => ({ id: `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`, position: n, prompt_text: text, prompt_ref: `colours/k${n}`, board_id: BOARD })

beforeEach(() => {
  db.byTable = {}
  db.calls = []
  db.clients = 0
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('boardCells', () => {
  it('reads this Board\'s cells from board_cells, in position order', async () => {
    db.byTable.board_cells = ok([cellRow(0)])
    await boardCells(BOARD)
    expect(db.calls).toHaveLength(1)
    expect(db.calls[0]).toMatchObject({ table: 'board_cells', eqs: [['board_id', BOARD]] })
    expect(db.calls[0]!.orders.map((o) => o[0])).toEqual(['position'])
    expect(db.calls[0]!.orders.every((o) => (o[1] as { ascending?: boolean } | undefined)?.ascending !== false)).toBe(true)
  })
  it('selects only what the card needs: the id, the position and the Prompt text, not the ref or the Board id', async () => {
    db.byTable.board_cells = ok([])
    await boardCells(BOARD)
    const cols = db.calls[0]!.select.split(',').map((c) => c.trim())
    expect(cols).toEqual(expect.arrayContaining(['id', 'position', 'prompt_text']))
    expect(cols).not.toContain('prompt_ref')
    expect(cols).not.toContain('*')
  })
  it('maps each row to { id, position, text } and nothing else, keeping the order read', async () => {
    db.byTable.board_cells = ok([cellRow(0, 'Something red'), cellRow(1, 'Window light'), cellRow(2, '<b>Not markup</b>')])
    expect(await boardCells(BOARD)).toEqual([
      { id: cellRow(0).id, position: 0, text: 'Something red' },
      { id: cellRow(1).id, position: 1, text: 'Window light' },
      { id: cellRow(2).id, position: 2, text: '<b>Not markup</b>' }, // text stays text: escaping is the renderer's job
    ])
  })
  it('gives [] for a Board with no cells (a non-grid Board, or one RLS hides)', async () => {
    expect(await boardCells(BOARD)).toEqual([])
  })
  it('throws the error code only, never row data or database text, and logs nothing sensitive', async () => {
    db.byTable.board_cells = bad('XX007')
    const e = await thrown(boardCells(BOARD))
    expect(e).toBeInstanceOf(Error)
    expect(e?.message).toContain('XX007')
    expect(e?.message).not.toMatch(/secret|SELECT/)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/secret|SELECT/)
  })
  it('uses the signed-in user\'s client (one createClient call): no service-role read of a card', async () => {
    await boardCells(BOARD)
    expect(db.clients).toBe(1)
  })
})

describe('boardDetail: target mode and card size', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: BOARD, owner_id: '00000000-0000-4000-8000-0000000000a1', name: 'Sunday walk', shared_target_text: null, shots_required: 3,
    ends_at: null, closed_at: null, timer_minutes: null, board_members: [{ count: 2 }], target_mode: 'grid', grid_size: 3, ...over,
  })
  it('selects target_mode and grid_size', async () => {
    db.byTable.boards = ok(row())
    await boardDetail(BOARD)
    expect(db.calls[0]!.select).toContain('target_mode')
    expect(db.calls[0]!.select).toContain('grid_size')
  })
  it('returns a grid Board as targetMode "grid" with its gridSize', async () => {
    db.byTable.boards = ok(row())
    expect(await boardDetail(BOARD)).toMatchObject({ targetMode: 'grid', gridSize: 3 })
    db.byTable.boards = ok(row({ grid_size: 5 }))
    expect(await boardDetail(BOARD)).toMatchObject({ targetMode: 'grid', gridSize: 5 })
  })
  it('returns the other modes with a null gridSize', async () => {
    for (const targetMode of ['same', 'separate']) {
      db.byTable.boards = ok(row({ target_mode: targetMode, grid_size: null }))
      expect(await boardDetail(BOARD)).toMatchObject({ targetMode, gridSize: null })
    }
  })
  it('still returns what the page already reads (name, owner, members, closed)', async () => {
    db.byTable.boards = ok(row())
    expect(await boardDetail(BOARD)).toMatchObject({ id: BOARD, name: 'Sunday walk', members: 2, closed: false, shotsRequired: 3 })
  })
  it('is still null for an absent Board', async () => {
    db.byTable.boards = ok(null)
    expect(await boardDetail(BOARD)).toBeNull()
  })
})
