import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F3): server/board-invites.ts is a throwing stub. Contract (f3-contract.md): board ids are Zod uuids and
// usernames go through parseUsername BEFORE any RPC (invalid -> { ok:false, error:'board_invite_invalid' }, no RPC);
// errors map P0001 board_invite_invalid -> 'board_invite_invalid', 42501 -> 'forbidden', anything else -> 'server_error'
// (code-only log); rows map snake_case -> camelCase with no user id; pendingBoardInviteCount is 0 signed out and throws
// on a DB error. The Supabase client is a recorder with canned RPC results; no database.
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

const { inviteToBoard, declineBoardInvite, cancelBoardInvite, acceptBoardInvite, boardInvitableFriends, myBoardInvites, pendingBoardInviteCount } =
  await import('@/domains/challenges/server/board-invites')

const USER = '00000000-0000-4000-8000-000000000001'
const BOARD = '33333333-3333-4333-8333-333333333333'
const INVALID = { ok: false, error: 'board_invite_invalid' }
const fails = (code: string, message = 'secret sql detail: relation board_invites') => {
  rpc.result = { data: null, error: { code, message } }
}
const succeeds = (data: unknown) => {
  rpc.result = { data, error: null }
}

let logged: unknown[][]
beforeEach(() => {
  rpc.user = { id: USER }
  rpc.calls = []
  succeeds(null)
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})

const BAD_IDS: [string, unknown][] = [['not a uuid', 'abc'], ['a number', 5], ['null', null], ['undefined', undefined], ['an empty string', ''], ['an array', [BOARD]]]
const BAD_NAMES: [string, unknown][] = [['too short', 'ab'], ['a space inside', 'bad name'], ['21 characters', 'x'.repeat(21)], ['a number', 5], ['null', null], ['an empty string', ''], ['a uuid', USER]]

describe('input is validated before any RPC', () => {
  it.each(BAD_IDS)('every wrapper rejects a Board id that is %s', async (_n, id) => {
    expect(await inviteToBoard(id, 'ben_test')).toEqual(INVALID)
    expect(await declineBoardInvite(id)).toEqual(INVALID)
    expect(await cancelBoardInvite(id, 'ben_test')).toEqual(INVALID)
    expect(await acceptBoardInvite(id)).toEqual(INVALID)
    expect(rpc.calls).toEqual([])
  })

  it.each(BAD_NAMES)('inviteToBoard and cancelBoardInvite reject a username that is %s', async (_n, name) => {
    expect(await inviteToBoard(BOARD, name)).toEqual(INVALID)
    expect(await cancelBoardInvite(BOARD, name)).toEqual(INVALID)
    expect(rpc.calls).toEqual([])
  })

  it('a valid username is trimmed and lower-cased into the RPC argument', async () => {
    expect(await inviteToBoard(BOARD, '  Ben_Test ')).toEqual({ ok: true })
    expect(await cancelBoardInvite(BOARD, ' BEN_TEST')).toEqual({ ok: true })
    expect(rpc.calls).toEqual([
      { fn: 'invite_to_board', args: { p_board_id: BOARD, p_username: 'ben_test' } },
      { fn: 'cancel_board_invite', args: { p_board_id: BOARD, p_username: 'ben_test' } },
    ])
  })
})

