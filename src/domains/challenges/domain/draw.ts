import { formatPromptRef } from './decks'

/** What a draw needs from a deck; the built-in `Deck` satisfies it, and a user deck maps to it later. */
export type DrawDeck = {
  slug: string
  title: string
  kind: 'prompt' | 'modifier'
  own?: true
  prompts: readonly { key: string; text: string; lessonSlug?: string }[]
}
/** One drawn Prompt: its ref, the text to show and save, and the lesson it points to (lessons deck only). */
export type Drawn = { ref: string; text: string; lessonSlug?: string }
type DrawOpts = { random: () => number; exclude?: ReadonlySet<string> }

const poolOf = (decks: readonly DrawDeck[], kind: DrawDeck['kind']): Drawn[] =>
  decks
    .filter((d) => d.kind === kind)
    .flatMap((d) =>
      d.prompts.map((p) => ({
        ref: formatPromptRef(d.own ? { kind: 'user', id: p.key } : { kind: 'builtin', deck: d.slug, key: p.key }),
        text: p.text,
        ...(p.lessonSlug ? { lessonSlug: p.lessonSlug } : {}),
      })),
    )

function pick(decks: readonly DrawDeck[], kind: DrawDeck['kind'], { random, exclude }: DrawOpts): Drawn | null {
  const pool = poolOf(decks, kind).filter((d) => !exclude?.has(d.ref))
  // Clamp: a random() of exactly 1 (or a bad source) must not index past the end.
  return pool[Math.min(Math.floor(random() * pool.length), pool.length - 1)] ?? null
}

/** Draws one Prompt uniformly from the prompt decks, skipping excluded refs; null when none is left. */
export const draw = (decks: readonly DrawDeck[], opts: DrawOpts): Drawn | null => pick(decks, 'prompt', opts)

/** Draws one twist uniformly from the modifier decks, skipping excluded refs; null when none is left. */
export const drawModifier = (decks: readonly DrawDeck[], opts: DrawOpts): Drawn | null => pick(decks, 'modifier', opts)

/** `size * size` distinct Prompts in random order from the prompt decks (a deck given twice counts once); null when the pool is short. */
export function drawCells(decks: readonly DrawDeck[], size: 3 | 5, random: () => number): Drawn[] | null {
  const pool = [...new Map(poolOf(decks, 'prompt').map((d) => [d.ref, d])).values()]
  if (pool.length < size * size) return null
  // Fisher-Yates; random() is clamped like pick() so a source that returns 1 cannot index past the end.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.min(Math.floor(random() * (i + 1)), i)
    ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
  }
  return pool.slice(0, size * size)
}
