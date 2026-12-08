import matter from 'gray-matter'
import { z } from 'zod'
import { APERTURE_STOPS } from './aperture-dof'
import type { Figure } from './content'

type Kind = 'diagram' | 'demo'

function entry<N extends string, K extends Kind, S extends z.ZodType>(name: N, kind: K, params: S) {
  return {
    kind,
    params,
    parse: (raw: unknown) => {
      const r = params.safeParse(raw)
      return r.success ? ({ ok: true, name, kind, params: r.data } as const) : ({ ok: false, error: z.prettifyError(r.error) } as const)
    },
  }
}

/** Embeds a lesson may hold: name, kind (diagram = static, demo = interactive) and a strict parameter schema (enums and bounded numbers only). */
export const EMBEDS = {
  'aperture-dof': entry(
    'aperture-dof',
    'demo',
    z.strictObject({ start: z.number().refine((f) => APERTURE_STOPS.some((s) => s.f === f), 'must be one of the seven stops').default(5.6) }),
  ),
  'aperture-openings': entry('aperture-openings', 'diagram', z.strictObject({})),
  'focal-length-view': entry('focal-length-view', 'diagram', z.strictObject({})),
  'distance-and-blur': entry('distance-and-blur', 'diagram', z.strictObject({})),
  'light-direction': entry('light-direction', 'diagram', z.strictObject({})),
  'histogram-reading': entry('histogram-reading', 'diagram', z.strictObject({ shape: z.enum(['clipped', 'high-key', 'low-key']).default('clipped') })),
  'stops-ladder': entry('stops-ladder', 'diagram', z.strictObject({})),
  'metering-patterns': entry('metering-patterns', 'diagram', z.strictObject({})),
  'mode-dial': entry('mode-dial', 'diagram', z.strictObject({})),
  'tap-to-focus': entry('tap-to-focus', 'diagram', z.strictObject({})),
  'shutter-speed': entry(
    'shutter-speed',
    'demo',
    z.strictObject({ start: z.enum(['1/1000', '1/500', '1/250', '1/125', '1/60', '1/30', '1/15', '1/8', '1/4']).default('1/125') }),
  ),
  'exposure-triangle': entry('exposure-triangle', 'demo', z.strictObject({ balance: z.enum(['none', 'aperture', 'shutter', 'iso']).default('none') })),
  'composition-grid': entry(
    'composition-grid',
    'demo',
    z.strictObject({
      image: z.string().regex(/^\/lessons\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/),
      start: z.enum(['off', 'thirds', 'golden', 'diagonals']).default('thirds'),
    }),
  ),
}

type Registry = typeof EMBEDS
export type ParsedEmbed = Extract<ReturnType<Registry[keyof Registry]['parse']>, { ok: true }>
export type EmbedResult = ParsedEmbed | { ok: false; error: string }

const isName = (n: string): n is keyof Registry => Object.hasOwn(EMBEDS, n)

/**
 * Parses and validates the YAML inside an `embed` block with gray-matter's safe YAML engine, so content can
 * never run code. Never throws.
 */
export function parseEmbed(source: string): EmbedResult {
  // The document separator would end the YAML early and hide the rest from the schema.
  if (/^---/m.test(source)) return { ok: false, error: 'an embed holds one YAML mapping, no "---" line' }
  // js-yaml 3 turns a `__proto__` key into a prototype, and gray-matter then drops it, so the schema would never see it.
  if (source.includes('__proto__')) return { ok: false, error: 'forged "__proto__" key' }
  let raw: unknown
  try {
    // gray-matter's YAML engine is js-yaml safeLoad (no !!js/* tags); the language is fixed by the bare "---" opener.
    raw = matter(`---\n${source}\n---\n`).data
  } catch (e) {
    return { ok: false, error: `YAML does not parse (${e instanceof Error ? (e.message.split('\n')[0] ?? '') : 'unknown'})` }
  }
  const head = z.looseObject({ name: z.string() }).safeParse(raw)
  if (!head.success) return { ok: false, error: 'an embed needs a mapping with a string "name"' }
  const { name, ...params } = head.data
  if (!isName(name)) return { ok: false, error: `unknown embed ${JSON.stringify(name.slice(0, 40))}` }
  return EMBEDS[name].parse(params)
}

