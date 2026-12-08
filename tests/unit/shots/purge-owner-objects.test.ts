import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { r2, resetR2 } from './support'

// PRD 8 / ADR 0040, subtask 4.4. Red first: src/domains/shots/server/purge-owner-objects.ts does not exist.
// Contract: purgeOwnerObjects(ownerId) -> { status: 'done'; removed } | { status: 'error'; code: 'not_admin' | 'r2_unavailable' | 'r2_error' | 'server_error' }.
// Ids come from the caller-client rpc('admin_upload_grant_ids', { p_user_id }, { count: 'exact' }) paged with .range(from, from + 999);
// fail closed when the rows read differ from count (or count is null) BEFORE any R2 call; 42501 -> not_admin. Then both keys of each id
// are removed, bounded concurrency; any R2 failure stops the purge. ASSUMPTION: "at most 20 concurrent" is asserted as at most 40 removes
// in flight (20 ids x 2 keys), which a cap of 20 removes also satisfies. 404 is success inside r2.remove (mocked here).

const OWNER = '00000000-0000-4000-8000-0000000000a1'
const idAt = (i: number) => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`
const ids = (n: number) => Array.from({ length: n }, (_, i) => idAt(i))

const rpcState = vi.hoisted(() => ({
  all: [] as string[],
  count: null as number | null | 'auto',
  error: null as { code?: string; message: string } | null,
  calls: [] as { fn: string; args: unknown; opts: unknown }[],
  ranges: [] as [number, number][],
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc: (fn: string, args: unknown, opts: unknown) => {
      rpcState.calls.push({ fn, args, opts })
      return {
        range: async (from: number, to: number) => {
          rpcState.ranges.push([from, to])
          if (rpcState.error) return { data: null, error: rpcState.error, count: null }
          return { data: rpcState.all.slice(from, to + 1), error: null, count: rpcState.count === 'auto' ? rpcState.all.length : rpcState.count }
        },
      }
    },
  }),
}))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { purgeOwnerObjects } = await import('@/domains/shots')

beforeEach(() => {
  resetR2()
  rpcState.all = []
  rpcState.count = 'auto'
  rpcState.error = null
  rpcState.calls = []
  rpcState.ranges = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

const removedKeys = () => r2.remove.mock.calls.map(([k]) => k as string)

describe('purgeOwnerObjects: reading the grant ids', () => {
  it('asks the admin-gated RPC for the owner with an exact count, through the caller client', async () => {
    rpcState.all = ids(2)
    await purgeOwnerObjects(OWNER)
    expect(rpcState.calls[0]).toEqual({ fn: 'admin_upload_grant_ids', args: { p_user_id: OWNER }, opts: { count: 'exact' } })
  })

  it('removes the full and thumb key of every grant id (Shots and orphan grants alike), derived from the owner and id', async () => {
    rpcState.all = ids(3)
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'done', removed: 3 })
    const expected = ids(3).flatMap((id) => [shotKeys(OWNER, id).full, shotKeys(OWNER, id).thumb])
    expect(removedKeys().sort()).toEqual(expected.sort())
  })

  it('is done with removed 0 and no R2 call when the owner has no grants', async () => {
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'done', removed: 0 })
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('pages past the 1,000-row cap: 2,500 ids are read in 1,000-row ranges and all 5,000 keys are removed', async () => {
    rpcState.all = ids(2500)
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'done', removed: 2500 })
    expect(rpcState.ranges.slice(0, 3)).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
    expect(new Set(removedKeys()).size).toBe(5000)
  })

  it('reads exactly 1,000 ids as complete (no id lost at the page edge)', async () => {
    rpcState.all = ids(1000)
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'done', removed: 1000 })
    expect(new Set(removedKeys()).size).toBe(2000)
  })

  it.each([
    ['count is null', 3, null],
    ['count is larger than the rows the pages returned', 1000, 1500],
    ['count is smaller than the rows read', 3, 2],
  ] as const)('fails closed with server_error and removes nothing when %s', async (_name, rows, count) => {
    rpcState.all = ids(rows)
    rpcState.count = count
    const r = await purgeOwnerObjects(OWNER)
    expect(r).toEqual({ status: 'error', code: 'server_error' })
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('fails closed with server_error before any R2 call when the paged ids contain a duplicate', async () => {
    rpcState.all = [...ids(5), idAt(2)]
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'error', code: 'server_error' })
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('fails closed on a duplicate that straddles a page edge (id 0 repeated at row 1,000)', async () => {
    rpcState.all = [...ids(1000), idAt(0)]
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'error', code: 'server_error' })
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('answers not_admin on 42501 and makes no R2 call (a non-admin cannot reach R2)', async () => {
    rpcState.error = { code: '42501', message: 'only an admin can list upload grants' }
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'error', code: 'not_admin' })
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('answers server_error for any other database error, without database text, and makes no R2 call', async () => {
    rpcState.error = { code: 'XX000', message: 'secret-db-text' }
    const r = await purgeOwnerObjects(OWNER)
    expect(r).toEqual({ status: 'error', code: 'server_error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
    expect(r2.remove).not.toHaveBeenCalled()
  })
})

describe('purgeOwnerObjects: removing the objects', () => {
  it('stops and answers r2_error when R2 fails: later batches are never started', async () => {
    rpcState.all = ids(300)
    r2.remove.mockRejectedValue(new Error('R2 DELETE failed: 500'))
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'error', code: 'r2_error' })
    expect(r2.remove.mock.calls.length).toBeGreaterThan(0)
    expect(r2.remove.mock.calls.length).toBeLessThanOrEqual(40)
  })

  it('answers r2_unavailable when R2 is not configured', async () => {
    rpcState.all = ids(3)
    r2.remove.mockRejectedValue(new Error('R2 not configured: R2_BUCKET'))
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'error', code: 'r2_unavailable' })
  })

  it('answers r2_error when only a thumb removal fails mid-purge, and does not report done', async () => {
    rpcState.all = ids(50)
    const bad = shotKeys(OWNER, idAt(10)).thumb
    r2.remove.mockImplementation(async (k: string) => {
      if (k === bad) throw new Error('R2 DELETE failed: 503')
    })
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'error', code: 'r2_error' })
  })

  it('is retry-safe: a second run after a partial failure removes every key and is done', async () => {
    rpcState.all = ids(30)
    r2.remove.mockRejectedValueOnce(new Error('R2 DELETE failed: 500'))
    expect(await purgeOwnerObjects(OWNER)).toMatchObject({ status: 'error' })
    r2.remove.mockReset().mockResolvedValue(undefined)
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'done', removed: 30 })
    expect(r2.remove).toHaveBeenCalledTimes(60)
  })

  it('removes in parallel but never more than 40 keys at once, and a 2,000-grant owner finishes inside a function timeout', async () => {
    rpcState.all = ids(2000)
    let inflight = 0
    let peak = 0
    r2.remove.mockImplementation(async () => {
      inflight++
      peak = Math.max(peak, inflight)
      await new Promise((r) => setTimeout(r, 5))
      inflight--
    })
    // Serial removal would take 4,000 x 5 ms = 20 s and miss the 8 s limit; bounded parallelism takes about a second.
    expect(await purgeOwnerObjects(OWNER)).toEqual({ status: 'done', removed: 2000 })
    expect(r2.remove).toHaveBeenCalledTimes(4000)
    expect(peak).toBeGreaterThan(1)
    expect(peak).toBeLessThanOrEqual(40)
  }, 8000)
})
