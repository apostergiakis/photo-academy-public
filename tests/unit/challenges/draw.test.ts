import { describe, expect, it } from 'vitest'
import { drawModifier, draw, type DrawDeck } from '@/domains/challenges/domain/draw'
import { parsePromptRef } from '@/domains/challenges/domain/decks'

// Red first: challenges/domain/draw.ts does not exist yet. `random` is injected; i/n over n candidates hits each once.
const deck = (slug: string, kind: DrawDeck['kind'], keys: string[], extra: Partial<DrawDeck['prompts'][number]> = {}): DrawDeck => ({
  slug,
  title: slug, // DrawDeck carries a title for the captions; draw ignores it
  kind,
  prompts: keys.map((key) => ({ key, text: `Text ${key}`, ...extra })),
})
const colours = deck('colours', 'prompt', ['red', 'blue', 'green'])
const subjects = deck('subjects', 'prompt', ['door', 'tree'])
const twists = deck('modifiers', 'modifier', ['from-low', 'through-glass'])

const sweep = (n: number) => Array.from({ length: n }, (_, i) => i / n)
const hits = (n: number, run: (random: () => number) => { ref: string } | null) =>
  sweep(n).map((r) => run(() => r)?.ref)

describe('draw: prompt decks', () => {
  it('a single-deck draw reaches every Prompt exactly once as random sweeps [0,1)', () => {
    expect(hits(3, (random) => draw([colours], { random })).sort()).toEqual(['colours/blue', 'colours/green', 'colours/red'])
  })

  it('a multi-deck draw is uniform over all Prompts of all selected decks', () => {
    expect(hits(5, (random) => draw([colours, subjects], { random })).sort()).toEqual([
      'colours/blue', 'colours/green', 'colours/red', 'subjects/door', 'subjects/tree',
    ])
  })

  it('random just below 1 never overruns the list', () => {
    expect(draw([colours], { random: () => 0.9999999999 })).not.toBeNull()
  })

  it('returns the ref as <deck>/<key>, the text and the lessonSlug the Prompt carries', () => {
    const lessons = deck('find-it', 'prompt', ['alpha--first'], { lessonSlug: 'alpha/first' })
    expect(draw([lessons], { random: () => 0 })).toEqual({ ref: 'find-it/alpha--first', text: 'Text alpha--first', lessonSlug: 'alpha/first' })
  })

  it('omits lessonSlug for a Prompt without one', () => {
    const drawn = draw([colours], { random: () => 0 })
    expect(drawn?.lessonSlug).toBeUndefined()
    expect(drawn).toMatchObject({ text: expect.stringMatching(/^Text /) })
  })

  it('exclude removes those refs from the pool and the rest stay uniform', () => {
    const exclude = new Set(['colours/red', 'subjects/door'])
    expect(hits(3, (random) => draw([colours, subjects], { random, exclude })).sort()).toEqual(['colours/blue', 'colours/green', 'subjects/tree'])
  })

  it('exclude ignores refs that are not in the pool', () => {
    expect(hits(2, (random) => draw([subjects], { random, exclude: new Set(['colours/red', 'nope']) })).sort()).toEqual(['subjects/door', 'subjects/tree'])
  })

  it('returns null when every Prompt is excluded', () => {
    const exclude = new Set(['subjects/door', 'subjects/tree'])
    expect(draw([subjects], { random: () => 0.5, exclude })).toBeNull()
  })

  it('returns null for an empty selection and for a deck with no Prompts', () => {
    expect(draw([], { random: () => 0.5 })).toBeNull()
    expect(draw([deck('empty', 'prompt', [])], { random: () => 0.5 })).toBeNull()
  })

  it('ignores modifier decks: a selection of only a modifier deck draws nothing', () => {
    expect(draw([twists], { random: () => 0 })).toBeNull()
  })

  it('never returns a modifier Prompt when a modifier deck is mixed into the selection', () => {
    const refs = hits(5, (random) => draw([colours, twists, subjects], { random }))
    expect(refs.some((r) => r?.startsWith('modifiers/'))).toBe(false)
    expect(refs).toHaveLength(5)
  })
})

