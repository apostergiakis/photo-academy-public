import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadBuiltinDecks } from '@/domains/challenges/server/builtin-decks'
import { FIXTURE_NOW } from '../../fixtures/board-settings'

// Red first (B5): challenges/server/targets.ts exports throwing stubs; createBoardAction and joinBoardAction do not draw yet.
// Contract (b5-contract.md; D1 to D6):
//   drawTargetAction({ boardId, memberId }) / setTargetAction({ boardId, memberId, ref }) / startSwapAction({ boardId })
//     -> { ok: true } | { ok: false; error: 'not_allowed' | 'locked' | 'invalid' | 'unavailable' }
//   every action: getUser() first, Zod on the input. R1 (security audit): the DRAW MOVES INTO SQL. The TS side sends no ref and no
//   text for a drawn source and reads no deck.
//   set_member_target(p_board_id, p_member_id, p_ref = null for spin/self/swap | a pool ref for creator, p_source = boards.assign_mode);
//   start_swap(p_board_id) with no pairs; set_board_pool(p_board_id, [{ref, text}]) right after create_board (separate Boards).
//   errcodes: 42501 -> not_allowed; P0001 target_locked / swap_started -> locked; P0001 pool_empty, 40P01, unknown -> unavailable;
//   23514 / 22P02 -> invalid.
//   joinBoardAction / createBoardAction in spin mode draw after the RPC; a failed draw never fails the join or create.
// The Supabase stub is query-shape agnostic: any chain on from(table) resolves to canned rows (single() gives the first).
type Err = { code: string; message: string }
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  rpcResults: {} as Record<string, ({ data: unknown; error: Err | null })[]>,
  tables: {} as Record<string, unknown[]>,
  reads: [] as string[],
  throwOnFrom: false,
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: db.user }, error: db.user ? null : { message: 'no session' } }) },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      db.rpcCalls.push({ fn, args })
      const queue = db.rpcResults[fn] ?? []
      return queue.length > 1 ? queue.shift()! : (queue[0] ?? { data: null, error: null })
    },
    from: (table: string) => {
      if (db.throwOnFrom) throw new Error('boom')
      db.reads.push(table)
      const rows = db.tables[table] ?? []
      const builder: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'neq', 'in', 'not', 'is', 'order', 'limit', 'match', 'filter']) builder[m] = () => builder
      builder.single = async () => (rows[0] ? { data: rows[0], error: null } : { data: null, error: { code: 'PGRST116', message: 'no rows' } })
      builder.maybeSingle = async () => ({ data: rows[0] ?? null, error: null })
      builder.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok, ko)
      return builder
    },
  }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const catalog = vi.hoisted(() => {
  const textOf = (slug: string, key: string) => `Server text ${slug} ${key}`
  const deck = (slug: string, keys: string[], kind: 'prompt' | 'modifier' = 'prompt') => ({
    slug, title: slug, kind, summary: 's', prompts: keys.map((key) => ({ key, text: textOf(slug, key), phoneText: `Phone ${textOf(slug, key)}` })),
  })
  return {
    textOf,
    decks: [deck('colours', ['red', 'blue', 'green']), deck('subjects', ['red', 'blue']), deck('modifiers', ['close', 'far'], 'modifier')],
  }
})
vi.mock('@/domains/challenges/server/builtin-decks', () => ({ loadBuiltinDecks: vi.fn(async () => catalog.decks) }))
vi.mock('@/domains/learning/server/catalog', () => ({ loadCatalog: vi.fn(async () => ({ lessons: [] })) }))

const { drawTargetAction, setTargetAction, startSwapAction } = await import('@/domains/challenges/server/targets')
const { createBoardAction, joinBoardAction } = await import('@/domains/challenges/server/create-board')

const USER = '00000000-0000-4000-8000-000000000001'
const MEMBER = '00000000-0000-4000-8000-000000000002'
const BOARD = '33333333-3333-4333-8333-333333333333'
const USER_DECK = '44444444-4444-4444-8444-444444444444'
const CODE = 'abcdef0123456789abcd'
const DAY = 86_400_000