type Found = { source: string | null; nested: boolean }

// An embed fence opened after quote or list markers, or indented 4+ spaces or by a tab: remark renders it as an embed
// `code` node when it is a list item's nested content (`1. item` then an indented fence), but not at the top level.
// Alternatives start differently and each quantifier is followed by a different character, so matching stays linear.
const INDENTED_OPEN = /^(?: {4,}| {0,3}\t[ \t]*)(?:`{3,}|~{3,})[ \t]*embed(?:\s|$)/
const NESTED_OPEN = /^[ \t]*(?:(?:>|[-*+][ \t]|\d+[.)][ \t])[ \t]*)+(?:`{3,}|~{3,})[ \t]*embed(?:\s|$)/

/** Every ```embed block; `nested` when it starts after a quote or list marker, or is indented (only column 0 is surely top level). */
function scanEmbeds(body: string): Found[] {
  const out: Found[] = []
  let open: { ch: string; len: number; embed: boolean; nested: boolean; lines: string[] } | null = null
  for (const line of body.split('\n')) {
    if (open) {
      const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line)?.[1]
      if (close && close[0] === open.ch && close.length >= open.len) {
        if (open.embed) out.push({ source: open.lines.join('\n'), nested: open.nested })
        open = null
      } else open.lines.push(line)
      continue
    }
    const m = /^( {0,3})(`{3,}|~{3,})[ \t]*([^\s`]*)/.exec(line)
    if (m?.[2]) open = { ch: m[2][0] ?? '', len: m[2].length, embed: m[3] === 'embed', nested: m[1] !== '', lines: [] }
    else if (NESTED_OPEN.test(line) || INDENTED_OPEN.test(line)) out.push({ source: null, nested: true })
  }
  // An unclosed fence runs to the end of the body, as in Markdown.
  if (open?.embed) out.push({ source: open.lines.join('\n'), nested: open.nested })
  return out
}

/** Sources of the ```embed blocks in a Markdown body; blocks of other languages, and anything inside them, are skipped. Embeds after a quote or list marker are not listed (see `lessonEmbedProblems`). */
export function embedSources(body: string): string[] {
  return scanEmbeds(body).flatMap((e) => (e.source === null ? [] : [e.source]))
}

/** Problems with the embeds in one lesson body; each names the file. A composition-grid image must be one of the lesson's `figures`, with alt text. */
export function lessonEmbedProblems(lesson: { file: string; body: string; figures?: Figure[] }): string[] {
  return scanEmbeds(lesson.body).flatMap((e) => {
    if (e.nested) return [`${lesson.file}: embeds must sit at the top level, not inside a quote or list`]
    const r = parseEmbed(e.source ?? '')
    if (!r.ok) return [`${lesson.file}: invalid embed: ${r.error}`]
    if (r.name !== 'composition-grid') return []
    const figure = lesson.figures?.find((f) => f.src === r.params.image)
    if (!figure) return [`${lesson.file}: composition-grid image "${r.params.image}" is not one of this lesson's figures`]
    return figure.alt?.trim() ? [] : [`${lesson.file}: figure "${figure.src}" is used by composition-grid and needs alt`]
  })
}

/** Images that composition-grid embeds in a lesson body show; they count as those figures' use in the body. */
export function embedImages(body: string): string[] {
  return embedSources(body).flatMap((s) => {
    const r = parseEmbed(s)
    return r.ok && r.name === 'composition-grid' ? [r.params.image] : []
  })
}

/** Assignments and gear tips take no embeds (lessons only); one problem per embed block found. */
export function bodyEmbedProblems(file: string, body = ''): string[] {
  return scanEmbeds(body).map(() => `${file}: embeds are only allowed in lessons`)
}