describe('authentication', () => {
  it('a signed-out caller gets unauthenticated and no RPC from every action wrapper', async () => {
    rpc.user = null
    expect(await inviteToBoard(BOARD, 'ben_test')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(await declineBoardInvite(BOARD)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(await cancelBoardInvite(BOARD, 'ben_test')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(await acceptBoardInvite(BOARD)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })

  it('pendingBoardInviteCount is 0 signed out, without an RPC', async () => {
    rpc.user = null
    expect(await pendingBoardInviteCount()).toBe(0)
    expect(rpc.calls).toEqual([])
  })
})

describe('RPC argument shapes and results', () => {
  it('accept calls accept_board_invite and returns the Board id', async () => {
    succeeds(BOARD)
    expect(await acceptBoardInvite(BOARD)).toEqual({ ok: true, boardId: BOARD })
    expect(rpc.calls).toEqual([{ fn: 'accept_board_invite', args: { p_board_id: BOARD } }])
  })

  it('decline calls decline_board_invite', async () => {
    expect(await declineBoardInvite(BOARD)).toEqual({ ok: true })
    expect(rpc.calls).toEqual([{ fn: 'decline_board_invite', args: { p_board_id: BOARD } }])
  })

  it('pendingBoardInviteCount returns the number the RPC gives', async () => {
    succeeds(3)
    expect(await pendingBoardInviteCount()).toBe(3)
    expect(rpc.calls).toEqual([{ fn: 'pending_board_invite_count', args: undefined }])
  })
})

describe('error mapping', () => {
  const calls: [string, () => Promise<unknown>][] = [
    ['inviteToBoard', () => inviteToBoard(BOARD, 'ben_test')],
    ['declineBoardInvite', () => declineBoardInvite(BOARD)],
    ['cancelBoardInvite', () => cancelBoardInvite(BOARD, 'ben_test')],
    ['acceptBoardInvite', () => acceptBoardInvite(BOARD)],
  ]

  it.each(calls)('%s maps P0001 board_invite_invalid to board_invite_invalid', async (_n, call) => {
    fails('P0001', 'board_invite_invalid')
    expect(await call()).toEqual(INVALID)
  })

  it.each(calls)('%s maps 42501 to forbidden (not the owner)', async (_n, call) => {
    fails('42501')
    expect(await call()).toEqual({ ok: false, error: 'forbidden' })
  })

  it.each(calls)('%s maps any other failure to server_error, including another P0001 message', async (_n, call) => {
    fails('XX000')
    expect(await call()).toEqual({ ok: false, error: 'server_error' })
    fails('P0001', 'something_else')
    expect(await call()).toEqual({ ok: false, error: 'server_error' })
  })

  it.each(calls)('%s never returns or logs a database message or a username', async (_n, call) => {
    fails('XX000', 'secret sql detail ben_test')
    const r = await call()
    expect(JSON.stringify([r, logged])).not.toMatch(/secret sql detail|ben_test/)
  })
})

describe('row mapping (no user id in or out)', () => {
  it('myBoardInvites maps rows to camelCase BoardInvite and keeps a null display name', async () => {
    succeeds([
      { board_id: BOARD, board_name: 'Sunday walk', inviter_username: 'anna_test', inviter_display_name: 'Anna Test', created_at: '2026-10-18T10:00:00+00:00' },
      { board_id: '44444444-4444-4444-8444-444444444444', board_name: 'Macro', inviter_username: 'ben_test', inviter_display_name: null, created_at: '2026-10-17T10:00:00+00:00' },
    ])
    expect(await myBoardInvites()).toEqual([
      { boardId: BOARD, boardName: 'Sunday walk', inviterUsername: 'anna_test', inviterDisplayName: 'Anna Test', createdAt: '2026-10-18T10:00:00+00:00' },
      { boardId: '44444444-4444-4444-8444-444444444444', boardName: 'Macro', inviterUsername: 'ben_test', inviterDisplayName: null, createdAt: '2026-10-17T10:00:00+00:00' },
    ])
    expect(rpc.calls.map((c) => c.fn)).toEqual(['my_board_invites'])
  })

  it('myBoardInvites gives [] for no rows and throws on a database error without logging the message', async () => {
    succeeds([])
    expect(await myBoardInvites()).toEqual([])
    fails('XX000', 'secret sql detail')
    await expect(myBoardInvites()).rejects.toThrow('myBoardInvites failed')
    expect(JSON.stringify(logged)).not.toContain('secret sql detail')
  })

  it('boardInvitableFriends maps rows to InvitableFriend and passes the Board id', async () => {
    succeeds([
      { username: 'ben_test', display_name: 'Ben Test', state: 'invitable' },
      { username: 'cy_test', display_name: null, state: 'invited' },
    ])
    expect(await boardInvitableFriends(BOARD)).toEqual([
      { username: 'ben_test', displayName: 'Ben Test', state: 'invitable' },
      { username: 'cy_test', displayName: null, state: 'invited' },
    ])
    expect(rpc.calls).toEqual([{ fn: 'board_invitable_friends', args: { p_board_id: BOARD } }])
  })

  it('boardInvitableFriends throws on a database error', async () => {
    fails('XX000')
    await expect(boardInvitableFriends(BOARD)).rejects.toThrow('boardInvitableFriends failed')
    expect(rpc.calls.map((c) => c.fn)).toEqual(['board_invitable_friends'])
  })

  it('pendingBoardInviteCount throws on a database error (the layout catches)', async () => {
    fails('XX000')
    await expect(pendingBoardInviteCount()).rejects.toThrow('pendingBoardInviteCount failed')
    expect(rpc.calls.map((c) => c.fn)).toEqual(['pending_board_invite_count'])
  })
})
