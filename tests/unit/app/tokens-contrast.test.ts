import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Spec 4.5 §6 (Token values, Contrast) and §7 (Token file). Reads src/app/tokens.css and checks every text pair
// at WCAG 2.x AA for normal text (4.5:1) in all six accent x scheme combinations.
//
// Structure the token file must follow (the parser below relies on it):
//   - Light values: one `:root { ... }` rule (no attribute in the selector).
//   - Dark values: a `:root[data-scheme='dark'] { ... }` rule, AND inside `@media (prefers-color-scheme: dark)` a
//     `:root:not([data-scheme='light'], [data-scheme='dark']) { ... }` rule with the same values (system follows OS).
//   - Accent primitives `--accent-ink`, `--accent-vermilion`, `--accent-cobalt` as literal hex colours in both.
//   - For each accent a rule whose selector contains `[data-accent='<name>']` sets `--accent: var(--accent-<name>)`.
//   - `--bg`, `--fg`, `--muted` are literal hex colours (#rgb or #rrggbb). Quotes in selectors may be ' or ".
// Red first: tokens.css has light Ink only, so the dark block, the accent primitives and the mappings are missing.

const css = readFileSync(fileURLToPath(new URL('../../../src/app/tokens.css', import.meta.url)), 'utf8')

type Rule = { media: string | null; selector: string; decls: Record<string, string> }

