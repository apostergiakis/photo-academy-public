import { beforeEach, describe, expect, it, vi } from 'vitest'

// PRD 8 / ADR 0040, subtask 4.4. Red first: adminBoardsCreated is not exported from the challenges index.
// Contract: adminBoardsCreated(userId) -> { status: 'loaded'; count: number } | { status: 'error' }, via the caller client's
// rpc('admin_boards_created', { p_user_id }). The RPC returns a bigint; supabase-js may deliver it as a number or a string.
const USER = '00000000-0000-4000-8000-0000000000b1'
const rpc = vi.hoisted(() => ({ fn: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: rpc.fn }) }))

const { adminBoardsCreated } = await import('@/domains/challenges')

beforeEach(() => {
  rpc.fn.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('adminBoardsCreated', () => {
  it('asks admin_boards_created for the user and returns the count', async () => {
    rpc.fn.mockResolvedValue({ data: 3, error: null })
    expect(await adminBoardsCreated(USER)).toEqual({ status: 'loaded', count: 3 })
    expect(rpc.fn).toHaveBeenCalledWith('admin_boards_created', { p_user_id: USER })
  })

  it('returns 0 for an account with no Boards (a real answer, not an error)', async () => {
    rpc.fn.mockResolvedValue({ data: 0, error: null })
    expect(await adminBoardsCreated(USER)).toEqual({ status: 'loaded', count: 0 })
  })

  it('reads a bigint delivered as a numeric string', async () => {
    rpc.fn.mockResolvedValue({ data: '12', error: null })
    expect(await adminBoardsCreated(USER)).toEqual({ status: 'loaded', count: 12 })
  })

  it.each([
    ['a database error', { data: null, error: { code: 'XX000', message: 'secret-db-text' } }],
    ['a 42501 refusal', { data: null, error: { code: '42501', message: 'only an admin can count Boards' } }],
    ['a null answer', { data: null, error: null }],
    ['a non-numeric answer', { data: 'many', error: null }],
    ['a negative answer', { data: -1, error: null }],
  ])('answers { status: error } with no database text on %s (never a fake zero)', async (_n, result) => {
    rpc.fn.mockResolvedValue(result)
    const r = await adminBoardsCreated(USER)
    expect(r).toEqual({ status: 'error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
  })
})
