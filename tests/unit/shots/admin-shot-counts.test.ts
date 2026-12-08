import { beforeEach, describe, expect, it, vi } from 'vitest'

// A3 (4.3) adminShotCounts, src/domains/shots/server/admin-shot-counts.ts, re-exported from the shots index.
// Contract (pinned by the orchestrator, overriding the spec's "it throws on error"):
//   adminShotCounts(): Promise<{ status: 'loaded'; counts: Record<string, number> } | { status: 'error' }>
//   Calls rpc('admin_shot_counts') with the CALLER's client (no from(), no service role). Rows { owner_id, shot_count } become
//   counts[owner_id] = shot_count. 42501 (not admin) or any other error -> { status: 'error' }, never database text.
const rpc = vi.hoisted(() => vi.fn())
const from = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc, from }) }))

const { adminShotCounts } = await import('@/domains/shots/server/admin-shot-counts')

beforeEach(() => {
  rpc.mockReset()
  from.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('adminShotCounts', () => {
  it('maps rows to counts by owner id, through the admin_shot_counts rpc only', async () => {
    rpc.mockResolvedValue({ data: [{ owner_id: 'u1', shot_count: 3 }, { owner_id: 'u2', shot_count: 0 }], error: null, count: 2 })
    await expect(adminShotCounts()).resolves.toEqual({ status: 'loaded', counts: { u1: 3, u2: 0 } })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc.mock.calls[0]).toEqual(['admin_shot_counts', undefined, { count: 'exact' }])
    expect(from).not.toHaveBeenCalled()
  })

  it('loads an empty record when no account has a Shot', async () => {
    rpc.mockResolvedValue({ data: [], error: null, count: 0 })
    await expect(adminShotCounts()).resolves.toEqual({ status: 'loaded', counts: {} })
  })

  it('returns error, not an empty record, when the caller is not an admin (42501)', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } })
    await expect(adminShotCounts()).resolves.toEqual({ status: 'error' })
  })

  it('returns error for any other failure, with no database text', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'secret table detail' } })
    const result = await adminShotCounts()
    expect(result).toEqual({ status: 'error' })
    expect(JSON.stringify(result)).not.toContain('secret')
  })

  it('fails closed, never partial counts, when the exact count is larger than the rows returned', async () => {
    rpc.mockResolvedValue({ data: [{ owner_id: 'u1', shot_count: 3 }], error: null, count: 2 })
    await expect(adminShotCounts()).resolves.toEqual({ status: 'error' })
  })

  it('fails closed when the count is null', async () => {
    rpc.mockResolvedValue({ data: [{ owner_id: 'u1', shot_count: 3 }], error: null, count: null })
    await expect(adminShotCounts()).resolves.toEqual({ status: 'error' })
  })

  it('is exported from the shots index', async () => {
    const shots = await import('@/domains/shots')
    expect(shots.adminShotCounts).toBe(adminShotCounts)
  })
})
