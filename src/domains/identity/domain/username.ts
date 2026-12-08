import { z } from 'zod'

// The whitelist runs before lower-casing: toLowerCase maps U+212A KELVIN SIGN to "k" (and U+0130 to "i" plus a
// combining dot), so checking afterwards would let a lookalike squat on an ASCII username.
const usernameSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_]{3,20}$/)
  .transform((value) => value.toLowerCase())

/** Trims and lower-cases a username; returns null unless it is 3-20 chars of `a-z 0-9 _`. */
export function parseUsername(value: unknown): string | null {
  const result = usernameSchema.safeParse(value)
  return result.success ? result.data : null
}

/** The Supabase Auth address derived from a parsed username: `<username>@users.invalid`. */
export function toAuthEmail(username: string): string {
  return `${username}@users.invalid` // RFC 2606 reserved TLD: can never receive mail (ADR 0018)
}

/** The username in a `<username>@users.invalid` auth address; null for any other address. */
export function usernameFromAuthEmail(email: string | null | undefined): string | null {
  const suffix = '@users.invalid'
  if (!email?.endsWith(suffix)) return null
  return parseUsername(email.slice(0, -suffix.length))
}
