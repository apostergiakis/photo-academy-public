import { beforeEach, describe, expect, it, vi } from 'vitest'

// PRD 8 / ADR 0040, subtask 4.4 rework B. Red first: adminLastGrantAt is not exported from the shots index.
// Contract: adminLastGrantAt(userId) -> { status: 'loaded'; at: string | null } | { status: 'error' }, via the caller client's
// rpc('admin_last_grant_at', { p_user_id }). null is a real answer (no grants); anything else unexpected fails closed.
const USER = '00000000-0000-4000-8000-0000000000e1'
const rpc = vi.hoisted(() => ({ fn: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: rpc.fn }) }))

const { adminLastGrantAt } = await import('@/domains/shots')

beforeEach(() => {
  rpc.fn.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('adminLastGrantAt', () => {
  it('asks admin_last_grant_at for the user and returns the timestamp', async () => {
    rpc.fn.mockResolvedValue({ data: '2026-10-19T12:00:00.123+00:00', error: null })
    expect(await adminLastGrantAt(USER)).toEqual({ status: 'loaded', at: '2026-10-19T12:00:00.123+00:00' })
    expect(rpc.fn).toHaveBeenCalledWith('admin_last_grant_at', { p_user_id: USER })
  })

  it('returns at null for an account that never asked for an upload (loaded, not an error)', async () => {
    rpc.fn.mockResolvedValue({ data: null, error: null })
    expect(await adminLastGrantAt(USER)).toEqual({ status: 'loaded', at: null })
  })

  it.each([
    ['a database error', { data: null, error: { code: 'XX000', message: 'secret-db-text' } }],
    ['a 42501 refusal', { data: null, error: { code: '42501', message: 'only an admin' } }],
    ['a non-string answer', { data: 42, error: null }],
    ['an unparseable timestamp', { data: 'yesterday-ish', error: null }],
  ])('answers { status: error } with no database text on %s', async (_n, result) => {
    rpc.fn.mockResolvedValue(result)
    const r = await adminLastGrantAt(USER)
    expect(r).toEqual({ status: 'error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
  })
})
