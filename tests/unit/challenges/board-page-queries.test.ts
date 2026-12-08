import { beforeEach, describe, expect, it, vi } from 'vitest'

// B6 rework (code review MEDIUM: missing query coverage). Characterisation: passes on the current code by design. The Supabase
// client is a recorder with a canned result per table (RLS itself is covered by tests/db): these pin which Board and which
// viewer each read is filtered by, how rows map, and that a failed read throws the error code only, never row data or DB text.
type Res = { data: unknown; error: { code: string; message: string } | null }
type Call = { table: string; select: string; eqs: [string, unknown][]; ins: [string, unknown][]; nots: unknown[][]; orders: unknown[][] }
const db = vi.hoisted(() => ({
  byTable: {} as Record<string, Res>,
  rpc: { data: [], error: null } as Res,
  rpcCalls: [] as { fn: string; args: unknown }[],
  calls: [] as Call[],
  clients: 0,
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    db.clients += 1
    return {
      rpc: (fn: string, args: unknown) => (db.rpcCalls.push({ fn, args }), Promise.resolve(db.rpc)),
      from: (table: string) => {
        const call: Call = { table, select: '', eqs: [], ins: [], nots: [], orders: [] }
        db.calls.push(call)
        const res = () => db.byTable[table] ?? { data: [], error: null }
        const q = {
          select: (s: string) => ((call.select = s), q),
          eq: (c: string, v: unknown) => (call.eqs.push([c, v]), q),
          in: (c: string, v: unknown) => (call.ins.push([c, v]), q),
          not: (...a: unknown[]) => (call.nots.push(a), q),
          order: (...a: unknown[]) => (call.orders.push(a), q),
          maybeSingle: () => Promise.resolve(res()),
          then: (ok: (v: Res) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(res()).then(ok, ko),
        }
        return q
      },
    }
  },
}))

const { boardMemberName, boardNames, boardRoster, boardRowExtras, boardTimerEnd } = await import('@/domains/challenges/server/board-queries')

const BOARD = '33333333-3333-4333-8333-333333333333'
const OTHER_BOARD = '44444444-4444-4444-8444-444444444444'
const VIEWER = '00000000-0000-4000-8000-000000000001'
const ANNA = '00000000-0000-4000-8000-0000000000a1'
const BEN = '00000000-0000-4000-8000-0000000000b2'
const ok = (data: unknown): Res => ({ data, error: null })
const bad = (code = 'XX000'): Res => ({ data: null, error: { code, message: 'secret row detail: SELECT * FROM boards' } })
const callsTo = (table: string) => db.calls.filter((c) => c.table === table)
const thrown = async (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as Error)
const expectCodeOnly = (e: Error | null, what: string, code: string) => {
  expect(e).toBeInstanceOf(Error)
  expect(e?.message).toBe(`${what} failed (${code})`)
  expect(e?.message).not.toMatch(/secret|SELECT/)
}

beforeEach(() => {
  db.byTable = {}
  db.rpc = ok([])
  db.rpcCalls = []
  db.calls = []
  db.clients = 0
})

describe('boardRoster', () => {
  const rows = [
    { user_id: ANNA, joined_at: '2026-10-17T09:00:00Z' },
    { user_id: BEN, joined_at: '2026-10-17T09:10:00Z' },
  ]
  it('reads this Board\'s members and this Board\'s names, nothing else', async () => {
    db.byTable.board_members = ok(rows)
    await boardRoster(BOARD)
    expect(db.calls).toHaveLength(1)
    expect(db.calls[0]).toMatchObject({ table: 'board_members', select: 'user_id, joined_at', eqs: [['board_id', BOARD]] })
    expect(db.rpcCalls).toEqual([{ fn: 'board_member_names', args: { p_board_id: BOARD } }])
  })
  it('joins each member to their display name, with no target and no Shot', async () => {
    db.byTable.board_members = ok(rows)
    db.rpc = ok([{ user_id: ANNA, username: 'anna_k', display_name: 'Anna' }])
    expect(await boardRoster(BOARD)).toEqual([
      { userId: ANNA, username: 'anna_k', displayName: 'Anna', joinedAt: '2026-10-17T09:00:00Z', targetText: null, hasShot: false },
      { userId: BEN, username: null, displayName: null, joinedAt: '2026-10-17T09:10:00Z', targetText: null, hasShot: false },
    ])
  })
  it('a member with a null display name stays null; a name for a user who is not a member adds no row', async () => {
    db.byTable.board_members = ok([rows[1]])
    db.rpc = ok([{ user_id: BEN, display_name: null }, { user_id: ANNA, display_name: 'Anna' }])
    const roster = await boardRoster(BOARD)
    expect(roster.map((m) => [m.userId, m.displayName])).toEqual([[BEN, null]])
  })
  it('an empty Board gives an empty roster', async () => {
    expect(await boardRoster(BOARD)).toEqual([])
  })
  it('throws the error code only when the members read fails, and when the names read fails', async () => {
    db.byTable.board_members = bad('XX001')
    expectCodeOnly(await thrown(boardRoster(BOARD)), 'boardRoster', 'XX001')
    db.byTable.board_members = ok(rows)
    db.rpc = bad('XX002')
    expectCodeOnly(await thrown(boardRoster(BOARD)), 'boardRoster', 'XX002')
  })
})