const boardRow = (over: Record<string, unknown> = {}) => ({
  id: BOARD, owner_id: USER, assign_mode: 'spin', target_mode: 'separate', template: 'plain', deck_refs: ['colours'], pool_size: 3, closed_at: null, ...over,
})
const member = (user_id: string, target_ref: string | null = null, i = 0) => ({
  user_id, target_ref, target_text: target_ref && 'x', joined_at: new Date(Date.UTC(2026, 9, 17, 10, i)).toISOString(),
})
const setBoard = (over: Record<string, unknown> = {}, members = [member(USER, null, 0), member(MEMBER, null, 1)]) => {
  db.tables.boards = [boardRow(over)]
  db.tables.board_members = members
}
const calls = (fn: string) => db.rpcCalls.filter((c) => c.fn === fn)
const targetCalls = () => calls('set_member_target')
const failWith = (fn: string, code: string, message = 'secret sql detail') => {
  db.rpcResults[fn] = [{ data: null, error: { code, message } }]
}
const textOfRef = (ref: string) => {
  const [deck, key] = ref.split('/') as [string, string]
  return catalog.textOf(deck, key)
}
const bad = (v: unknown) => v as never

let logged: unknown[][]
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FIXTURE_NOW)
  db.user = { id: USER }
  db.rpcCalls = []
  db.rpcResults = {}
  db.tables = {}
  db.reads = []
  db.throwOnFrom = false
  setBoard()
  vi.mocked(loadBuiltinDecks).mockReset().mockImplementation(async () => catalog.decks as never)
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('every action: authentication and input', () => {
  const actions = [
    ['drawTargetAction', () => drawTargetAction({ boardId: BOARD, memberId: MEMBER })],
    ['setTargetAction', () => setTargetAction({ boardId: BOARD, memberId: MEMBER, ref: 'colours/red' })],
    ['startSwapAction', () => startSwapAction({ boardId: BOARD })],
  ] as const

  it.each(actions)('%s: a signed-out caller is not_allowed and nothing is read or called', async (_n, run) => {
    db.user = null
    expect(await run()).toEqual({ ok: false, error: 'not_allowed' })
    expect(db.rpcCalls).toEqual([])
    expect(db.reads).toEqual([])
  })

  it.each([
    ['a non-uuid boardId', { boardId: 'nope', memberId: MEMBER }],
    ['a non-uuid memberId', { boardId: BOARD, memberId: 'nope' }],
    ['a missing memberId', { boardId: BOARD }],
    ['numbers for ids', { boardId: 1, memberId: 2 }],
    ['null', null],
    ['a string', 'x'],
    ['an array', [BOARD, MEMBER]],
  ])('drawTargetAction rejects %s as invalid and calls nothing', async (_n, input) => {
    expect(await drawTargetAction(bad(input))).toEqual({ ok: false, error: 'invalid' })
    expect(db.rpcCalls).toEqual([])
  })

  it.each([
    ['a non-uuid boardId', { boardId: 'nope', memberId: MEMBER, ref: 'colours/red' }],
    ['a non-uuid memberId', { boardId: BOARD, memberId: 'nope', ref: 'colours/red' }],
    ['a missing ref', { boardId: BOARD, memberId: MEMBER }],
    ['an empty ref', { boardId: BOARD, memberId: MEMBER, ref: '' }],
    ['a numeric ref', { boardId: BOARD, memberId: MEMBER, ref: 7 }],
    ['an oversized ref', { boardId: BOARD, memberId: MEMBER, ref: 'c'.repeat(5000) }],
    ['null', null],
  ])('setTargetAction rejects %s as invalid and calls nothing', async (_n, input) => {
    setBoard({ assign_mode: 'creator' })
    expect(await setTargetAction(bad(input))).toEqual({ ok: false, error: 'invalid' })
    expect(db.rpcCalls).toEqual([])
  })

  it.each([[{ boardId: 'nope' }], [{}], [null], ['x'], [{ boardId: 5 }]])('startSwapAction rejects %j as invalid and calls nothing', async (input) => {
    expect(await startSwapAction(bad(input))).toEqual({ ok: false, error: 'invalid' })
    expect(db.rpcCalls).toEqual([])
  })
})

