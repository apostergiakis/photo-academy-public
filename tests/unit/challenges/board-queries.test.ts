import { beforeEach, describe, expect, it, vi } from 'vitest'

// Characterisation (B4 rework round 2, review M3): challenges/server/board-queries.ts exists, so these pass on the
// current code by design. The Supabase client is a recorder with a canned result per table; RLS itself is covered by
// tests/db. They pin ordering (open before closed, order kept inside each group), closed derived from closed_at or a past
// ends_at, the member count, null for an absent Board, and that a failed read throws without row data or DB text.
type Res = { data: unknown; error: { code: string; message: string } | null }
const db = vi.hoisted(() => ({
  result: { data: null, error: null } as Res,
  /** A canned result per table; a table without one falls back to `result`. */
  byTable: {} as Record<string, Res>,
  rpcResult: { data: [], error: null } as Res,
  rpcCalls: [] as { fn: string; args: unknown }[],
  calls: [] as { table: string; select: string; order?: unknown; eq?: [string, unknown]; eqs: [string, unknown][] }[],
  builtinLoads: 0,
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc: (fn: string, args: unknown) => (db.rpcCalls.push({ fn, args }), Promise.resolve(db.rpcResult)),
    from: (table: string) => {
      const call: (typeof db.calls)[number] = { table, select: '', eqs: [] }
      db.calls.push(call)
      const res = () => db.byTable[table] ?? db.result
      const q = {
        select: (s: string) => ((call.select = s), q),
        order: (...a: unknown[]) => ((call.order = a), Promise.resolve(res())),
        eq: (c: string, v: unknown) => ((call.eq = [c, v]), call.eqs.push([c, v]), q),
        maybeSingle: () => Promise.resolve(res()),
        then: (ok: (v: Res) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(res()).then(ok, ko),
      }
      return q
    },
  }),
}))
// boardPool must not read built-in deck files any more (R2): any load is a failure.
vi.mock('@/domains/challenges/server/builtin-decks', () => ({
  loadBuiltinDecks: vi.fn(async () => {
    db.builtinLoads += 1
    return []
  }),
}))

const { boardDetail, boardInviteCode, boardPool, boardTargets, myBoards } = await import('@/domains/challenges/server/board-queries')

const NOW = new Date('2026-10-17T12:00:00Z')
const PAST = '2026-10-16T12:00:00Z'
const FUTURE = '2026-10-18T12:00:00Z'
const BOARD = '33333333-3333-4333-8333-333333333333'

type Row = { id: string; name: string; ends_at: string | null; closed_at: string | null; board_members: { count: number }[] }
const row = (id: string, o: Partial<Row> = {}): Row => ({ id, name: `Board ${id}`, ends_at: null, closed_at: null, board_members: [{ count: 2 }], ...o })
const returns = (data: unknown) => (db.result = { data, error: null })
const fails = () => (db.result = { data: null, error: { code: 'XX000', message: 'secret row detail: SELECT * FROM boards' } })

beforeEach(() => {
  db.calls = []
  db.result = { data: null, error: null }
  db.byTable = {}
  db.rpcResult = { data: [], error: null }
  db.rpcCalls = []
  db.builtinLoads = 0
})

