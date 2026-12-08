import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PORTRAIT, SHOT_1, VIEWER } from '../../fixtures/guess'

// Review round 1 (MEDIUM): every export of a 'use server' file is a public server action. guess.ts must export only
// guessTechniqueAction; the viewer's own-guess read lives in a plain server-only module that authenticates and scopes itself.
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  row: null as { technique: string } | null,
  error: null as { code: string } | null,
  filters: [] as [string, unknown][],
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const q = {
      select: () => q,
      eq: (col: string, val: unknown) => (db.filters.push([col, val]), q),
      maybeSingle: async () => ({ data: db.row, error: db.error }),
    }
    return { auth: { getUser: async () => ({ data: { user: db.user }, error: null }) }, from: () => q }
  },
}))

const { myGuess } = await import('@/domains/challenges/server/guess-reads')

beforeEach(() => {
  db.user = { id: VIEWER }
  db.row = null
  db.error = null
  db.filters = []
})

describe("guess.ts ('use server')", () => {
  it('exports only the action, so no read is a public endpoint', () => {
    const src = readFileSync('src/domains/challenges/server/guess.ts', 'utf8')
    expect([...src.matchAll(/^export\s+(?:async\s+)?(?:function|const)\s+(\w+)/gm)].map((m) => m[1])).toEqual(['guessTechniqueAction'])
  })
})

describe('myGuess (guess-reads.ts)', () => {
  it("returns the viewer's own stored technique", async () => {
    db.row = { technique: PORTRAIT }
    expect(await myGuess(SHOT_1)).toBe(PORTRAIT)
  })
  it('returns null when there is no guess', async () => {
    expect(await myGuess(SHOT_1)).toBeNull()
  })
  it('filters by shot and by the verified user id', async () => {
    await myGuess(SHOT_1)
    expect(db.filters).toEqual(expect.arrayContaining([['shot_id', SHOT_1], ['guesser_id', VIEWER]]))
  })
  it('returns null without reading when nobody is signed in', async () => {
    db.user = null
    expect(await myGuess(SHOT_1)).toBeNull()
    expect(db.filters).toEqual([])
  })
  it('throws on a database error', async () => {
    db.error = { code: 'XX000' }
    await expect(myGuess(SHOT_1)).rejects.toThrow('myGuess failed (XX000)')
  })
})
