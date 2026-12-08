import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N2): inviteToBoardAction does not call after() yet.
//
// PINNED CONTRACT (Blueprint 261019b §4.3, ADR 0041, DL-0059). After a SUCCESSFUL invite, inviteToBoardAction schedules
//   after(() => dispatchNotifications(user.id))
// imported from the identity context's public API ('@/domains/identity', ADR 0014), with user.id from getUser() on the
// user-scoped client. It is scheduled, not awaited. Nothing is scheduled for a malformed id or username, a signed-out caller,
// or any RPC error; cancelling an invite raises no row, so it schedules nothing either.
type Err = { code: string; message: string }
const h = vi.hoisted(() => ({
  user: null as { id: string } | null,
  rpc: {} as Record<string, Err | null>,
  rpcCalls: [] as string[],
  dispatchNotifications: vi.fn(),
  scheduled: [] as (() => unknown)[],
  afterThrows: false,
  clientFails: null as null | 'createClient' | 'getUser',
  rpcDone: false,
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    // The breakage starts after the invite RPC has run, so only the dispatch lookup is affected.
    if (h.rpcDone && h.clientFails === 'createClient') throw new Error('client down')
    return {
      auth: {
        getUser: async () => {
          if (h.rpcDone && h.clientFails === 'getUser') throw new Error('auth down')
          return { data: { user: h.user }, error: h.user ? null : { message: 'no session' } }
        },
      },
      rpc: async (fn: string) => {
        h.rpcCalls.push(fn)
        h.rpcDone = true
        return { data: null, error: h.rpc[fn] ?? null }
      },
    }
  },
}))
vi.mock('@/domains/identity', async (orig) => ({ ...(await orig<object>()), dispatchNotifications: h.dispatchNotifications }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('next/server', async (orig) => ({ ...(await orig<object>()), after: (cb: () => unknown) => {
    if (h.afterThrows) throw new Error('after was called outside a request scope')
    h.scheduled.push(cb)
  },
}))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))
vi.mock('@/domains/challenges/server/builtin-decks', () => ({ loadBuiltinDecks: vi.fn(async () => []) }))
vi.mock('@/domains/learning/server/catalog', () => ({ loadCatalog: vi.fn(async () => ({ lessons: [] })) }))

const { inviteToBoardAction, cancelBoardInviteAction } = await import('@/domains/challenges/server/create-board')

const USER = '00000000-0000-4000-8000-0000000000c1'
const BOARD = '33333333-3333-4333-8333-333333333333'
const runScheduled = async () => {
  for (const cb of h.scheduled.splice(0)) await cb()
}

beforeEach(() => {
  h.user = { id: USER }
  h.rpc = {}
  h.rpcCalls = []
  h.scheduled = []
  h.afterThrows = false
  h.clientFails = null
  h.rpcDone = false
  h.dispatchNotifications.mockReset().mockResolvedValue(undefined)
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('inviteToBoardAction dispatch', () => {
  it('schedules one dispatch for the caller after an ok invite, and does not run it inline', async () => {
    expect(await inviteToBoardAction(BOARD, 'Ben')).toEqual({ ok: true })
    expect(h.rpcCalls).toEqual(['invite_to_board'])
    expect(h.scheduled).toHaveLength(1)
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
    await runScheduled()
    expect(h.dispatchNotifications).toHaveBeenCalledTimes(1)
    expect(h.dispatchNotifications).toHaveBeenCalledWith(USER)
  })

  it('takes the actor id from getUser, not from the arguments', async () => {
    await inviteToBoardAction(BOARD, 'ben')
    await runScheduled()
    expect(h.dispatchNotifications).toHaveBeenCalledWith(USER)
    expect(h.dispatchNotifications).not.toHaveBeenCalledWith(BOARD)
  })

  it.each([
    ['a board id that is not a uuid', 'nope', 'ben'],
    ['a missing board id', undefined, 'ben'],
    ['a malformed username', BOARD, 'ben;drop table'],
    ['an email as username', BOARD, 'ann@x.com'],
    ['a username that is not a string', BOARD, { toString: (): string => 'ben' }],
    ['a missing username', BOARD, undefined],
  ])('schedules nothing and makes no RPC for %s', async (_n, boardId, username) => {
    await inviteToBoardAction(boardId, username)
    expect(h.scheduled).toHaveLength(0)
    expect(h.rpcCalls).toEqual([])
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
  })

  it('schedules nothing when signed out', async () => {
    h.user = null
    expect(await inviteToBoardAction(BOARD, 'ben')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(h.scheduled).toHaveLength(0)
  })

  it.each([
    ['board_invite_invalid', { code: 'P0001', message: 'board_invite_invalid' }],
    ['forbidden', { code: '42501', message: 'denied' }],
    ['server_error', { code: 'XX000', message: 'boom' }],
  ])('schedules nothing when the RPC fails as %s', async (_n, error) => {
    h.rpc = { invite_to_board: error }
    const res = await inviteToBoardAction(BOARD, 'ben')
    expect(res).toMatchObject({ ok: false })
    expect(h.scheduled).toHaveLength(0)
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
  })
})

describe('cancelBoardInviteAction dispatch', () => {
  it('schedules nothing: cancelling an invite raises no notification', async () => {
    expect(await cancelBoardInviteAction(BOARD, 'ben')).toEqual({ ok: true })
    expect(h.rpcCalls).toEqual(['cancel_board_invite'])
    expect(h.scheduled).toHaveLength(0)
  })
})

describe('a failed scheduling never changes the invite result (CR-M2)', () => {
  it.each([
    ['after throws', () => void (h.afterThrows = true)],
    ['createClient rejects for the dispatch lookup', () => void (h.clientFails = 'createClient')],
    ['getUser rejects for the dispatch lookup', () => void (h.clientFails = 'getUser')],
  ] as [string, () => void][])('still returns ok when %s', async (_n, breakIt) => {
    breakIt()
    expect(await inviteToBoardAction(BOARD, 'ben')).toEqual({ ok: true })
    expect(h.rpcCalls).toEqual(['invite_to_board'])
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
  })

  it('the Board page is still revalidated when scheduling fails', async () => {
    h.afterThrows = true
    await inviteToBoardAction(BOARD, 'ben')
    const { revalidatePath } = await import('next/cache')
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${BOARD}`)
  })
})