describe('boardRowExtras', () => {
  const boards = [
    { id: BOARD, target_mode: 'separate', shots_required: 3, shared_target_text: null },
    { id: OTHER_BOARD, target_mode: 'same', shots_required: 2, shared_target_text: 'Window light' },
  ]
  it('reads the viewer\'s own memberships and own Shots linked to a Board, and every Board RLS shows (the list is theirs already)', async () => {
    await boardRowExtras(VIEWER)
    expect(callsTo('boards')[0]?.eqs).toEqual([])
    expect(callsTo('board_members')[0]).toMatchObject({ eqs: [['user_id', VIEWER]] })
    expect(callsTo('shots')[0]?.eqs).toEqual([['owner_id', VIEWER]])
    expect(callsTo('shots')[0]?.nots).toEqual([['shot_links.board_id', 'is', null]])
    expect(callsTo('shots')[0]?.select).toContain('shot_links!inner(board_id)')
  })
  it('a separate-targets Board shows the viewer\'s own target and a same-target Board the shared one', async () => {
    db.byTable.boards = ok(boards)
    db.byTable.board_members = ok([{ board_id: BOARD, target_text: 'Something red' }, { board_id: OTHER_BOARD, target_text: 'ignored' }])
    const extras = await boardRowExtras(VIEWER)
    expect(extras.get(BOARD)).toEqual({ mode: 'separate', required: 3, targetText: 'Something red', mine: 0 })
    expect(extras.get(OTHER_BOARD)).toEqual({ mode: 'same', required: 2, targetText: 'Window light', mine: 0 })
  })
  it('a separate-targets Board with no target yet is null, never another Board\'s target or the shared text', async () => {
    db.byTable.boards = ok([{ ...boards[0]!, shared_target_text: 'leak?' }])
    db.byTable.board_members = ok([{ board_id: OTHER_BOARD, target_text: 'Not this Board' }])
    expect((await boardRowExtras(VIEWER)).get(BOARD)?.targetText).toBeNull()
  })
  it('counts the viewer\'s Shots per Board, by link, ignoring links to no Board', async () => {
    db.byTable.boards = ok(boards)
    db.byTable.shots = ok([
      { shot_links: [{ board_id: BOARD }] },
      { shot_links: [{ board_id: BOARD }, { board_id: OTHER_BOARD }] }, // one Shot on two Boards counts on each
      { shot_links: [{ board_id: null }] },
    ])
    const extras = await boardRowExtras(VIEWER)
    expect(extras.get(BOARD)?.mine).toBe(2)
    expect(extras.get(OTHER_BOARD)?.mine).toBe(1)
  })
  it('keeps Bingo (grid) as grid, and reads any other or unknown target_mode as same', async () => {
    db.byTable.boards = ok([
      { id: 'g', target_mode: 'grid', shots_required: 9, shared_target_text: null },
      { id: 'x', target_mode: 'surprise', shots_required: 1, shared_target_text: 'T' },
    ])
    const extras = await boardRowExtras(VIEWER)
    expect(extras.get('g')?.mode).toBe('grid')
    expect(extras.get('x')?.mode).toBe('same')
  })
  it('a Board the viewer is in with no Shots counts 0, and a viewer with no Boards gives an empty map', async () => {
    db.byTable.boards = ok([boards[0]])
    expect((await boardRowExtras(VIEWER)).get(BOARD)?.mine).toBe(0)
    db.byTable.boards = ok([])
    expect((await boardRowExtras(VIEWER)).size).toBe(0)
  })
  it('throws the error code only when any of the three reads fails', async () => {
    for (const table of ['boards', 'board_members', 'shots']) {
      db.byTable = { [table]: bad('XX003') }
      expectCodeOnly(await thrown(boardRowExtras(VIEWER)), 'boardRowExtras', 'XX003')
    }
  })
})