describe('drawModifier: modifier decks', () => {
  it('draws uniformly over modifier decks only', () => {
    expect(hits(2, (random) => drawModifier([colours, twists, subjects], { random })).sort()).toEqual(['modifiers/from-low', 'modifiers/through-glass'])
  })

  it('returns null when no modifier deck is passed (prompt decks contribute nothing)', () => {
    expect(drawModifier([colours, subjects], { random: () => 0 })).toBeNull()
    expect(drawModifier([], { random: () => 0 })).toBeNull()
  })

  it('honours exclude and returns null when all are excluded', () => {
    expect(drawModifier([twists], { random: () => 0, exclude: new Set(['modifiers/from-low']) })?.ref).toBe('modifiers/through-glass')
    expect(drawModifier([twists], { random: () => 0, exclude: new Set(['modifiers/from-low', 'modifiers/through-glass']) })).toBeNull()
  })
})

// S6 (red first): an own deck sets `own: true`, its slug is the deck uuid and each prompt key is the prompt uuid; the
// ref is the bare prompt uuid, which parsePromptRef reads as a user Prompt. Built-in decks keep `<deck>/<key>`.
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const DECK_ID = '33333333-3333-4333-8333-333333333333'
const own = (kind: DrawDeck['kind'], n: number): DrawDeck => ({
  slug: DECK_ID,
  title: 'Mine',
  kind,
  own: true,
  prompts: Array.from({ length: n }, (_, i) => ({ key: U(i + 1), text: `Mine ${i + 1}` })),
})

describe('draw: own decks', () => {
  it('yields the prompt uuid as the ref, with the text, and the ref reads back as a user Prompt', () => {
    const drawn = draw([own('prompt', 1)], { random: () => 0 })
    expect(drawn).toEqual({ ref: U(1), text: 'Mine 1' })
    expect(parsePromptRef(drawn!.ref)).toEqual({ kind: 'user', id: U(1) })
  })

  it('never puts the deck slug in the ref', () => {
    for (const ref of hits(3, (random) => draw([own('prompt', 3)], { random }))) {
      expect(ref).not.toContain(DECK_ID)
      expect(ref).not.toContain('/')
    }
  })

  it('reaches every own Prompt exactly once as random sweeps [0,1)', () => {
    expect(hits(3, (random) => draw([own('prompt', 3)], { random })).sort()).toEqual([U(1), U(2), U(3)])
  })

  it('mixes with built-in decks: own refs are bare uuids, built-in refs stay <deck>/<key>', () => {
    const refs = hits(5, (random) => draw([colours, own('prompt', 2)], { random })).sort()
    expect(refs).toEqual([U(1), U(2), 'colours/blue', 'colours/green', 'colours/red'])
    expect(refs.filter((r) => parsePromptRef(r!)?.kind === 'user')).toHaveLength(2)
    expect(refs.filter((r) => parsePromptRef(r!)?.kind === 'builtin')).toHaveLength(3)
  })

  it('built-in decks without own keep the <deck>/<key> ref (unchanged)', () => {
    expect(draw([colours], { random: () => 0 })?.ref).toBe('colours/red')
    expect(parsePromptRef(draw([colours], { random: () => 0 })!.ref)).toEqual({ kind: 'builtin', deck: 'colours', key: 'red' })
  })

  it('exclude works on the uuid ref', () => {
    expect(hits(2, (random) => draw([own('prompt', 3)], { random, exclude: new Set([U(2)]) })).sort()).toEqual([U(1), U(3)])
    expect(draw([own('prompt', 1)], { random: () => 0, exclude: new Set([U(1)]) })).toBeNull()
  })

  it('an own modifier deck yields uuid refs from drawModifier and is ignored by draw', () => {
    const twist = own('modifier', 2)
    expect(draw([twist], { random: () => 0 })).toBeNull()
    const drawn = drawModifier([twist, colours], { random: () => 0 })
    expect(drawn).toEqual({ ref: U(1), text: 'Mine 1' })
    expect(parsePromptRef(drawn!.ref)).toEqual({ kind: 'user', id: U(1) })
  })

  it('an empty own deck contributes nothing', () => {
    expect(draw([own('prompt', 0)], { random: () => 0 })).toBeNull()
  })
})
