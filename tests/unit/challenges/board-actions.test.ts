import { revalidatePath } from 'next/cache'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BOARD_ID, VIEWER } from '../../fixtures/board-page'

// B6 spec §7, §10 (1): closeBoardAction, leaveBoardAction and removeMemberAction in challenges/server/board-actions.ts, plus
// the P0001 `swap_started` mapping in boards.ts. Supabase is a recorder with canned RPC results, as in boards-server.test.ts.
// Red first: the actions are stubs that throw, and removeBoardMember maps `swap_started` to server_error today.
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
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { closeBoardAction, leaveBoardAction, removeMemberAction } = await import('@/domains/challenges/server/board-actions')
const { removeBoardMember } = await import('@/domains/challenges/server/boards')

const MEMBER = '00000000-0000-4000-8000-0000000000a1'
const fails = (code: string, message: string) => {
  rpc.result = { data: null, error: { code, message } }
}
let logged: unknown[][]
beforeEach(() => {
  rpc.user = { id: VIEWER }
  rpc.calls = []
  rpc.result = { data: null, error: null }
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => vi.restoreAllMocks())

describe('closeBoardAction', () => {
  it('calls close_board for the Board and returns ok', async () => {
    expect(await closeBoardAction(BOARD_ID)).toEqual({ ok: true })
    expect(rpc.calls).toEqual([{ fn: 'close_board', args: { p_board_id: BOARD_ID } }])
  })
  it.each([[undefined], [null], [7], [''], ['not-a-uuid'], [{ boardId: BOARD_ID }], [[BOARD_ID]]])('rejects %j as invalid with no RPC call', async (input) => {
    expect(await closeBoardAction(input as string)).toEqual({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })
  it('is unauthenticated when signed out, with no RPC call', async () => {
    rpc.user = null
    expect(await closeBoardAction(BOARD_ID)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })
  it.each([['42501', 'not the board owner', 'forbidden'], ['XX000', 'internal', 'server_error']])('maps %s to %s', async (code, message, error) => {
    fails(code, message)
    expect(await closeBoardAction(BOARD_ID)).toEqual({ ok: false, error })
  })
})

describe('leaveBoardAction', () => {
  it('removes the SIGNED-IN user: the RPC gets the verified user id, never one from the client', async () => {
    expect(await leaveBoardAction(BOARD_ID)).toEqual({ ok: true })
    expect(rpc.calls).toEqual([{ fn: 'remove_board_member', args: { p_board_id: BOARD_ID, p_user_id: VIEWER } }])
  })
  it('ignores a second argument naming someone else (a client cannot make another member leave)', async () => {
    await (leaveBoardAction as (boardId: string, userId: string) => Promise<unknown>)(BOARD_ID, MEMBER)
    expect(rpc.calls).toEqual([{ fn: 'remove_board_member', args: { p_board_id: BOARD_ID, p_user_id: VIEWER } }])
  })
  it.each([[undefined], [null], [''], ['x'], [{ boardId: BOARD_ID }]])('rejects %j as invalid with no RPC call', async (input) => {
    expect(await leaveBoardAction(input as string)).toEqual({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })
  it('is unauthenticated when signed out, with no RPC call', async () => {
    rpc.user = null
    expect(await leaveBoardAction(BOARD_ID)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })
  it.each([
    ['P0001', 'board_owner_cannot_leave', 'owner_cannot_leave'],
    ['42501', 'not a member', 'forbidden'],
    ['XX000', 'internal', 'server_error'],
  ])('maps %s "%s" to %s', async (code, message, error) => {
    fails(code, message)
    expect(await leaveBoardAction(BOARD_ID)).toEqual({ ok: false, error })
  })
})

describe('removeMemberAction', () => {
  it('removes the named member of the named Board', async () => {
    expect(await removeMemberAction({ boardId: BOARD_ID, userId: MEMBER })).toEqual({ ok: true })
    expect(rpc.calls).toEqual([{ fn: 'remove_board_member', args: { p_board_id: BOARD_ID, p_user_id: MEMBER } }])
  })
  it('sends only the two ids to the RPC, whatever else the client adds', async () => {
    await removeMemberAction({ boardId: BOARD_ID, userId: MEMBER, is_admin: true, p_board_id: 'x' } as never)
    expect(rpc.calls).toEqual([{ fn: 'remove_board_member', args: { p_board_id: BOARD_ID, p_user_id: MEMBER } }])
  })
  it.each([
    ['undefined', undefined], ['null', null], ['a string', MEMBER], ['an array', [BOARD_ID, MEMBER]], ['no user', { boardId: BOARD_ID }],
    ['no board', { userId: MEMBER }], ['a bad board id', { boardId: 'x', userId: MEMBER }], ['a bad user id', { boardId: BOARD_ID, userId: 'x' }],
    ['numbers', { boardId: 1, userId: 2 }], ['a null user', { boardId: BOARD_ID, userId: null }],
  ])('rejects %s as invalid with no RPC call', async (_n, input) => {
    expect(await removeMemberAction(input as never)).toEqual({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })
  it('is unauthenticated when signed out, with no RPC call', async () => {
    rpc.user = null
    expect(await removeMemberAction({ boardId: BOARD_ID, userId: MEMBER })).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })
  it.each([
    ['42501', 'not the board owner', 'forbidden'],
    ['P0001', 'board_owner_cannot_leave', 'owner_cannot_leave'],
    ['XX000', 'internal', 'server_error'],
  ])('maps %s "%s" to %s', async (code, message, error) => {
    fails(code, message)
    expect(await removeMemberAction({ boardId: BOARD_ID, userId: MEMBER })).toEqual({ ok: false, error })
  })
})

// B5's migration makes remove_board_member raise P0001 'swap_started' while an open Board's swap has run, so the database
// enforces it; the UI block is only a courtesy. The wrapper must not turn that code into an opaque server_error: the copy
// functions show the blocked reason for it.
describe('P0001 swap_started', () => {
  it('removeBoardMember maps it to swap_started, not server_error, and logs nothing for an expected refusal', async () => {
    fails('P0001', 'swap_started')
    expect(await removeBoardMember(BOARD_ID, MEMBER)).toEqual({ ok: false, error: 'swap_started' })
    expect(logged).toEqual([])
  })
  it('leaveBoardAction and removeMemberAction pass it through', async () => {
    fails('P0001', 'swap_started')
    expect(await leaveBoardAction(BOARD_ID)).toEqual({ ok: false, error: 'swap_started' })
    expect(await removeMemberAction({ boardId: BOARD_ID, userId: MEMBER })).toEqual({ ok: false, error: 'swap_started' })
  })
  it('only the exact message counts: another P0001 stays a server_error and logs just its code', async () => {
    fails('P0001', 'swap_started_but_longer secret row')
    expect(await removeBoardMember(BOARD_ID, MEMBER)).toEqual({ ok: false, error: 'server_error' })
    const text = JSON.stringify(logged)
    expect(text).toContain('P0001')
    expect(text).not.toContain('secret row')
  })
})

// The upload sheet's destinations come from the (app) layout; a Board the user left must drop out of it.
describe('leaveBoardAction: upload sheet destinations', () => {
  beforeEach(() => vi.mocked(revalidatePath).mockClear())
  it('revalidates the (app) layout after leaving', async () => {
    await leaveBoardAction(BOARD_ID)
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })
  it('revalidates nothing when the leave fails', async () => {
    fails('XX000', 'internal')
    await leaveBoardAction(BOARD_ID)
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