describe('boardMemberName', () => {
  it('asks for this Board\'s names only', async () => {
    await boardMemberName(BOARD, ANNA)
    expect(db.rpcCalls).toEqual([{ fn: 'board_member_names', args: { p_board_id: BOARD } }])
    expect(db.calls).toEqual([])
  })
  it('returns the named member\'s display name, not another member\'s', async () => {
    db.rpc = ok([{ user_id: BEN, display_name: 'Ben' }, { user_id: ANNA, display_name: 'Anna' }])
    expect(await boardMemberName(BOARD, ANNA)).toBe('Anna')
    expect(await boardMemberName(BOARD, BEN)).toBe('Ben')
  })
  it('falls back to the username when the member set no display name (DL-0055)', async () => {
    db.rpc = ok([{ user_id: ANNA, username: 'anna_k', display_name: null }, { user_id: BEN, username: 'ben', display_name: 'Ben' }])
    expect(await boardMemberName(BOARD, ANNA)).toBe('anna_k')
    expect(await boardMemberName(BOARD, BEN)).toBe('Ben')
  })
  it('is null when the member has neither name, when they are not in the list, and when the viewer is no member (empty list)', async () => {
    db.rpc = ok([{ user_id: ANNA, username: null, display_name: null }])
    expect(await boardMemberName(BOARD, ANNA)).toBeNull()
    expect(await boardMemberName(BOARD, BEN)).toBeNull()
    expect(await boardMemberName(BOARD, VIEWER)).toBeNull()
    db.rpc = ok([])
    expect(await boardMemberName(BOARD, ANNA)).toBeNull()
  })
  it('throws the error code only when the read fails', async () => {
    db.rpc = bad('XX004')
    expectCodeOnly(await thrown(boardMemberName(BOARD, ANNA)), 'boardMemberName', 'XX004')
  })
})

describe('boardNames', () => {
  it('reads exactly the ids it is given, and returns id and name', async () => {
    db.byTable.boards = ok([{ id: BOARD, name: 'Sunday walk' }])
    expect(await boardNames([BOARD, OTHER_BOARD])).toEqual([{ id: BOARD, name: 'Sunday walk' }])
    expect(db.calls[0]).toMatchObject({ table: 'boards', select: 'id, name', ins: [['id', [BOARD, OTHER_BOARD]]] })
  })
  it('returns only what RLS gave back: a Board the user is not in is simply absent', async () => {
    db.byTable.boards = ok([])
    expect(await boardNames([OTHER_BOARD])).toEqual([])
  })
  it('reads nothing for no ids', async () => {
    expect(await boardNames([])).toEqual([])
    expect(db.clients).toBe(0)
    expect(db.calls).toEqual([])
  })
  it('throws the error code only when the read fails', async () => {
    db.byTable.boards = bad('XX005')
    expectCodeOnly(await thrown(boardNames([BOARD])), 'boardNames', 'XX005')
  })
})

describe('boardTimerEnd', () => {
  it('reads this Board\'s creation time and timer minutes by id', async () => {
    db.byTable.boards = ok({ created_at: '2026-10-17T10:00:00Z', timer_minutes: 60 })
    await boardTimerEnd(BOARD)
    expect(db.calls[0]).toMatchObject({ table: 'boards', select: 'created_at, timer_minutes', eqs: [['id', BOARD]] })
  })
  it('is the creation time plus the timer minutes, as an ISO instant (counted from creation, not from now)', async () => {
    db.byTable.boards = ok({ created_at: '2026-10-17T10:00:00Z', timer_minutes: 90 })
    expect(await boardTimerEnd(BOARD)).toBe('2026-10-17T11:30:00.000Z')
  })
  it('is null for a Board with no timer, and for an absent or foreign Board', async () => {
    db.byTable.boards = ok({ created_at: '2026-10-17T10:00:00Z', timer_minutes: null })
    expect(await boardTimerEnd(BOARD)).toBeNull()
    db.byTable.boards = ok(null)
    expect(await boardTimerEnd(BOARD)).toBeNull()
  })
  it('throws the error code only when the read fails', async () => {
    db.byTable.boards = bad('XX006')
    expectCodeOnly(await thrown(boardTimerEnd(BOARD)), 'boardTimerEnd', 'XX006')
  })
})
