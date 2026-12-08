import { describe, expect, it } from 'vitest'
import { ACCENTS, parseThemeChoice, SCHEMES, themeAttributes } from '@/domains/identity'

// Contract (src/domains/identity/domain/theme.ts, exported from the identity index):
//   ACCENTS = ['ink', 'vermilion', 'cobalt'] as const; type Accent
//   SCHEMES = ['system', 'light', 'dark'] as const;   type Scheme
//   themeAttributes(profile: { theme_accent?: unknown; theme_scheme?: unknown } | null | undefined)
//     : { 'data-accent': Accent; 'data-scheme': Scheme }
//   parseThemeChoice(input: { theme_accent?: unknown; theme_scheme?: unknown })
//     : { field: 'accent'; value: Accent } | { field: 'scheme'; value: Scheme } | null
// Values reach <html> only through these allowlists (secure-coding X1, principle 2); never a raw string.
// Red first: the module does not exist, so the import fails.

describe('ACCENTS and SCHEMES', () => {
  it('list the allowlisted values in display order, matching the profiles CHECK', () => {
    expect(ACCENTS).toEqual(['ink', 'vermilion', 'cobalt'])
    expect(SCHEMES).toEqual(['system', 'light', 'dark'])
  })
})

describe('themeAttributes', () => {
  it.each([null, undefined])('a logged-out visitor (%j) gets Ink and System', (profile) => {
    expect(themeAttributes(profile)).toEqual({ 'data-accent': 'ink', 'data-scheme': 'system' })
  })

  it('a profile without theme columns gets Ink and System', () => {
    expect(themeAttributes({})).toEqual({ 'data-accent': 'ink', 'data-scheme': 'system' })
  })

  for (const accent of ['ink', 'vermilion', 'cobalt'] as const) {
    for (const scheme of ['system', 'light', 'dark'] as const) {
      it(`maps the stored ${accent} accent and ${scheme} scheme to the same attributes`, () => {
        expect(themeAttributes({ theme_accent: accent, theme_scheme: scheme })).toEqual({
          'data-accent': accent,
          'data-scheme': scheme,
        })
      })
    }
  }

  it.each([
    'red',
    'Ink',
    'COBALT',
    ' cobalt',
    'cobalt ',
    '',
    'dark',
    '"><script>alert(1)</script>',
    'constructor',
    '__proto__',
    'toString',
    42,
    true,
    {},
    ['cobalt'],
    null,
  ])('falls back to Ink for the unknown accent %j and keeps a valid scheme', (theme_accent) => {
    expect(themeAttributes({ theme_accent, theme_scheme: 'dark' })).toEqual({ 'data-accent': 'ink', 'data-scheme': 'dark' })
  })

  it.each(['auto', 'Dark', 'DARK', ' dark', '', 'ink', '" onload="x', 'hasOwnProperty', 0, false, {}, ['dark'], null])(
    'falls back to System for the unknown scheme %j and keeps a valid accent',
    (theme_scheme) => {
      expect(themeAttributes({ theme_accent: 'cobalt', theme_scheme })).toEqual({
        'data-accent': 'cobalt',
        'data-scheme': 'system',
      })
    },
  )

  it('falls back to Ink and System for oversized strings', () => {
    expect(themeAttributes({ theme_accent: 'x'.repeat(10_000), theme_scheme: 'y'.repeat(10_000) })).toEqual({
      'data-accent': 'ink',
      'data-scheme': 'system',
    })
  })

  it('returns exactly the two data attributes, ignoring any other profile field', () => {
    const attrs = themeAttributes({ theme_accent: 'vermilion', theme_scheme: 'light', ...{ is_admin: true, style: 'x' } })
    expect(Object.keys(attrs).sort()).toEqual(['data-accent', 'data-scheme'])
  })
})

describe('parseThemeChoice', () => {
  it.each(['ink', 'vermilion', 'cobalt'] as const)('accepts the accent %j alone', (value) => {
    expect(parseThemeChoice({ theme_accent: value })).toEqual({ field: 'accent', value })
  })

  it.each(['system', 'light', 'dark'] as const)('accepts the scheme %j alone', (value) => {
    expect(parseThemeChoice({ theme_scheme: value })).toEqual({ field: 'scheme', value })
  })

  it('treats a null field (FormData.get of a missing name) as absent', () => {
    expect(parseThemeChoice({ theme_accent: 'cobalt', theme_scheme: null })).toEqual({ field: 'accent', value: 'cobalt' })
    expect(parseThemeChoice({ theme_accent: null, theme_scheme: 'dark' })).toEqual({ field: 'scheme', value: 'dark' })
  })

  it('rejects a submit with neither field', () => {
    expect(parseThemeChoice({})).toBeNull()
    expect(parseThemeChoice({ theme_accent: null, theme_scheme: null })).toBeNull()
  })

  it('rejects a submit with both fields: one field per submit', () => {
    expect(parseThemeChoice({ theme_accent: 'cobalt', theme_scheme: 'dark' })).toBeNull()
  })

  it.each(['red', 'Ink', 'COBALT', ' ink', '', 'dark', 'constructor', '__proto__', 1, {}, ['ink']])(
    'rejects the accent %j',
    (theme_accent) => {
      expect(parseThemeChoice({ theme_accent })).toBeNull()
    },
  )

  it.each(['auto', 'Dark', 'LIGHT', ' light', '', 'ink', 'toString', 0, {}, ['dark']])(
    'rejects the scheme %j',
    (theme_scheme) => {
      expect(parseThemeChoice({ theme_scheme })).toBeNull()
    },
  )

  it('rejects oversized strings', () => {
    expect(parseThemeChoice({ theme_accent: 'x'.repeat(10_000) })).toBeNull()
    expect(parseThemeChoice({ theme_scheme: 'y'.repeat(10_000) })).toBeNull()
  })

  it('rejects a File in place of a value', () => {
    expect(parseThemeChoice({ theme_scheme: new File(['dark'], 'dark') })).toBeNull()
  })
})
