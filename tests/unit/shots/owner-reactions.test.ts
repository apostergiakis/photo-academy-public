import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, SHOT_A, SHOT_B } from './support'

// E5 reads, src/domains/shots/server/reaction-reads.ts (server-only, NOT in the 'use server' file: a 'use server' module
// turns every export into a public endpoint).
//   ownerReactions(shotId): Promise<{ key, label }[]>   select exactly 'prompt_key' from reactions, eq shot_id; distinct
//     prompts in PROMPT-FILE order (not row order), unknown keys dropped, no counts or names anywhere in the result.
//   myReactions(shotId): Promise<string[]>   select exactly 'prompt_key', eq shot_id; the viewer's own keys (RLS scopes the
//     rows to the reactor on a Shot they do not own); no reactor_id filter, that column has no select grant.
//   ownReactedShotIds(shotIds): Promise<Set<string>>   select exactly 'shot_id', .in('shot_id', ids); a Set, so distinct and
//     count-free; an empty id list answers an empty Set without a query.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/reaction-prompts', () => ({
  reactionPrompts: async () => [
    { key: 'tell-me-more', label: 'Tell me more' },
    { key: 'sharp-eyes', label: 'Sharp eyes' },
    { key: 'love-the-light', label: 'Love the light' },
  ],
}))

const { ownerReactions, myReactions, ownReactedShotIds } = await import('@/domains/shots/server/reaction-reads')

const rows = (...keys: string[]) => keys.map((prompt_key) => ({ prompt_key }))
const selects = () => db.of('reactions', 'select')

beforeEach(() => {
  db.reset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('ownerReactions', () => {
  it("selects exactly 'prompt_key' for the Shot, and never reactor_id or created_at", async () => {
    db.results['reactions.select'] = { rows: rows('sharp-eyes') }
    await ownerReactions(SHOT_A)
    expect(selects()).toHaveLength(1)
    const chain = selects()[0]!.chain
    expect(chain.filter(([m]) => m === 'select')).toEqual([['select', 'prompt_key']])
    expect(chain.filter(([m]) => m === 'eq')).toEqual([['eq', 'shot_id', SHOT_A]])
    expect(JSON.stringify(chain)).not.toMatch(/reactor_id|created_at|count/)
    expect(db.calls.every((c) => c.table === 'reactions')).toBe(true)
  })

  it('returns distinct prompts as { key, label }, in prompt-file order whatever the row order', async () => {
    db.results['reactions.select'] = { rows: rows('love-the-light', 'tell-me-more', 'love-the-light', 'tell-me-more', 'tell-me-more') }
    expect(await ownerReactions(SHOT_A)).toEqual([
      { key: 'tell-me-more', label: 'Tell me more' },
      { key: 'love-the-light', label: 'Love the light' },
    ])
  })

  it('drops keys that are no longer in the prompt file', async () => {
    db.results['reactions.select'] = { rows: rows('retired-prompt', 'sharp-eyes') }
    expect(await ownerReactions(SHOT_A)).toEqual([{ key: 'sharp-eyes', label: 'Sharp eyes' }])
  })

  it('answers an empty list when nobody reacted, and when every key is unknown', async () => {
    db.results['reactions.select'] = { rows: [] }
    expect(await ownerReactions(SHOT_A)).toEqual([])
    db.results['reactions.select'] = { rows: rows('retired-prompt') }
    expect(await ownerReactions(SHOT_A)).toEqual([])
  })

  it('carries no counts, names or extra fields in any item', async () => {
    db.results['reactions.select'] = { rows: [{ prompt_key: 'sharp-eyes', reactor_id: 'x', created_at: 'y', count: 9 }, { prompt_key: 'sharp-eyes' }] }
    const out = await ownerReactions(SHOT_A)
    expect(out).toEqual([{ key: 'sharp-eyes', label: 'Sharp eyes' }])
    expect(JSON.stringify(out)).not.toMatch(/reactor|created|count|\b9\b/)
  })
})

describe('myReactions', () => {
  it("selects exactly 'prompt_key' for the Shot, with no reactor_id filter", async () => {
    db.results['reactions.select'] = { rows: rows('sharp-eyes') }
    await myReactions(SHOT_A)
    const chain = selects()[0]!.chain
    expect(chain.filter(([m]) => m === 'select')).toEqual([['select', 'prompt_key']])
    expect(chain.filter(([m]) => m === 'eq')).toEqual([['eq', 'shot_id', SHOT_A]])
    expect(JSON.stringify(chain)).not.toMatch(/reactor_id|created_at/)
  })

  it("returns the viewer's keys as strings", async () => {
    db.results['reactions.select'] = { rows: rows('sharp-eyes', 'tell-me-more') }
    expect((await myReactions(SHOT_A)).sort()).toEqual(['sharp-eyes', 'tell-me-more'])
  })

  it('answers an empty list when the viewer has no Reactions', async () => {
    db.results['reactions.select'] = { rows: [] }
    expect(await myReactions(SHOT_A)).toEqual([])
  })
})

describe('ownReactedShotIds', () => {
  it("selects exactly 'shot_id' with .in('shot_id', ids), nothing else", async () => {
    db.results['reactions.select'] = { rows: [{ shot_id: SHOT_A }] }
    await ownReactedShotIds([SHOT_A, SHOT_B])
    const chain = selects()[0]!.chain
    expect(chain.filter(([m]) => m === 'select')).toEqual([['select', 'shot_id']])
    expect(chain.filter(([m]) => m === 'in')).toEqual([['in', 'shot_id', [SHOT_A, SHOT_B]]])
    expect(JSON.stringify(chain)).not.toMatch(/reactor_id|created_at|prompt_key|count/)
  })

  it('returns a Set of Shot ids: distinct however many Reactions a Shot has, no counts', async () => {
    db.results['reactions.select'] = { rows: [{ shot_id: SHOT_A }, { shot_id: SHOT_A }, { shot_id: SHOT_A }] }
    const out = await ownReactedShotIds([SHOT_A, SHOT_B])
    expect(out).toBeInstanceOf(Set)
    expect([...out]).toEqual([SHOT_A])
  })

  it('answers an empty Set for an empty id list without querying', async () => {
    expect(await ownReactedShotIds([])).toEqual(new Set())
    expect(db.calls).toEqual([])
  })
})
