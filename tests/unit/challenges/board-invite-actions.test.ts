import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FIXTURE_NOW } from '../../fixtures/board-settings'

// Red first (F4): create-board.ts ('use server') has none of these actions yet. They are looked up by name on the module so
// this file compiles before they exist, and a missing one fails with "<name> is not exported".
//
// PINNED CONTRACT (design spec F4 §4, F3 contract f3-contract.md; the Supabase client is a recorder with canned RPC results,
// like create-board.test.ts and targets.test.ts; the F3 wrappers in server/board-invites.ts are exercised through it, not mocked)
//   acceptBoardInviteAction(boardId: unknown)  -> { ok: true; boardId } | { ok: false; error: BoardError }
//     mirrors joinBoardAction: RPC accept_board_invite({ p_board_id }), then, on success only, the spin-mode target draw
//     (set_member_target, p_source from the Board's assign_mode); a failed draw never fails the accept.
//   declineBoardInviteAction(boardId: unknown) -> { ok: true } | { ok: false; error }      RPC decline_board_invite({ p_board_id })
//   inviteToBoardAction(boardId: unknown, username: unknown) -> { ok: true } | { ok: false; error }
//       RPC invite_to_board({ p_board_id, p_username }); the username goes through parseUsername (trim, lower-case)
//   cancelBoardInviteAction(boardId: unknown, username: unknown) -> same shape        RPC cancel_board_invite({ p_board_id, p_username })
//   Errors: a malformed id or username -> 'board_invite_invalid' and NO RPC; signed out -> 'unauthenticated' and no RPC;
//   P0001 board_invite_invalid -> 'board_invite_invalid'; 42501 -> 'forbidden'; anything else -> 'server_error'.
//   Revalidation (spec §3.2, §3.3, §4), never after an unauthenticated, server_error or locally refused call:
//     accept, decline -> revalidatePath('/boards') and revalidatePath('/', 'layout') (the nav badge), after ok only
//     invite, cancel  -> revalidatePath(`/boards/${boardId}`) after ok only
//   A stale row or a forbidden is refreshed by the client (router.refresh), never by a server revalidation (rework round 1).
//   No username, board id, board name or database message is returned in an error or written to a log.
type Err = { code: string; message: string }
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  rpcResults: {} as Record<string, { data: unknown; error: Err | null }[]>,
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
vi.mock('@/domains/challenges/server/builtin-decks', () => ({ loadBuiltinDecks: vi.fn(async () => []) }))
vi.mock('@/domains/learning/server/catalog', () => ({ loadCatalog: vi.fn(async () => ({ lessons: [] })) }))

type Action = (...args: unknown[]) => Promise<unknown>
const mod = (await import('@/domains/challenges/server/create-board')) as unknown as Record<string, Action | undefined>
const call = (name: string, ...args: unknown[]): Promise<unknown> => {
  const fn = mod[name]
  if (!fn) throw new Error(`${name} is not exported by challenges/server/create-board`)
  return fn(...args)
}
const { revalidatePath } = await import('next/cache')

const USER = '00000000-0000-4000-8000-000000000001'
const MEMBER = '00000000-0000-4000-8000-000000000002'
const BOARD = '33333333-3333-4333-8333-333333333333'
const SECRET = 'secret sql detail: relation board_invites'

const calls = (fn: string) => db.rpcCalls.filter((c) => c.fn === fn)
const failWith = (fn: string, code: string, message = SECRET) => {
  db.rpcResults[fn] = [{ data: null, error: { code, message } }]
}
const boardRow = (over: Record<string, unknown> = {}) => ({
  id: BOARD, owner_id: MEMBER, assign_mode: 'spin', target_mode: 'separate', template: 'plain', deck_refs: ['colours'], pool_size: 3, closed_at: null, ...over,
})
const member = (user_id: string, target_ref: string | null = null, i = 0) => ({
  user_id, target_ref, target_text: target_ref && 'x', joined_at: new Date(Date.UTC(2026, 9, 17, 10, i)).toISOString(),
})
const setBoard = (over: Record<string, unknown> = {}) => {
  db.tables.boards = [boardRow(over)]
  db.tables.board_members = [member(MEMBER, 'colours/red', 0), member(USER, null, 1)]
}
const revalidated = () => vi.mocked(revalidatePath).mock.calls
const refreshedBoards = () => {
  expect(revalidatePath).toHaveBeenCalledWith('/boards')
  expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
}

