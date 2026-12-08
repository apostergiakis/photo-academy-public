import { z } from 'zod'

/** Authored prompt keys and deck slugs (a deck slug is its file stem). */
export const PROMPT_KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/
// A generated lesson key carries `--`, which PROMPT_KEY forbids, so generated and authored keys cannot collide.
const REF_KEY = /^[a-z0-9]+(-{1,2}[a-z0-9]+)*$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const text = (max: number) => z.string().trim().min(1).max(max)
const head = { title: text(60), summary: text(160) }

const promptSchema = z.strictObject({ key: z.string().regex(PROMPT_KEY), text: text(120), phoneText: text(120).optional() })

const staticSchema = z.strictObject({
  ...head,
  kind: z.enum(['prompt', 'modifier']),
  prompts: z.array(promptSchema).min(1).max(200),
}).superRefine((deck, ctx) => {
  const seen = new Set<string>()
  for (const [i, p] of deck.prompts.entries()) {
    if (seen.has(p.key)) ctx.addIssue({ code: 'custom', path: ['prompts', i, 'key'], message: `duplicate key ${p.key}` })
    seen.add(p.key)
  }
})

const lessonsSchema = z.strictObject({
  ...head,
  kind: z.literal('prompt'),
  source: z.literal('lessons'),
  overrides: z.record(z.string(), text(120)).optional(),
})

const deckFileSchema = z.union([staticSchema, lessonsSchema])

export type LessonsDeckFile = z.infer<typeof lessonsSchema>
export type DeckFile = z.infer<typeof deckFileSchema>
export type BuiltinPrompt = { key: string; text: string; phoneText?: string; lessonSlug?: string }
export type Deck = { slug: string; title: string; kind: 'prompt' | 'modifier'; summary: string; prompts: BuiltinPrompt[] }
export type PromptRef = { kind: 'builtin'; deck: string; key: string } | { kind: 'user'; id: string }

/** Validates a deck file's content; throws a ZodError when invalid. */
export function parseDeckFile(input: unknown): DeckFile {
  return deckFileSchema.parse(input)
}

/** The Prompt key generated for a lesson slug (`/` becomes `--`). */
export function lessonPromptKey(lessonSlug: string): string {
  return lessonSlug.replaceAll('/', '--')
}

/** Builds the lessons deck: one Prompt per lesson, in the given order; throws naming an override with no lesson. */
export function buildLessonDeck(slug: string, file: LessonsDeckFile, lessons: readonly { slug: string; title: string }[]): Deck {
  const overrides = file.overrides ?? {}
  const known = new Set(lessons.map((l) => l.slug))
  for (const s of Object.keys(overrides)) {
    if (!known.has(s)) throw new Error(`override names unknown lesson ${s}`)
  }
  return {
    slug,
    title: file.title,
    kind: file.kind,
    summary: file.summary,
    prompts: lessons.map((l) => ({ key: lessonPromptKey(l.slug), text: overrides[l.slug] ?? `Find ${l.title} in the wild`, lessonSlug: l.slug })),
  }
}

/** Reads a stored Prompt ref (`<deck>/<key>` or a user Prompt uuid); null when it is neither. */
export function parsePromptRef(s: string): PromptRef | null {
  if (UUID.test(s)) return { kind: 'user', id: s }
  const parts = s.split('/')
  const [deck, key] = parts
  if (parts.length !== 2 || deck === undefined || key === undefined) return null
  // A uuid also fits the deck slug shape; refusing it keeps the two ref kinds disjoint.
  return PROMPT_KEY.test(deck) && !UUID.test(deck) && REF_KEY.test(key) ? { kind: 'builtin', deck, key } : null
}

/** Inverse of parsePromptRef. */
export function formatPromptRef(ref: PromptRef): string {
  return ref.kind === 'user' ? ref.id : `${ref.deck}/${ref.key}`
}