describe('drawTargetAction: spin, self and swap ask SQL to draw (R1)', () => {
  it.each(['spin', 'self', 'swap'])('%s mode: one set_member_target call with no ref and no text, and the Board assign mode as source', async (mode) => {
    setBoard({ assign_mode: mode, template: mode === 'swap' ? 'blind_swap' : 'plain' })
    expect(await drawTargetAction({ boardId: BOARD, memberId: MEMBER })).toEqual({ ok: true })
    expect(targetCalls()).toHaveLength(1)
    expect(targetCalls()[0]!.args).toEqual({ p_board_id: BOARD, p_member_id: MEMBER, p_source: mode })
  })

  it('reads no deck and draws nothing in TypeScript', async () => {
    setBoard({ deck_refs: [USER_DECK, 'colours'] })
    await drawTargetAction({ boardId: BOARD, memberId: MEMBER })
    expect(loadBuiltinDecks).not.toHaveBeenCalled()
    expect(db.reads).not.toContain('decks')
    expect(db.reads).not.toContain('prompts')
  })

  it('a Board with the same target (no assign mode) is refused without an RPC', async () => {
    setBoard({ assign_mode: null, target_mode: 'same' })
    expect((await drawTargetAction({ boardId: BOARD, memberId: MEMBER })).ok).toBe(false)
    expect(targetCalls()).toEqual([])
  })

  it('a creator-mode Board is not_allowed without an RPC (the creator picks with setTargetAction)', async () => {
    setBoard({ assign_mode: 'creator' })
    expect(await drawTargetAction({ boardId: BOARD, memberId: MEMBER })).toEqual({ ok: false, error: 'not_allowed' })
    expect(targetCalls()).toEqual([])
  })

  it('a Board the caller cannot read (RLS returns no row) is not_allowed without an RPC', async () => {
    db.tables.boards = []
    expect(await drawTargetAction({ boardId: BOARD, memberId: MEMBER })).toEqual({ ok: false, error: 'not_allowed' })
    expect(targetCalls()).toEqual([])
  })

  it('never sends client-chosen text or refs: the action takes ids only', async () => {
    await drawTargetAction(bad({ boardId: BOARD, memberId: MEMBER, ref: 'subjects/red', text: 'forged' }))
    for (const c of targetCalls()) expect(c.args).toEqual({ p_board_id: BOARD, p_member_id: MEMBER, p_source: 'spin' })
  })

  describe('pool recovery: the owner re-snapshots a missing pool and draws once more (R2)', () => {
    const poolEmpty = { data: null, error: { code: 'P0001', message: 'pool_empty' } }
    const ok = { data: null, error: null }
    const colours = ['colours/red', 'colours/blue', 'colours/green'].map((ref) => ({ ref, text: textOfRef(ref) }))

    it('owner on pool_empty: set_board_pool from the Board deck_refs, then the draw is retried once and succeeds', async () => {
      db.rpcResults.set_member_target = [poolEmpty, ok]
      expect(await drawTargetAction({ boardId: BOARD, memberId: MEMBER })).toEqual({ ok: true })
      expect(db.rpcCalls.map((c) => c.fn)).toEqual(['set_member_target', 'set_board_pool', 'set_member_target'])
      expect(calls('set_board_pool')[0]!.args).toEqual({ p_board_id: BOARD, p_prompts: colours })
      expect(targetCalls()[1]!.args).toEqual(targetCalls()[0]!.args)
    })

    it('the retry is only once: pool_empty again is unavailable after exactly two draws', async () => {
      db.rpcResults.set_member_target = [poolEmpty]
      expect(await drawTargetAction({ boardId: BOARD, memberId: MEMBER })).toEqual({ ok: false, error: 'unavailable' })
      expect(targetCalls()).toHaveLength(2)
      expect(calls('set_board_pool')).toHaveLength(1)
    })

    it('a failed re-snapshot is unavailable and the draw is not retried', async () => {
      db.rpcResults.set_member_target = [poolEmpty]
      failWith('set_board_pool', 'XX000')
      expect(await drawTargetAction({ boardId: BOARD, memberId: MEMBER })).toEqual({ ok: false, error: 'unavailable' })
      expect(targetCalls()).toHaveLength(1)
    })

    it('a non-owner on pool_empty is unavailable, with no set_board_pool call and no retry', async () => {
      setBoard({ owner_id: MEMBER })
      db.rpcResults.set_member_target = [poolEmpty]
      expect(await drawTargetAction({ boardId: BOARD, memberId: USER })).toEqual({ ok: false, error: 'unavailable' })
      expect(calls('set_board_pool')).toEqual([])
      expect(targetCalls()).toHaveLength(1)
    })

    it('the owner on another error (target_locked) does not re-snapshot', async () => {
      failWith('set_member_target', 'P0001', 'target_locked')
      expect(await drawTargetAction({ boardId: BOARD, memberId: MEMBER })).toEqual({ ok: false, error: 'locked' })
      expect(calls('set_board_pool')).toEqual([])
      expect(targetCalls()).toHaveLength(1)
    })
  })

  describe('errcode mapping', () => {
    it.each([
      ['42501', 'not allowed', 'not_allowed'],
      ['P0001', 'target_locked', 'locked'],
      // pool_empty is covered by the owner-recovery and non-owner tests above (the owner retries once).
      ['40P01', 'deadlock detected', 'unavailable'],
      ['23514', 'violates check', 'invalid'],
      ['22P02', 'invalid input syntax', 'invalid'],
      ['XX000', 'internal', 'unavailable'],
    ])('%s %s becomes %s and the DB message is never logged or returned', async (code, message, error) => {
      failWith('set_member_target', code, `${message} secret sql detail`)
      const out = await drawTargetAction({ boardId: BOARD, memberId: MEMBER })
      expect(out).toEqual({ ok: false, error })
      expect(JSON.stringify([out, logged])).not.toContain('secret sql detail')
      expect(targetCalls()).toHaveLength(1) // no retry: SQL never raises target_taken any more
    })
  })
})

