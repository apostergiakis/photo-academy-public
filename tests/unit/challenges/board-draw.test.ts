import { describe, expect, it } from 'vitest'
import type { DrawDeck } from '@/domains/challenges/domain/draw'
import { drawMemberTarget, poolSize } from '@/domains/challenges/domain/boards'

// Red first: challenges/domain/boards.ts does not exist yet.
const deck = (slug: string, keys: string[], kind: DrawDeck['kind'] = 'prompt'): DrawDeck => ({
  slug, title: slug, kind, prompts: keys.map((key) => ({ key, text: `Text ${key}` })),
})
const colours = deck('colours', ['red', 'blue', 'green'])
const subjects = deck('subjects', ['door', 'tree'])
const twists = deck('modifiers', ['from-low'], 'modifier')

// mulberry32: small seeded PRNG so the property test is reproducible.
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

describe('poolSize', () => {
  it('counts distinct prompt refs across decks', () => {
    expect(poolSize([colours, subjects])).toBe(5)
  })
  it('counts a deck given twice once', () => {
    expect(poolSize([colours, colours, subjects])).toBe(5)
  })
  it('ignores modifier decks', () => {
    expect(poolSize([colours, twists])).toBe(3)
  })
  it('is 0 for no decks, only modifier decks, or an empty deck', () => {
    expect(poolSize([])).toBe(0)
    expect(poolSize([twists])).toBe(0)
    expect(poolSize([deck('empty', [])])).toBe(0)
  })
})

describe('drawMemberTarget', () => {
  it('never returns a taken ref while untaken Prompts remain', () => {
    const taken = new Set(['colours/red', 'subjects/door'])
    for (let i = 0; i < 20; i++) {
      const drawn = drawMemberTarget([colours, subjects], taken, () => i / 20)
      expect(drawn && taken.has(drawn.ref)).toBe(false)
    }
  })

  it('returns the only untaken Prompt', () => {
    const taken = new Set(['colours/red', 'colours/blue', 'subjects/door', 'subjects/tree'])
    expect(drawMemberTarget([colours, subjects], taken, () => 0.5)).toEqual({ ref: 'colours/green', text: 'Text green' })
  })

  it('repeats from the full pool once every Prompt is taken', () => {
    const taken = new Set(['colours/red', 'colours/blue', 'colours/green'])
    const refs = Array.from({ length: 3 }, (_, i) => drawMemberTarget([colours], taken, () => i / 3)?.ref)
    expect(refs.sort()).toEqual(['colours/blue', 'colours/green', 'colours/red'])
  })

  it('is null for an empty pool, and for modifier decks only', () => {
    expect(drawMemberTarget([], new Set(), () => 0)).toBeNull()
    expect(drawMemberTarget([twists], new Set(), () => 0)).toBeNull()
  })

  it('does not mutate the taken set', () => {
    const taken = new Set(['colours/red'])
    drawMemberTarget([colours], taken, () => 0)
    expect([...taken]).toEqual(['colours/red'])
  })

  it('property: 1,000 seeded draws never repeat while the pool has unused Prompts', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const random = mulberry32(seed)
      const decks = Array.from({ length: 1 + Math.floor(random() * 3) }, (_, d) =>
        deck(`d${d}`, Array.from({ length: 1 + Math.floor(random() * 6) }, (_, k) => `k${k}`)),
      )
      const size = poolSize(decks)
      // Take a random strict subset, then draw: result must be outside it.
      const all = decks.flatMap((d) => d.prompts.map((p) => `${d.slug}/${p.key}`))
      const taken = new Set(all.filter(() => random() < 0.5))
      if (taken.size === size) taken.delete(all[0] ?? '')
      const drawn = drawMemberTarget(decks, taken, random)
      expect(drawn, `seed ${seed}`).not.toBeNull()
      expect(taken.has(drawn!.ref), `seed ${seed}`).toBe(false)
    }
  })

  it('property: drawing and taking in turn yields every Prompt once before any repeat', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const random = mulberry32(seed)
      const decks = [deck('a', ['1', '2', '3', '4']), deck('b', ['1', '2', '3'])]
      const taken = new Set<string>()
      for (let i = 0; i < poolSize(decks); i++) {
        const drawn = drawMemberTarget(decks, taken, random)!
        expect(taken.has(drawn.ref), `seed ${seed} draw ${i}`).toBe(false)
        taken.add(drawn.ref)
      }
      expect(taken.size).toBe(7)
      expect(drawMemberTarget(decks, taken, random)).not.toBeNull()
    }
  })
})