let logged: unknown[][]
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FIXTURE_NOW)
  vi.mocked(revalidatePath).mockClear()
  db.user = { id: USER }
  db.rpcCalls = []
  db.rpcResults = {}
  db.tables = {}
  db.reads = []
  db.throwOnFrom = false
  db.rpcResults.accept_board_invite = [{ data: BOARD, error: null }]
  setBoard()
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const BAD_IDS = [
  ['not a uuid', 'abc'],
  ['an empty string', ''],
  ['a number', 7],
  ['null', null],
  ['undefined', undefined],
  ['an array holding a uuid', [BOARD]],
  ['an object holding a uuid', { id: BOARD }],
  ['a uuid with a suffix', `${BOARD}x`],
  ['a uuid with a newline', `${BOARD}\n`],
  ['a board code', 'abcdef0123456789abcd'],
] as const

describe('acceptBoardInviteAction', () => {
  it('accepts with the board id and returns it (the client opens /boards/<id>)', async () => {
    expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: true, boardId: BOARD })
    expect(calls('accept_board_invite')).toEqual([{ fn: 'accept_board_invite', args: { p_board_id: BOARD } }])
  })

  it('returns the id the RPC returned, and only that', async () => {
    db.rpcResults.accept_board_invite = [{ data: '55555555-5555-4555-8555-555555555555', error: null }]
    expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: true, boardId: '55555555-5555-4555-8555-555555555555' })
  })

  it('a signed-out caller gets unauthenticated, with no RPC and no read', async () => {
    db.user = null
    expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.rpcCalls).toEqual([])
    expect(db.reads).toEqual([])
  })

  it.each(BAD_IDS)('an id that is %s is a board_invite_invalid, with no RPC', async (_n, id) => {
    expect(await call('acceptBoardInviteAction', id)).toEqual({ ok: false, error: 'board_invite_invalid' })
    expect(db.rpcCalls).toEqual([])
  })

  it('a stale, full, closed or unfriended invite (P0001 board_invite_invalid) is board_invite_invalid, and never draws', async () => {
    failWith('accept_board_invite', 'P0001', 'board_invite_invalid')
    expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: false, error: 'board_invite_invalid' })
    expect(calls('set_member_target')).toEqual([])
  })

  it.each([
    ['42501', 'forbidden'],
    ['XX000', 'server_error'],
    ['08006', 'server_error'],
  ])('maps %s to %s and never draws', async (code, error) => {
    failWith('accept_board_invite', code)
    expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: false, error })
    expect(calls('set_member_target')).toEqual([])
  })

  it('leaks no database message in the result or in the logs', async () => {
    failWith('accept_board_invite', 'XX000')
    const r = await call('acceptBoardInviteAction', BOARD)
    expect(JSON.stringify([r, logged])).not.toContain('secret sql detail')
    expect(JSON.stringify(logged)).not.toContain(BOARD)
  })

  describe('in spin mode the joiner gets a drawn target (mirrors joinBoardAction)', () => {
    it('asks SQL to draw for the caller after accept_board_invite (no ref, source spin)', async () => {
      expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: true, boardId: BOARD })
      expect(db.rpcCalls.map((c) => c.fn)).toEqual(['accept_board_invite', 'set_member_target'])
      expect(calls('set_member_target')[0]!.args).toEqual({ p_board_id: BOARD, p_member_id: USER, p_source: 'spin' })
    })

    it.each(['creator', 'self', 'swap'])('%s mode: no draw at accept', async (mode) => {
      setBoard({ assign_mode: mode })
      expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: true, boardId: BOARD })
      expect(calls('set_member_target')).toEqual([])
    })

    it('a Board with the same target: no draw at accept', async () => {
      setBoard({ assign_mode: null, target_mode: 'same' })
      expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: true, boardId: BOARD })
      expect(calls('set_member_target')).toEqual([])
    })

    it('a failed draw (RPC error) does not fail the accept', async () => {
      failWith('set_member_target', 'P0001', 'target_locked')
      expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: true, boardId: BOARD })
    })

    it('a failed draw (the Board read throws) does not fail the accept', async () => {
      db.throwOnFrom = true
      expect(await call('acceptBoardInviteAction', BOARD)).toEqual({ ok: true, boardId: BOARD })
    })
  })

  describe('revalidation', () => {
    it('refreshes /boards and the layout (the nav badge) after a successful accept', async () => {
      await call('acceptBoardInviteAction', BOARD)
      refreshedBoards()
    })

    it.each([
      ['a stale invite (the client refreshes)', () => failWith('accept_board_invite', 'P0001', 'board_invite_invalid')],
      ['a server error', () => failWith('accept_board_invite', 'XX000')],
      ['forbidden', () => failWith('accept_board_invite', '42501')],
      ['a signed-out caller', () => void (db.user = null)],
    ])('does not refresh after %s', async (_n, arrange) => {
      arrange()
      await call('acceptBoardInviteAction', BOARD)
      expect(revalidated()).toEqual([])
    })

    it('does not refresh after an id it refused', async () => {
      await call('acceptBoardInviteAction', 'abc')
      expect(revalidated()).toEqual([])
    })
  })
})