describe('myBoards', () => {
  it('reads boards newest first, with the member count embedded', async () => {
    returns([])
    await myBoards(NOW)
    expect(db.calls[0]).toMatchObject({ table: 'boards', order: ['created_at', { ascending: false }] })
    expect(db.calls[0]?.select).toContain('board_members(count)')
  })

  it('lists open Boards before closed ones and keeps the newest-first order inside each group', async () => {
    returns([row('c1', { closed_at: PAST }), row('o1'), row('c2', { closed_at: PAST }), row('o2', { ends_at: FUTURE }), row('o3')])
    expect((await myBoards(NOW)).map((b) => b.id)).toEqual(['o1', 'o2', 'o3', 'c1', 'c2'])
  })

  it('a Board with closed_at set is closed', async () => {
    returns([row('a', { closed_at: PAST, ends_at: FUTURE })])
    expect((await myBoards(NOW))[0]?.closed).toBe(true)
  })
  it('a Board whose ends_at has passed is closed even with closed_at null', async () => {
    returns([row('a', { ends_at: PAST })])
    expect((await myBoards(NOW))[0]?.closed).toBe(true)
  })
  it('a Board ending exactly now is closed', async () => {
    returns([row('a', { ends_at: NOW.toISOString() })])
    expect((await myBoards(NOW))[0]?.closed).toBe(true)
  })
  it('a Board with a future ends_at, or none, is open', async () => {
    returns([row('a', { ends_at: FUTURE }), row('b')])
    expect((await myBoards(NOW)).map((b) => b.closed)).toEqual([false, false])
  })

  it('maps id, name, ends_at and the member count', async () => {
    returns([row('a', { ends_at: FUTURE, board_members: [{ count: 7 }] })])
    expect(await myBoards(NOW)).toEqual([{ id: 'a', name: 'Board a', members: 7, endsAt: FUTURE, closed: false }])
  })
  it('an empty member embed counts 0', async () => {
    returns([row('a', { board_members: [] })])
    expect((await myBoards(NOW))[0]?.members).toBe(0)
  })
  it('no Boards gives an empty list', async () => {
    returns([])
    expect(await myBoards(NOW)).toEqual([])
  })

  it('a failed read throws with the error code only, no row data or database message', async () => {
    fails()
    const error = await myBoards(NOW).then(() => null, (e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('myBoards failed (XX000)')
    expect((error as Error).message).not.toMatch(/secret|SELECT/)
  })
})

describe('boardDetail', () => {
  const detail = (o: Partial<Row & { owner_id: string; shared_target_text: string | null; shots_required: number; extra_credit_text: string | null }> = {}) => ({
    ...row(BOARD),
    owner_id: 'owner-1',
    shared_target_text: 'Window light',
    shots_required: 3,
    extra_credit_text: null as string | null,
    ...o,
  })

  it('asks for the one Board by id', async () => {
    returns(detail())
    await boardDetail(BOARD, NOW)
    expect(db.calls[0]).toMatchObject({ table: 'boards', eq: ['id', BOARD] })
  })
  it('maps the Board and its member count', async () => {
    returns(detail({ ends_at: FUTURE, board_members: [{ count: 4 }] }))
    expect(await boardDetail(BOARD, NOW)).toEqual({
      id: BOARD,
      ownerId: 'owner-1',
      name: `Board ${BOARD}`,
      sharedTargetText: 'Window light',
      shotsRequired: 3,
      endsAt: FUTURE,
      members: 4,
      closed: false,
      extraCreditText: null,
      targetMode: 'same',
      gridSize: null,
    })
  })

  // B9: the twist is stored on the Board (boards.extra_credit_text, B2) and read with the same summary row.
  it('selects extra_credit_text with the Board summary, still one row by id', async () => {
    returns(detail())
    await boardDetail(BOARD, NOW)
    expect(db.calls).toHaveLength(1)
    expect(db.calls[0]?.select).toContain('extra_credit_text')
    expect(db.calls[0]?.select).toContain('shared_target_text') // the existing columns stay
    expect(db.calls[0]).toMatchObject({ table: 'boards', eq: ['id', BOARD] })
  })
  it('maps extra_credit_text to extraCreditText, text as stored', async () => {
    returns(detail({ extra_credit_text: 'Shoot from ground level' }))
    expect((await boardDetail(BOARD, NOW))?.extraCreditText).toBe('Shoot from ground level')
  })
  it('a Board with no extra credit has extraCreditText null, not undefined and not an empty string', async () => {
    returns(detail({ extra_credit_text: null }))
    expect((await boardDetail(BOARD, NOW))?.extraCreditText).toBeNull()
  })
  it('extra credit does not change the other fields (shotsRequired, members, closed)', async () => {
    returns(detail({ extra_credit_text: 'Take only one shot', shots_required: 5, board_members: [{ count: 2 }] }))
    expect(await boardDetail(BOARD, NOW)).toMatchObject({ shotsRequired: 5, members: 2, closed: false, extraCreditText: 'Take only one shot' })
  })
  it('an empty member embed counts 0', async () => {
    returns(detail({ board_members: [] }))
    expect((await boardDetail(BOARD, NOW))?.members).toBe(0)
  })
  it('closed comes from closed_at or from a past ends_at, and a future or absent ends_at is open', async () => {
    returns(detail({ closed_at: PAST }))
    expect((await boardDetail(BOARD, NOW))?.closed).toBe(true)
    returns(detail({ ends_at: PAST }))
    expect((await boardDetail(BOARD, NOW))?.closed).toBe(true)
    returns(detail({ ends_at: FUTURE }))
    expect((await boardDetail(BOARD, NOW))?.closed).toBe(false)
    returns(detail())
    expect((await boardDetail(BOARD, NOW))?.closed).toBe(false)
  })
  it('an absent Board, or one the user is not a member of (RLS), is null', async () => {
    returns(null)
    expect(await boardDetail(BOARD, NOW)).toBeNull()
  })
  it('a failed read throws with the error code only, no row data or database message', async () => {
    fails()
    const error = await boardDetail(BOARD, NOW).then(() => null, (e: unknown) => e)
    expect((error as Error).message).toBe('boardDetail failed (XX000)')
    expect((error as Error).message).not.toMatch(/secret|SELECT/)
  })
})

describe('boardInviteCode', () => {
  const CODE = 'abcdef0123456789abcd'
  it('returns the code for the creator', async () => {
    returns({ code: CODE })
    expect(await boardInviteCode(BOARD)).toBe(CODE)
    expect(db.calls[0]).toMatchObject({ table: 'board_codes', select: 'code', eq: ['board_id', BOARD] })
  })
  it('is null when board_codes returns no row (anyone but the creator)', async () => {
    returns(null)
    expect(await boardInviteCode(BOARD)).toBeNull()
  })
  it('a failed read throws with the error code only, never the code or the database message', async () => {
    fails()
    const error = await boardInviteCode(BOARD).then(() => null, (e: unknown) => e)
    expect((error as Error).message).toBe('boardInviteCode failed (XX000)')
    expect((error as Error).message).not.toMatch(/secret|SELECT/)
  })
})

// B5 rework R2: boardTargets is characterised (it passes on the current code); boardPool changes to read board_prompts.
describe('boardTargets', () => {
  const VIEWER = '00000000-0000-4000-8000-000000000001'
  const OTHER = '00000000-0000-4000-8000-000000000002'
  const GONE = '00000000-0000-4000-8000-000000000003'
  const boardRow = (o: Record<string, unknown> = {}) => ({
    target_mode: 'separate', assign_mode: 'spin', deck_refs: ['colours'], swap_started_at: null, ...o,
  })
  const member = (user_id: string, target_text: string | null, i: number) => ({
    user_id, target_text, joined_at: `2026-10-17T10:0${i}:00Z`,
  })
  const arrange = (o: { board?: Record<string, unknown> | null; members?: unknown[]; names?: unknown[]; shots?: unknown[]; swap?: unknown } = {}) => {
    db.byTable = {
      boards: { data: o.board === undefined ? boardRow() : o.board, error: null },
      board_members: { data: o.members ?? [member(VIEWER, 'Red', 0), member(OTHER, null, 1)], error: null },
      shots: { data: o.shots ?? [], error: null },
      board_swaps: { data: o.swap ?? null, error: null },
    }
    db.rpcResult = { data: o.names ?? [], error: null }
  }
  const reads = () => db.calls.map((c) => c.table)

  it('a Board with the same target returns early: no member, name, shot or swap read', async () => {
    arrange({ board: boardRow({ target_mode: 'same', assign_mode: null, deck_refs: ['colours', 'subjects'] }) })
    expect(await boardTargets(BOARD, VIEWER)).toEqual({ kind: 'same', mode: null, members: [], swapStarted: false, swapMemberId: null, deckRefs: ['colours', 'subjects'] })
    expect(reads()).toEqual(['boards'])
    expect(db.rpcCalls).toEqual([])
  })

  it('a separate Board reads members, names, shots and the viewer swap row (the positive twin of the early return)', async () => {
    arrange()
    await boardTargets(BOARD, VIEWER)
    expect(reads().sort()).toEqual(['board_members', 'board_swaps', 'boards', 'shots'])
    expect(db.rpcCalls).toEqual([{ fn: 'board_member_names', args: { p_board_id: BOARD } }])
  })

  it.each([
    ['spin', 'separate'],
    ['creator', 'separate'],
    ['self', 'separate'],
    ['swap', 'swap'],
  ] as const)('assign mode %s maps to mode %s and kind %s', async (assign, kind) => {
    arrange({ board: boardRow({ assign_mode: assign }) })
    expect(await boardTargets(BOARD, VIEWER)).toMatchObject({ mode: assign, kind })
  })

  it('a separate Board with an unknown assign mode is treated as one shared target', async () => {
    arrange({ board: boardRow({ assign_mode: 'hacker' }) })
    expect(await boardTargets(BOARD, VIEWER)).toMatchObject({ kind: 'same', mode: null, members: [] })
  })

  it('an absent Board (or one RLS hides) is null', async () => {
    arrange({ board: null })
    expect(await boardTargets(BOARD, VIEWER)).toBeNull()
  })

  it('swapStarted is true only when boards.swap_started_at is set', async () => {
    arrange({ board: boardRow({ assign_mode: 'swap', swap_started_at: '2026-10-17T11:00:00Z' }) })
    expect((await boardTargets(BOARD, VIEWER))?.swapStarted).toBe(true)
    arrange({ board: boardRow({ assign_mode: 'swap', swap_started_at: null }) })
    expect((await boardTargets(BOARD, VIEWER))?.swapStarted).toBe(false)
  })

  it('swapStarted does not depend on the viewer swap row', async () => {
    arrange({ board: boardRow({ assign_mode: 'swap', swap_started_at: '2026-10-17T11:00:00Z' }), swap: null })
    expect(await boardTargets(BOARD, VIEWER)).toMatchObject({ swapStarted: true, swapMemberId: null })
  })

  it('hasShot comes from the shots linked to this Board, and the read filters by that Board', async () => {
    arrange({ shots: [{ owner_id: OTHER }] })
    const t = await boardTargets(BOARD, VIEWER)
    expect(t?.members.map((m) => [m.userId, m.hasShot])).toEqual([[VIEWER, false], [OTHER, true]])
    expect(db.calls.find((c) => c.table === 'shots')?.eqs).toContainEqual(['shot_links.board_id', BOARD])
  })

  it('swapMemberId is the member of the viewer own board_swaps row, read for this Board and this viewer', async () => {
    arrange({ board: boardRow({ assign_mode: 'swap', swap_started_at: '2026-10-17T11:00:00Z' }), swap: { member_id: OTHER } })
    expect((await boardTargets(BOARD, VIEWER))?.swapMemberId).toBe(OTHER)
    const eqs = db.calls.find((c) => c.table === 'board_swaps')?.eqs
    expect(eqs).toContainEqual(['board_id', BOARD])
    expect(eqs).toContainEqual(['spinner_id', VIEWER])
  })

  it('no swap row for the viewer gives a null swapMemberId', async () => {
    arrange({ swap: null })
    expect((await boardTargets(BOARD, VIEWER))?.swapMemberId).toBeNull()
  })

  it('names and usernames come from board_member_names; nulls, or a member the RPC does not list, stay null', async () => {
    arrange({
      members: [member(VIEWER, 'Red', 0), member(OTHER, 'Blue', 1), member(GONE, null, 2)],
      names: [{ user_id: VIEWER, username: 'ada_l', display_name: 'Ada' }, { user_id: OTHER, username: 'bo', display_name: null }],
    })
    const t = await boardTargets(BOARD, VIEWER)
    expect(t?.members).toEqual([
      { userId: VIEWER, username: 'ada_l', displayName: 'Ada', joinedAt: '2026-10-17T10:00:00Z', targetText: 'Red', hasShot: false },
      { userId: OTHER, username: 'bo', displayName: null, joinedAt: '2026-10-17T10:01:00Z', targetText: 'Blue', hasShot: false },
      { userId: GONE, username: null, displayName: null, joinedAt: '2026-10-17T10:02:00Z', targetText: null, hasShot: false },
    ])
  })

  it('returns the Board deck refs untouched', async () => {
    arrange({ board: boardRow({ deck_refs: ['colours', '44444444-4444-4444-8444-444444444444'] }) })
    expect((await boardTargets(BOARD, VIEWER))?.deckRefs).toEqual(['colours', '44444444-4444-4444-8444-444444444444'])
  })

  it('a failed Board read throws with the error code only', async () => {
    arrange()
    db.byTable.boards = { data: null, error: { code: 'XX000', message: 'secret row detail' } }
    const error = await boardTargets(BOARD, VIEWER).then(() => null, (e: unknown) => e)
    expect((error as Error).message).toBe('boardTargets failed (XX000)')
  })

  it.each(['board_members', 'shots', 'board_swaps'])('a failed %s read throws with the error code only', async (table) => {
    arrange()
    db.byTable[table] = { data: null, error: { code: 'XX001', message: 'secret row detail' } }
    const error = await boardTargets(BOARD, VIEWER).then(() => null, (e: unknown) => e)
    expect((error as Error).message).toBe('boardTargets failed (XX001)')
    expect((error as Error).message).not.toMatch(/secret/)
  })

  it('a failed board_member_names read throws with the error code only', async () => {
    arrange()
    db.rpcResult = { data: null, error: { code: 'XX002', message: 'secret row detail' } }
    const error = await boardTargets(BOARD, VIEWER).then(() => null, (e: unknown) => e)
    expect((error as Error).message).toBe('boardTargets failed (XX002)')
  })
})

// R2: the creator editor reads the Board's own snapshot (board_prompts: members read it under RLS), never the deck files.
// The signature changes from boardPool(deckRefs) to boardPool(boardId); the cast keeps this file type-checking until the
// implementer changes src and the Board page, then it can be dropped.
describe('boardPool', () => {
  const pool = boardPool as unknown as (boardId: string) => Promise<{ title: string; prompts: { ref: string; text: string }[] }[]>
  const rows = [
    { ref: 'colours/red', text: 'Find red' },
    { ref: 'subjects/door', text: 'A door' },
    { ref: 'colours/blue', text: 'Find blue' },
  ]
  const byRef = (r: { ref: string }[]) => r.map((x) => x.ref).sort()

  it('reads board_prompts for that Board and groups the prompts by the deck slug of the ref', async () => {
    db.byTable.board_prompts = { data: rows, error: null }
    const decks = await pool(BOARD)
    expect(db.calls.map((c) => c.table)).toEqual(['board_prompts'])
    expect(db.calls[0]?.eqs).toContainEqual(['board_id', BOARD])
    expect(decks).toHaveLength(2)
    const prompts = decks.map((d) => d.prompts.map((p) => p.ref).sort())
    expect(prompts.sort()).toEqual([['colours/blue', 'colours/red'], ['subjects/door']])
    expect(decks.flatMap((d) => d.prompts).find((p) => p.ref === 'colours/red')).toEqual({ ref: 'colours/red', text: 'Find red' })
    for (const d of decks) expect(d.title).toMatch(/\S/)
    expect(new Set(decks.map((d) => d.title)).size).toBe(2)
    expect(byRef(decks.flatMap((d) => d.prompts))).toEqual(byRef(rows))
  })

  it('never reads a built-in deck file', async () => {
    db.byTable.board_prompts = { data: rows, error: null }
    await pool(BOARD).catch(() => undefined)
    expect(db.builtinLoads).toBe(0)
  })

  it('a Board with no snapshot gives no decks', async () => {
    db.byTable.board_prompts = { data: [], error: null }
    expect(await pool(BOARD)).toEqual([])
  })

  it('a failed read throws and carries no row data or database message', async () => {
    db.byTable.board_prompts = { data: null, error: { code: 'XX000', message: 'secret row detail' } }
    const error = await pool(BOARD).then(() => null, (e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).not.toMatch(/secret/)
  })
})