describe('setTargetAction: creator mode picks a Prompt from the pool', () => {
  beforeEach(() => setBoard({ assign_mode: 'creator', deck_refs: ['colours', 'subjects'] }))

  it('sends the ref only (SQL stores its own pool text), with source creator', async () => {
    expect(await setTargetAction({ boardId: BOARD, memberId: MEMBER, ref: 'subjects/blue' })).toEqual({ ok: true })
    expect(targetCalls()).toHaveLength(1)
    expect(targetCalls()[0]!.args).toEqual({
      p_board_id: BOARD, p_member_id: MEMBER, p_ref: 'subjects/blue', p_source: 'creator',
    })
  })

  // R2: TypeScript no longer checks a ref against the built-in decks; set_member_target decides (the pool snapshot) and 23514 is invalid.
  it.each([
    ['a built-in ref on a deck not on the Board', 'single/only'],
    ['a key that is not in the deck', 'colours/purple'],
    ['a modifier deck ref', 'modifiers/close'],
    ['a user deck uuid ref', USER_DECK],
    ['free text', 'Photograph your lunch'],
    ['a ref with a stray prefix', ' colours/red'],
  ])('sends %s to SQL as it is, reads no deck, and the 23514 SQL raises is invalid', async (_n, ref) => {
    failWith('set_member_target', '23514', 'violates check secret sql detail')
    const out = await setTargetAction({ boardId: BOARD, memberId: MEMBER, ref })
    expect(out).toEqual({ ok: false, error: 'invalid' })
    expect(targetCalls()).toHaveLength(1)
    expect(targetCalls()[0]!.args).toEqual({ p_board_id: BOARD, p_member_id: MEMBER, p_ref: ref, p_source: 'creator' })
    expect(loadBuiltinDecks).not.toHaveBeenCalled()
    expect(JSON.stringify(logged)).not.toContain('secret sql detail')
  })

  it('a ref the pool holds is ok: the same call without a database error succeeds (positive twin)', async () => {
    expect(await setTargetAction({ boardId: BOARD, memberId: MEMBER, ref: 'single/only' })).toEqual({ ok: true })
    expect(loadBuiltinDecks).not.toHaveBeenCalled()
  })

  it('ignores client text: no text parameter exists', async () => {
    await setTargetAction(bad({ boardId: BOARD, memberId: MEMBER, ref: 'colours/red', text: 'forged by the client' }))
    for (const c of targetCalls()) expect(c.args).not.toHaveProperty('p_text')
  })

  it('a ref another member holds is still allowed: no-repeat applies to drawn sources only (D6)', async () => {
    setBoard({ assign_mode: 'creator', deck_refs: ['colours'] }, [member(USER, 'colours/red', 0), member(MEMBER, null, 1)])
    expect(await setTargetAction({ boardId: BOARD, memberId: MEMBER, ref: 'colours/red' })).toEqual({ ok: true })
  })

  it.each([
    ['42501', 'not_allowed'],
    ['23514', 'invalid'],
  ])('%s becomes %s', async (code, error) => {
    failWith('set_member_target', code)
    expect(await setTargetAction({ boardId: BOARD, memberId: MEMBER, ref: 'colours/red' })).toEqual({ ok: false, error })
  })

  it('target_locked (the member already has a board Shot) becomes locked', async () => {
    failWith('set_member_target', 'P0001', 'target_locked')
    expect(await setTargetAction({ boardId: BOARD, memberId: MEMBER, ref: 'colours/red' })).toEqual({ ok: false, error: 'locked' })
  })
})

