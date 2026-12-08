import { beforeEach, describe, expect, it, vi } from 'vitest'

// Characterisation (B3): `openBoards()` in challenges/server/boards.ts exists, so these pass on the current code by
// design. The Supabase client is a recorder returning canned Board rows (it does not filter, so the closed filter is
// asserted on the query chain, and ended Boards by feeding rows the query would still return).
const h = vi.hoisted(() => ({
  user: null as { id: string } | null,
  rows: [] as unknown[],
  error: null as { code: string; message: string } | null,
  chain: [] as [string, ...unknown[]][],
  from: [] as string[],
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: h.user }, error: null }) },
    from(table: string) {
      h.from.push(table)
      const b: Record<string, unknown> = {}
      for (const m of ['select', 'is', 'order', 'eq']) b[m] = (...a: unknown[]) => (h.chain.push([m, ...a]), b)
      b.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve({ data: h.rows, error: h.error }).then(ok, ko)
      return b
    },
  }),
}))

const { openBoards } = await import('@/domains/challenges/server/boards')

const NOW = new Date('2026-10-17T12:00:00Z')
const board = (id: string, createdAt: string, endsAt: string | null = null) => ({ id, name: `Board ${id}`, created_at: createdAt, ends_at: endsAt, closed_at: null })

beforeEach(() => {
  h.user = { id: '00000000-0000-4000-8000-000000000001' }
  h.rows = []
  h.error = null
  h.chain = []
  h.from = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('openBoards', () => {
  it('returns [] without reading boards when signed out', async () => {
    h.user = null
    h.rows = [board('a', '2026-10-10T00:00:00Z')]
    expect(await openBoards(NOW)).toEqual([])
    expect(h.from).toEqual([])
  })
  it('keeps an open Board, mapped to id, name and createdAt', async () => {
    h.rows = [board('a', '2026-10-10T00:00:00Z')]
    expect(await openBoards(NOW)).toEqual([{ id: 'a', name: 'Board a', createdAt: '2026-10-10T00:00:00Z' }])
  })
  it('asks only for Boards with closed_at null, so a closed Board is never read', async () => {
    await openBoards(NOW)
    expect(h.from).toEqual(['boards'])
    expect(h.chain).toContainEqual(['is', 'closed_at', null])
  })
  it('asks newest first: created_at descending', async () => {
    await openBoards(NOW)
    expect(h.chain).toContainEqual(['order', 'created_at', { ascending: false }])
  })
  it('drops an ended Board (ends_at passed) and keeps one ending later or with no end', async () => {
    h.rows = [
      board('ended', '2026-10-09T00:00:00Z', '2026-10-17T11:59:59Z'),
      board('endsNow', '2026-10-09T00:00:00Z', '2026-10-17T12:00:00Z'),
      board('later', '2026-10-08T00:00:00Z', '2026-10-17T12:00:01Z'),
      board('noEnd', '2026-10-07T00:00:00Z'),
    ]
    expect((await openBoards(NOW)).map((b) => b.id)).toEqual(['later', 'noEnd'])
  })
  it('keeps the query order (newest first) for the Boards it returns', async () => {
    h.rows = [board('new', '2026-10-12T00:00:00Z'), board('old', '2026-10-01T00:00:00Z')]
    expect((await openBoards(NOW)).map((b) => b.id)).toEqual(['new', 'old'])
  })
  it('throws, logging only the code, when the read errors', async () => {
    h.error = { code: 'XX000', message: 'secret-db-text' }
    const err = await openBoards(NOW).catch((e: unknown) => e)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})