/** Flat rules from a CSS file with at most one level of @media nesting; selectors normalised (no quotes or spaces). */
function parseRules(source: string): Rule[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: Rule[] = []
  const walk = (body: string, media: string | null) => {
    let i = 0
    while (i < body.length) {
      const open = body.indexOf('{', i)
      if (open < 0) break
      const head = body.slice(i, open).trim()
      let depth = 1
      let j = open + 1
      for (; j < body.length && depth > 0; j++) {
        if (body[j] === '{') depth++
        else if (body[j] === '}') depth--
      }
      const inner = body.slice(open + 1, j - 1) // j is one past the matching '}'
      if (head.startsWith('@media')) walk(inner, head.replace(/\s+/g, ' '))
      else {
        const decls: Record<string, string> = {}
        for (const d of inner.split(';')) {
          const k = d.indexOf(':')
          if (k > 0) decls[d.slice(0, k).trim()] = d.slice(k + 1).trim()
        }
        rules.push({ media, selector: head.replace(/['"\s]/g, ''), decls })
      }
      i = j
    }
  }
  walk(text, null)
  return rules
}

const rules = parseRules(css)
const declsOf = (match: (r: Rule) => boolean) =>
  Object.assign({}, ...rules.filter(match).map((r) => r.decls)) as Record<string, string>

const light = declsOf((r) => r.media === null && r.selector === ':root')
const darkExplicit = declsOf((r) => r.media === null && r.selector === ':root[data-scheme=dark]')
const darkSystem = declsOf(
  (r) =>
    /prefers-color-scheme:\s*dark/.test(r.media ?? '') &&
    r.selector === ':root:not([data-scheme=light],[data-scheme=dark])',
)
const SCHEMES = { light, dark: { ...light, ...darkExplicit } } as const
const ACCENTS = ['ink', 'vermilion', 'cobalt'] as const

function luminance(hex: string): number {
  let h = hex.replace('#', '')
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  expect(h, `${hex} is a #rgb or #rrggbb colour`).toMatch(/^[0-9a-f]{6}$/i)
  const [r, g, b] = [0, 2, 4].map((n) => {
    const c = parseInt(h.slice(n, n + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** Resolves a token to a literal colour, following var(--x) inside the same scheme. */
function resolve(decls: Record<string, string>, name: string, seen = 0): string {
  const v = decls[name]
  expect(v, `${name} is defined`).toBeDefined()
  const ref = /^var\((--[a-z-]+)\)$/.exec(v ?? '')
  return ref && seen < 5 ? resolve(decls, ref[1] as string, seen + 1) : (v as string)
}

/** The --accent a page gets with data-accent=<accent> in <scheme>. */
function accentFor(scheme: keyof typeof SCHEMES, accent: (typeof ACCENTS)[number]): string {
  const mapping = declsOf((r) => r.media === null && r.selector.includes(`[data-accent=${accent}]`))
  expect(mapping['--accent'], `a [data-accent='${accent}'] rule sets --accent`).toBe(`var(--accent-${accent})`)
  return resolve(SCHEMES[scheme], `--accent-${accent}`)
}

describe('theme tokens: structure', () => {
  it('defines a dark block that changes --bg, --fg, --muted, --line and every accent primitive', () => {
    for (const t of ['--bg', '--fg', '--muted', '--line', '--accent-ink', '--accent-vermilion', '--accent-cobalt']) {
      expect(light[t], `light ${t}`).toBeDefined()
      expect(darkExplicit[t], `dark ${t}`).toBeDefined()
      expect(darkExplicit[t], `dark ${t} differs from light`).not.toBe(light[t])
    }
  })

  it('the System scheme under a dark OS uses exactly the explicit Dark values', () => {
    expect(Object.keys(darkExplicit).length).toBeGreaterThan(0)
    expect(darkSystem).toEqual(darkExplicit)
  })

  it('without a data-accent attribute --accent resolves to Ink', () => {
    expect(resolve(light, '--accent')).toBe(resolve(light, '--accent-ink'))
  })
})

describe('theme tokens: spec values', () => {
  it.each([
    ['light', { '--bg': '#fff', '--fg': '#111', '--muted': '#6b6b6b', '--line': '#e3e3e3' }],
    ['dark', { '--bg': '#111', '--fg': '#fff', '--muted': '#9a9a9a', '--line': '#2e2e2e' }],
  ] as const)('%s scheme base tokens', (scheme, expected) => {
    for (const [k, v] of Object.entries(expected)) expect(resolve(SCHEMES[scheme], k).toLowerCase(), k).toBe(v)
  })

  it.each([
    ['light', { ink: '#111', vermilion: '#c93a19', cobalt: '#2448d6' }],
    ['dark', { ink: '#fff', vermilion: '#ff6a45', cobalt: '#7d95ff' }],
  ] as const)('%s scheme accent primitives', (scheme, expected) => {
    for (const [accent, v] of Object.entries(expected)) {
      expect(resolve(SCHEMES[scheme], `--accent-${accent}`).toLowerCase(), accent).toBe(v)
    }
  })
})

describe('theme tokens: WCAG AA contrast for normal text (4.5:1)', () => {
  for (const scheme of ['light', 'dark'] as const) {
    it(`${scheme}: --fg on --bg`, () => {
      const s = SCHEMES[scheme]
      expect(contrast(resolve(s, '--fg'), resolve(s, '--bg'))).toBeGreaterThanOrEqual(4.5)
    })

    it(`${scheme}: --muted on --bg`, () => {
      const s = SCHEMES[scheme]
      expect(contrast(resolve(s, '--muted'), resolve(s, '--bg'))).toBeGreaterThanOrEqual(4.5)
    })

    it(`${scheme}: --fg on --line (mode hover fill)`, () => {
      const s = SCHEMES[scheme]
      expect(contrast(resolve(s, '--fg'), resolve(s, '--line'))).toBeGreaterThanOrEqual(4.5)
    })

    for (const accent of ACCENTS) {
      it(`${scheme} + ${accent}: --accent on --bg, and --bg text on an --accent fill`, () => {
        const bg = resolve(SCHEMES[scheme], '--bg')
        // contrast is symmetric; both directions are named because the spec lists both uses.
        expect(contrast(accentFor(scheme, accent), bg)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(bg, accentFor(scheme, accent))).toBeGreaterThanOrEqual(4.5)
      })
    }
  }

  it('matches the ratios the spec records (two decimals)', () => {
    const r = (scheme: keyof typeof SCHEMES, a: string, b = '--bg') =>
      contrast(resolve(SCHEMES[scheme], a), resolve(SCHEMES[scheme], b))
    expect(r('light', '--fg')).toBeCloseTo(18.88, 2)
    expect(r('light', '--muted')).toBeCloseTo(5.33, 2)
    expect(r('dark', '--muted')).toBeCloseTo(6.71, 2)
    expect(r('light', '--accent-vermilion')).toBeCloseTo(5.12, 2)
    expect(r('dark', '--accent-vermilion')).toBeCloseTo(6.65, 2)
    expect(r('light', '--accent-cobalt')).toBeCloseTo(7.06, 2)
    expect(r('dark', '--accent-cobalt')).toBeCloseTo(6.85, 2)
  })
})