describe('startSwapAction: SQL pairs the members (R1)', () => {
  beforeEach(() => setBoard({ assign_mode: 'swap', template: 'blind_swap' }, [member(USER, null, 0), member(MEMBER, null, 1)]))

  it('calls start_swap with the board id only: no pairs, no TypeScript derangement', async () => {
    expect(await startSwapAction({ boardId: BOARD })).toEqual({ ok: true })
    expect(calls('start_swap')).toHaveLength(1)
    expect(calls('start_swap')[0]!.args).toEqual({ p_board_id: BOARD })
  })

  it.each([
    ['42501', 'not_allowed'],
    ['23514', 'invalid'],
    ['40P01', 'unavailable'],
    ['XX000', 'unavailable'],
  ])('%s becomes %s', async (code, error) => {
    failWith('start_swap', code, 'secret sql detail')
    const out = await startSwapAction({ boardId: BOARD })
    expect(out).toEqual({ ok: false, error })
    expect(JSON.stringify([out, logged])).not.toContain('secret sql detail')
  })

  it('swap_started becomes locked', async () => {
    failWith('start_swap', 'P0001', 'swap_started')
    expect(await startSwapAction({ boardId: BOARD })).toEqual({ ok: false, error: 'locked' })
  })
})

describe('joinBoardAction: in spin mode the joiner gets a drawn target', () => {
  beforeEach(() => {
    db.rpcResults.join_board = [{ data: BOARD, error: null }]
    setBoard({ assign_mode: 'spin' }, [member(USER, null, 0), member(MEMBER, 'colours/red', 1)])
  })

  it('asks SQL to draw for the joiner after join_board (no ref, source spin)', async () => {
    expect(await joinBoardAction(CODE)).toEqual({ ok: true, boardId: BOARD })
    expect(db.rpcCalls.map((c) => c.fn)).toEqual(['join_board', 'set_member_target'])
    expect(targetCalls()[0]!.args).toEqual({ p_board_id: BOARD, p_member_id: USER, p_source: 'spin' })
  })

  it.each(['creator', 'self', 'swap'])('%s mode: no draw at join', async (mode) => {
    setBoard({ assign_mode: mode })
    expect(await joinBoardAction(CODE)).toEqual({ ok: true, boardId: BOARD })
    expect(targetCalls()).toEqual([])
  })

  it('a Board with the same target: no draw at join', async () => {
    setBoard({ assign_mode: null, target_mode: 'same' })
    expect(await joinBoardAction(CODE)).toEqual({ ok: true, boardId: BOARD })
    expect(targetCalls()).toEqual([])
  })

  it('a failed draw (RPC error) does not fail the join', async () => {
    failWith('set_member_target', 'P0001', 'target_locked')
    expect(await joinBoardAction(CODE)).toEqual({ ok: true, boardId: BOARD })
  })

  it('a failed draw (the Board read throws) does not fail the join', async () => {
    db.throwOnFrom = true
    expect(await joinBoardAction(CODE)).toEqual({ ok: true, boardId: BOARD })
  })

  it('a failed join never draws', async () => {
    failWith('join_board', 'P0001', 'board_code_invalid')
    expect(await joinBoardAction(CODE)).toEqual({ ok: false, error: 'board_code_invalid' })
    expect(targetCalls()).toEqual([])
  })
})