describe('declineBoardInviteAction', () => {
  it('declines with the board id and returns ok', async () => {
    expect(await call('declineBoardInviteAction', BOARD)).toEqual({ ok: true })
    expect(db.rpcCalls).toEqual([{ fn: 'decline_board_invite', args: { p_board_id: BOARD } }])
  })

  it('never joins and never draws a target', async () => {
    await call('declineBoardInviteAction', BOARD)
    expect(calls('accept_board_invite')).toEqual([])
    expect(calls('set_member_target')).toEqual([])
    expect(db.reads).toEqual([])
  })

  it('a signed-out caller gets unauthenticated and no RPC', async () => {
    db.user = null
    expect(await call('declineBoardInviteAction', BOARD)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.rpcCalls).toEqual([])
  })

  it.each(BAD_IDS)('an id that is %s is a board_invite_invalid, with no RPC', async (_n, id) => {
    expect(await call('declineBoardInviteAction', id)).toEqual({ ok: false, error: 'board_invite_invalid' })
    expect(db.rpcCalls).toEqual([])
  })

  it.each([
    ['42501', 'forbidden'],
    ['XX000', 'server_error'],
  ])('maps %s to %s', async (code, error) => {
    failWith('decline_board_invite', code)
    expect(await call('declineBoardInviteAction', BOARD)).toEqual({ ok: false, error })
  })

  it('refreshes /boards and the layout after ok, and not after an error or a refused id', async () => {
    await call('declineBoardInviteAction', BOARD)
    refreshedBoards()
    vi.mocked(revalidatePath).mockClear()
    failWith('decline_board_invite', 'XX000')
    await call('declineBoardInviteAction', BOARD)
    await call('declineBoardInviteAction', 'abc')
    expect(revalidated()).toEqual([])
  })

  it('leaks no database message in the result or in the logs', async () => {
    failWith('decline_board_invite', 'XX000')
    const r = await call('declineBoardInviteAction', BOARD)
    expect(JSON.stringify([r, logged])).not.toContain('secret sql detail')
  })
})

