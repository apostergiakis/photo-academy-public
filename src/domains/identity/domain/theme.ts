import { z } from 'zod'

// Display order; same values as the profiles.theme_accent / theme_scheme CHECKs.
export const ACCENTS = ['ink', 'vermilion', 'cobalt'] as const
export const SCHEMES = ['system', 'light', 'dark'] as const

export type Accent = (typeof ACCENTS)[number]
export type Scheme = (typeof SCHEMES)[number]

const accentSchema = z.enum(ACCENTS)
const schemeSchema = z.enum(SCHEMES)

/** The `data-accent` / `data-scheme` attributes for `<html>`; each unknown or missing value falls back on its own. */
export function themeAttributes(
  profile: { theme_accent?: unknown; theme_scheme?: unknown } | null | undefined,
): { 'data-accent': Accent; 'data-scheme': Scheme } {
  return {
    'data-accent': accentSchema.catch('ink').parse(profile?.theme_accent),
    'data-scheme': schemeSchema.catch('system').parse(profile?.theme_scheme),
  }
}

export type ThemeChoice = { field: 'accent'; value: Accent } | { field: 'scheme'; value: Scheme }

/** Parses one Appearance submit: exactly one of the two fields (null counts as absent), allowlisted; otherwise null. */
export function parseThemeChoice(input: { theme_accent?: unknown; theme_scheme?: unknown }): ThemeChoice | null {
  const accent = input.theme_accent ?? undefined
  const scheme = input.theme_scheme ?? undefined
  if ((accent === undefined) === (scheme === undefined)) return null
  if (accent !== undefined) {
    const parsed = accentSchema.safeParse(accent)
    return parsed.success ? { field: 'accent', value: parsed.data } : null
  }
  const parsed = schemeSchema.safeParse(scheme)
  return parsed.success ? { field: 'scheme', value: parsed.data } : null
}

/** What the Appearance action returns; `idle` is the initial state before any submit. */
export type AppearanceState = { status: 'idle' } | ({ status: 'saved' } & ThemeChoice) | { status: 'error' }
