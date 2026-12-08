import type { Deck } from './decks'

/** A deck as the spin page's client sees it: the text already resolved for the learner's device. */
export type SpinDeck = {
  slug: string
  title: string
  summary: string
  kind: Deck['kind']
  /** True for the learner's own deck (slug is its uuid, prompt keys are prompt uuids). */
  own?: true
  prompts: { key: string; text: string; lessonSlug?: string }[]
}

/** Resolves each Prompt's text for the device (phone text on a phone) and drops lesson Prompts for lessons it hides. */
export function decksForDevice(decks: readonly Deck[], device: 'camera' | 'phone' | null, visibleLessons: ReadonlySet<string>): SpinDeck[] {
  return decks.map(({ slug, title, summary, kind, prompts }) => ({
    slug,
    title,
    summary,
    kind,
    prompts: prompts
      .filter((p) => p.lessonSlug === undefined || visibleLessons.has(p.lessonSlug))
      .map((p) => ({ key: p.key, text: (device === 'phone' && p.phoneText) || p.text, ...(p.lessonSlug ? { lessonSlug: p.lessonSlug } : {}) })),
  }))
}