describe('createBoardAction: separate-mode Boards (B5 opens what B4 refused)', () => {
  const input = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
    name: 'Sunday walk', template: 'plain', targetMode: 'separate', assignMode: 'spin', sharedTarget: null, extraCredit: null,
    deckRefs: ['colours'], gridSize: null, shotsRequired: 3, timerMinutes: null, endsAt: new Date(FIXTURE_NOW.getTime() + 7 * DAY).toISOString(), ...over,
  })
  const created = () => calls('create_board')
  const settingsOf = () => (created()[0]!.args as { p_settings: Record<string, unknown> }).p_settings

  beforeEach(() => {
    db.rpcResults.create_board = [{ data: BOARD, error: null }]
    setBoard({ assign_mode: 'spin' }, [member(USER, null, 0)])
  })

  it('spin mode: creates the Board with no shared target, stores the pool, then asks SQL to draw for the creator', async () => {
    expect(await createBoardAction(input())).toEqual({ ok: true, boardId: BOARD })
    expect(settingsOf()).toMatchObject({ target_mode: 'separate', assign_mode: 'spin', shared_target_ref: null, shared_target_text: null, pool_size: 3 })
    expect(db.rpcCalls.map((c) => c.fn)).toEqual(['create_board', 'set_board_pool', 'set_member_target'])
    expect(targetCalls()[0]!.args).toEqual({ p_board_id: BOARD, p_member_id: USER, p_source: 'spin' })
  })

  it('stores the resolved built-in pool with the server text, distinct refs, nothing from the client', async () => {
    await createBoardAction(input({ deckRefs: ['colours', 'subjects'], pool: [{ ref: 'x/y', text: 'forged' }] }))
    const pool = calls('set_board_pool')[0]!.args
    expect(pool.p_board_id).toBe(BOARD)
    expect(pool.p_prompts).toEqual(
      ['colours/red', 'colours/blue', 'colours/green', 'subjects/red', 'subjects/blue'].map((ref) => ({ ref, text: textOfRef(ref) })),
    )
  })

  it('a failed set_board_pool does not fail the create', async () => {
    failWith('set_board_pool', 'XX000')
    expect(await createBoardAction(input())).toEqual({ ok: true, boardId: BOARD })
  })

  it('set_board_pool is retried once when it fails, and the Board is still created', async () => {
    db.rpcResults.set_board_pool = [{ data: null, error: { code: 'XX000', message: 'x' } }, { data: null, error: null }]
    expect(await createBoardAction(input())).toEqual({ ok: true, boardId: BOARD })
    expect(calls('set_board_pool')).toHaveLength(2)
    expect(calls('set_board_pool')[1]!.args).toEqual(calls('set_board_pool')[0]!.args)
  })

  it('a pool that keeps failing is tried twice only, and the create still succeeds', async () => {
    failWith('set_board_pool', 'XX000')
    expect(await createBoardAction(input())).toEqual({ ok: true, boardId: BOARD })
    expect(calls('set_board_pool')).toHaveLength(2)
  })

  it('a pool that succeeds the first time is not retried (positive twin)', async () => {
    await createBoardAction(input())
    expect(calls('set_board_pool')).toHaveLength(1)
  })

  describe('the pool cap (2000 prompts, the set_board_pool limit)', () => {
    const big = (n: number) => [{
      slug: 'huge', title: 'huge', kind: 'prompt', summary: 's',
      prompts: Array.from({ length: n }, (_, i) => ({ key: `k${i}`, text: `T ${i}`, phoneText: `T ${i}` })),
    }]

    it('more than 2000 prompts resolved is invalid and create_board is never called', async () => {
      vi.mocked(loadBuiltinDecks).mockImplementation(async () => big(2001) as never)
      expect(await createBoardAction(input({ deckRefs: ['huge'] }))).toMatchObject({ ok: false, error: 'invalid' })
      expect(db.rpcCalls).toEqual([])
    })

    it('exactly 2000 is accepted and stored (positive twin)', async () => {
      vi.mocked(loadBuiltinDecks).mockImplementation(async () => big(2000) as never)
      expect(await createBoardAction(input({ deckRefs: ['huge'] }))).toEqual({ ok: true, boardId: BOARD })
      expect(calls('create_board')).toHaveLength(1)
      expect((calls('set_board_pool')[0]!.args.p_prompts as unknown[]).length).toBe(2000)
    })
  })

  it('a Board with the same target stores no pool', async () => {
    setBoard({ assign_mode: null, target_mode: 'same' }, [member(USER, null, 0)])
    await createBoardAction(input({ targetMode: 'same', assignMode: null, sharedTarget: { ref: 'colours/red' } }))
    expect(calls('set_board_pool')).toEqual([])
  })

  it('a failed draw does not fail the create', async () => {
    failWith('set_member_target', 'XX000')
    expect(await createBoardAction(input())).toEqual({ ok: true, boardId: BOARD })
  })

  it.each(['creator', 'self'])('%s mode is accepted, the pool is stored and nothing is drawn at create', async (mode) => {
    setBoard({ assign_mode: mode }, [member(USER, null, 0)])
    expect(await createBoardAction(input({ assignMode: mode }))).toEqual({ ok: true, boardId: BOARD })
    expect(settingsOf()).toMatchObject({ target_mode: 'separate', assign_mode: mode })
    expect(calls('set_board_pool')).toHaveLength(1)
    expect(targetCalls()).toEqual([])
  })

  it('the Blind Swap template is accepted (separate, swap) and nothing is drawn at create', async () => {
    setBoard({ assign_mode: 'swap', template: 'blind_swap' }, [member(USER, null, 0)])
    expect(await createBoardAction(input({ template: 'blind_swap', assignMode: 'swap' }))).toEqual({ ok: true, boardId: BOARD })
    expect(settingsOf()).toMatchObject({ template: 'blind_swap', target_mode: 'separate', assign_mode: 'swap' })
    expect(targetCalls()).toEqual([])
  })

  it.each([
    ['swap on a plain Board', { assignMode: 'swap' }],
    ['spin with a shared target', { sharedTarget: { ref: 'colours/red' } }],
    ['a forged assign mode', { assignMode: 'hacker' }],
    ['separate without an assign mode', { assignMode: null }],
  ])('still rejects %s before any RPC', async (_n, over) => {
    expect(await createBoardAction(input(over))).toMatchObject({ ok: false, error: 'invalid' })
    expect(db.rpcCalls).toEqual([])
  })

  it('D1: a user deck uuid among the deckRefs is still rejected at create (built-in decks only)', async () => {
    expect(await createBoardAction(input({ deckRefs: ['colours', USER_DECK] }))).toMatchObject({ ok: false, error: 'invalid' })
    expect(db.rpcCalls).toEqual([])
  })
})