// The same rules for the two creator actions, which differ only in the RPC they call.
describe.each([
  ['inviteToBoardAction', 'invite_to_board'],
  ['cancelBoardInviteAction', 'cancel_board_invite'],
] as const)('%s', (name, rpcName) => {
  it('calls the RPC with the board id and the username, and nothing else', async () => {
    expect(await call(name, BOARD, 'ben')).toEqual({ ok: true })
    expect(db.rpcCalls).toEqual([{ fn: rpcName, args: { p_board_id: BOARD, p_username: 'ben' } }])
  })

  it('normalises the username like sign-in does (trim and lower-case) before it reaches the RPC', async () => {
    await call(name, BOARD, '  Ben_Q7 ')
    expect(calls(rpcName)[0]!.args).toEqual({ p_board_id: BOARD, p_username: 'ben_q7' })
  })

  it('ignores extra input: the RPC call carries no inviter, user id or role', async () => {
    await call(name, BOARD, 'ben', { is_admin: true }, USER)
    expect(Object.keys(calls(rpcName)[0]!.args).sort()).toEqual(['p_board_id', 'p_username'])
  })

  it('a signed-out caller gets unauthenticated and no RPC', async () => {
    db.user = null
    expect(await call(name, BOARD, 'ben')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.rpcCalls).toEqual([])
  })

  it.each(BAD_IDS)('a board id that is %s is a board_invite_invalid, with no RPC', async (_n, id) => {
    expect(await call(name, id, 'ben')).toEqual({ ok: false, error: 'board_invite_invalid' })
    expect(db.rpcCalls).toEqual([])
  })

  it.each([
    ['too short', 'ab'],
    ['21 characters', 'x'.repeat(21)],
    ['10 000 characters', 'x'.repeat(10_000)],
    ['an auth address', 'ben@users.invalid'],
    ['an email', 'ann@x.com'],
    ['with a space inside', 'ben ben'],
    ['a Cyrillic lookalike', 'bеn'],
    ['a Kelvin sign', 'benK'],
    ['a uuid', USER],
    ['markup', '<b>ben</b>'],
    ['SQL', "ben'; drop table board_invites;--"],
    ['an empty string', ''],
    ['a number', 7],
    ['null', null],
    ['undefined', undefined],
    ['an array holding a username', ['ben']],
    ['an object holding a username', { username: 'ben' }],
  ])('a username that is %s is a board_invite_invalid, with no RPC', async (_n, username) => {
    expect(await call(name, BOARD, username)).toEqual({ ok: false, error: 'board_invite_invalid' })
    expect(db.rpcCalls).toEqual([])
  })

  it('an RPC board_invite_invalid (unfriended, joined by link, invite cap) is board_invite_invalid', async () => {
    failWith(rpcName, 'P0001', 'board_invite_invalid')
    expect(await call(name, BOARD, 'ben')).toEqual({ ok: false, error: 'board_invite_invalid' })
  })

  it.each([
    ['42501', 'forbidden'],
    ['XX000', 'server_error'],
    ['08006', 'server_error'],
  ])('maps %s to %s', async (code, error) => {
    failWith(rpcName, code)
    expect(await call(name, BOARD, 'ben')).toEqual({ ok: false, error })
  })

  it('leaks no database message, username or board id in the result or in the logs', async () => {
    failWith(rpcName, 'XX000', `${SECRET} ben`)
    const r = await call(name, BOARD, 'ben')
    const all = JSON.stringify([r, logged])
    expect(all).not.toContain('secret sql detail')
    expect(all).not.toContain('ben')
    expect(all).not.toContain(BOARD)
  })

  describe('revalidation', () => {
    const path = `/boards/${BOARD}`

    it('refreshes the Board page after ok', async () => {
      await call(name, BOARD, 'ben')
      expect(revalidatePath).toHaveBeenCalledWith(path)
    })

    it.each([
      ['an RPC board_invite_invalid', () => failWith(rpcName, 'P0001', 'board_invite_invalid')],
      ['forbidden', () => failWith(rpcName, '42501')],
      ['a server error', () => failWith(rpcName, 'XX000')],
      ['a signed-out caller', () => void (db.user = null)],
    ])('does not refresh after %s', async (_n, arrange) => {
      arrange()
      await call(name, BOARD, 'ben')
      expect(revalidated()).toEqual([])
    })

    it('does not refresh after a username or id it refused locally', async () => {
      await call(name, BOARD, 'ab')
      await call(name, 'abc', 'ben')
      expect(revalidated()).toEqual([])
    })
  })
})
