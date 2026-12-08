import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VALID_BOARD_SETTINGS } from '../../fixtures/board-settings'

// Characterisation (B2 rework): challenges/server/boards.ts exists, so these pass on the current code by design. They
// pin the errcode -> result-code mapping, the boundary short-circuits (no RPC for a malformed code) and DL-0045: a
// Board code or a database message is never logged. The Supabase client is a recorder with canned RPC results.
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

const { closeBoard, createBoard, joinBoard, joinBoardPreview, regenerateBoardCode, removeBoardMember } = await import(
  '@/domains/challenges/server/boards'
)

const USER = '00000000-0000-4000-8000-000000000001'
const BOARD = '33333333-3333-4333-8333-333333333333'
const OTHER = '44444444-4444-4444-8444-444444444444'
const CODE = 'abcdef0123456789abcd'
const settings = VALID_BOARD_SETTINGS[0]!.settings

const fails = (code: string, message: string) => {
  rpc.result = { data: null, error: { code, message } }
}
const succeeds = (data: unknown) => {
  rpc.result = { data, error: null }
}

let logged: unknown[][]
beforeEach(() => {
  rpc.user = { id: USER }
  rpc.calls = []
  rpc.result = { data: null, error: null }
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => vi.restoreAllMocks())

// One row per wrapper that can fail at the database: how each errcode maps. P0001 maps by message, so a P0001 with
// any other message is an unknown failure, never a join or leave result.
const calls: [string, () => Promise<{ ok: boolean }>][] = [
  ['createBoard', () => createBoard(settings)],
  ['joinBoardPreview', () => joinBoardPreview(CODE)],
  ['joinBoard', () => joinBoard(CODE)],
  ['regenerateBoardCode', () => regenerateBoardCode(BOARD)],
  ['removeBoardMember', () => removeBoardMember(BOARD, OTHER)],
  ['closeBoard', () => closeBoard(BOARD)],
]

describe('boards server wrappers: errcode mapping', () => {
  describe.each(calls)('%s', (_name, run) => {
    it.each([
      ['P0001', 'board_code_invalid', 'board_code_invalid'],
      ['P0001', 'board_owner_cannot_leave', 'owner_cannot_leave'],
      ['42501', 'not the board owner', 'forbidden'],
      ['53400', 'board limit exceeded: 20 open boards per user', 'limit_reached'],
      ['23514', 'new row violates check constraint', 'invalid'],
      ['23505', 'duplicate key value', 'invalid'],
      ['P0001', 'some other raise', 'server_error'],
      ['XX000', 'internal', 'server_error'],
    ])('maps %s "%s" to %s', async (code, message, expected) => {
      fails(code, message)
      expect(await run()).toEqual({ ok: false, error: expected })
    })

    it('logs only the errcode for an unknown failure, never the message or a Board code', async () => {
      fails('XX000', `secret row ${CODE} board ${BOARD}`)
      await run()
      expect(logged).toHaveLength(1)
      const text = JSON.stringify(logged)
      expect(text).toContain('XX000')
      expect(text).not.toContain(CODE)
      expect(text).not.toContain('secret row')
      expect(text).not.toContain(BOARD)
    })

    it('logs nothing for an expected failure (invalid code, forbidden, limit)', async () => {
      for (const [code, message] of [['P0001', 'board_code_invalid'], ['42501', 'x'], ['53400', 'x'], ['23514', 'x']] as const) {
        fails(code, message)
        await run()
      }
      expect(logged).toEqual([])
    })

    it('is unauthenticated when signed out', async () => {
      rpc.user = null
      expect(await run()).toEqual({ ok: false, error: 'unauthenticated' })
      expect(rpc.calls).toEqual([])
    })
  })
})

describe('boards server wrappers: malformed input never reaches the database', () => {
  it.each([undefined, null, 42, '', 'ABCDEF0123456789ABCD', 'abcdef0123456789abc', 'abcdef0123456789abcde', 'zzzzzzzzzzzzzzzzzzzz'])(
    'joinBoard(%j) is board_code_invalid with no RPC call, even signed out',
    async (code) => {
      rpc.user = null
      expect(await joinBoard(code)).toEqual({ ok: false, error: 'board_code_invalid' })
      expect(rpc.calls).toEqual([])
    },
  )

  it.each([undefined, null, 42, '', 'ABCDEF0123456789ABCD', 'abcdef0123456789abc', 'zzzzzzzzzzzzzzzzzzzz'])(
    'joinBoardPreview(%j) previews nothing with no RPC call',
    async (code) => {
      expect(await joinBoardPreview(code)).toEqual({ ok: true, board: null })
      expect(rpc.calls).toEqual([])
    },
  )

  it('rejects a board id that is not a uuid as invalid with no RPC call', async () => {
    for (const run of [() => regenerateBoardCode('x'), () => closeBoard(7), () => removeBoardMember('x', OTHER), () => removeBoardMember(BOARD, null)]) {
      expect(await run()).toEqual({ ok: false, error: 'invalid' })
    }
    expect(rpc.calls).toEqual([])
  })

  it('createBoard rejects forged settings and over-long or too many cells as invalid with no RPC call', async () => {
    const cell = { ref: 'colours/red', text: 'Red' }
    const forged = { ...settings, template: 'hacker' }
    expect(await createBoard(forged)).toEqual({ ok: false, error: 'invalid' })
    expect(await createBoard(settings, [{ ref: 'r'.repeat(201), text: 'Red' }])).toEqual({ ok: false, error: 'invalid' })
    expect(await createBoard(settings, [{ ref: 'colours/red', text: 't'.repeat(121) }])).toEqual({ ok: false, error: 'invalid' })
    expect(await createBoard(settings, Array.from({ length: 26 }, () => cell))).toEqual({ ok: false, error: 'invalid' })
    expect(await createBoard(settings, 'cells')).toEqual({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })
})

describe('boards server wrappers: success shapes', () => {
  it('createBoard sends the snake_case settings and returns the board id', async () => {
    succeeds(BOARD)
    expect(await createBoard(settings)).toEqual({ ok: true, boardId: BOARD })
    expect(rpc.calls).toHaveLength(1)
    expect(rpc.calls[0]).toMatchObject({ fn: 'create_board', args: { p_settings: { name: settings.name, target_mode: 'same' }, p_cells: [] } })
  })

  it('joinBoard returns the board id and passes the code as p_code', async () => {
    succeeds(BOARD)
    expect(await joinBoard(CODE)).toEqual({ ok: true, boardId: BOARD })
    expect(rpc.calls).toEqual([{ fn: 'join_board', args: { p_code: CODE } }])
  })

  it('joinBoardPreview returns the first row as { id, name }', async () => {
    succeeds([{ board_id: BOARD, name: 'Sunday walk' }])
    expect(await joinBoardPreview(CODE)).toEqual({ ok: true, board: { id: BOARD, name: 'Sunday walk' } })
    expect(rpc.calls).toEqual([{ fn: 'join_board_preview', args: { p_code: CODE } }])
  })

  it('joinBoardPreview returns a null board for an empty result', async () => {
    succeeds([])
    expect(await joinBoardPreview(CODE)).toEqual({ ok: true, board: null })
  })

  it('regenerateBoardCode returns the new code', async () => {
    succeeds(CODE)
    expect(await regenerateBoardCode(BOARD)).toEqual({ ok: true, code: CODE })
    expect(rpc.calls).toEqual([{ fn: 'regenerate_board_code', args: { p_board_id: BOARD } }])
  })

  it('removeBoardMember and closeBoard return ok and pass the ids', async () => {
    expect(await removeBoardMember(BOARD, OTHER)).toEqual({ ok: true })
    expect(await closeBoard(BOARD)).toEqual({ ok: true })
    expect(rpc.calls).toEqual([
      { fn: 'remove_board_member', args: { p_board_id: BOARD, p_user_id: OTHER } },
      { fn: 'close_board', args: { p_board_id: BOARD } },
    ])
  })

  it('logs nothing on success, including the Board code it returned', async () => {
    succeeds(CODE)
    await regenerateBoardCode(BOARD)
    await joinBoard(CODE)
    expect(logged).toEqual([])
  })
})
