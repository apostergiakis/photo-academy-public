import { revalidatePath } from 'next/cache'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F3): acceptBoardInviteAction in server/create-board.ts is a throwing stub. Contract (mirrors joinBoardAction,
// create-board.test.ts): validate the Board id, accept through accept_board_invite, and on success draw the caller's own
// spin target (drawTarget(supabase, board, user, user, ['spin'])) then revalidate the (app) layout; on failure no draw and
// no revalidation; a failed draw never fails the caller (D3).
const rpc = vi.hoisted(() => ({
  user: null as { id: string } | null,
  calls: [] as { fn: string; args: unknown }[],
  result: { data: null, error: null } as { data: unknown; error: { code: string; message: string } | null },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: rpc.user }, error: null }) },
    rpc: async (fn: string, args: unknown) => {
      rpc.calls.push({ fn, args })
      return rpc.result
    },
  }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/domains/challenges/server/target-draw', () => ({ drawTarget: vi.fn(async () => ({ ok: true })), setBoardPool: vi.fn() }))
vi.mock('@/domains/challenges/server/builtin-decks', () => ({ loadBuiltinDecks: vi.fn(async () => []) }))
vi.mock('@/domains/learning/server/catalog', () => ({ loadCatalog: vi.fn(async () => ({ lessons: [] })) }))

const { acceptBoardInviteAction } = await import('@/domains/challenges/server/create-board')
const { drawTarget } = await import('@/domains/challenges/server/target-draw')

const USER = '00000000-0000-4000-8000-000000000001'
const BOARD = '33333333-3333-4333-8333-333333333333'

beforeEach(() => {
  rpc.user = { id: USER }
  rpc.calls = []
  rpc.result = { data: BOARD, error: null }
  vi.mocked(drawTarget).mockClear()
  vi.mocked(revalidatePath).mockClear()
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => undefined)
})

describe('acceptBoardInviteAction', () => {
  it('accepts, returns the Board id, draws the caller\'s spin target and revalidates the layout', async () => {
    expect(await acceptBoardInviteAction(BOARD)).toEqual({ ok: true, boardId: BOARD })
    expect(rpc.calls).toEqual([{ fn: 'accept_board_invite', args: { p_board_id: BOARD } }])
    expect(drawTarget).toHaveBeenCalledTimes(1)
    expect(vi.mocked(drawTarget).mock.calls[0]?.slice(1)).toEqual([BOARD, USER, USER, ['spin']])
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it.each([
    ['board_invite_invalid', { code: 'P0001', message: 'board_invite_invalid' }, 'board_invite_invalid'],
    ['forbidden', { code: '42501', message: 'x' }, 'forbidden'],
    ['server_error', { code: 'XX000', message: 'x' }, 'server_error'],
  ])('a failure (%s) is returned as is, with no draw and no revalidation', async (_n, error, expected) => {
    rpc.result = { data: null, error }
    expect(await acceptBoardInviteAction(BOARD)).toEqual({ ok: false, error: expected })
    expect(drawTarget).not.toHaveBeenCalled()
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('a signed-out caller gets unauthenticated, no RPC and no draw', async () => {
    rpc.user = null
    expect(await acceptBoardInviteAction(BOARD)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
    expect(drawTarget).not.toHaveBeenCalled()
  })

  it.each([['not a uuid', 'abc'], ['a number', 5], ['null', null], ['an empty string', '']])('a Board id that is %s is board_invite_invalid with no RPC', async (_n, id) => {
    expect(await acceptBoardInviteAction(id)).toEqual({ ok: false, error: 'board_invite_invalid' })
    expect(rpc.calls).toEqual([])
    expect(drawTarget).not.toHaveBeenCalled()
  })

  it('a draw that throws never fails the accept', async () => {
    vi.mocked(drawTarget).mockRejectedValueOnce(new Error('boom'))
    expect(await acceptBoardInviteAction(BOARD)).toEqual({ ok: true, boardId: BOARD })
  })
})
