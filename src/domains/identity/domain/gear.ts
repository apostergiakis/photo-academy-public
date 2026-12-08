import { z } from 'zod'

const gearProfileSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  device: z.enum(['camera', 'phone']),
})

export type GearProfile = z.infer<typeof gearProfileSchema>

/** Validates a Gear profile's frontmatter; throws a ZodError when invalid. */
export function parseGearProfile(input: unknown): GearProfile {
  return gearProfileSchema.parse(input)
}

// Same shape as the profiles.gear_profile CHECK; the length cap rejects oversized input before the regex runs.
const gearChoiceSchema = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)

/** The form value for "Show all lessons"; it clears the Gear profile and is never a content slug. */
const SHOW_ALL = 'none'

/** Parses the picked value: `none` clears (slug null), a well-formed slug in `allowed` is kept, anything else is not ok. */
export function parseGearChoice(
  input: unknown,
  allowed: readonly string[],
): { ok: true; slug: string | null } | { ok: false } {
  if (input === SHOW_ALL) return { ok: true, slug: null }
  const parsed = gearChoiceSchema.safeParse(input)
  return parsed.success && allowed.includes(parsed.data) ? { ok: true, slug: parsed.data } : { ok: false }
}

/** What the gear picker's server action returns; `idle` is the initial state before any submit. */
export type GearPickerState = { status: 'idle' } | { status: 'saved'; slug: string | null } | { status: 'error' }
