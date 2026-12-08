import { z } from 'zod'

/** The "Name on boards" limit; mirrored by the profiles.display_name CHECK. */
export const DISPLAY_NAME_MAX = 30

export type DisplayNameState =
  | { status: 'idle' }
  | { status: 'saved'; cleared: boolean }
  | { status: 'invalid' }
  | { status: 'error' }
  | { status: 'offline' } // client-only

// The labels the Board page shows for people ("You", "Member 2") are not names; Cc and Cf cover control, bidi and zero-width characters.
const displayName = z
  .string()
  .trim()
  .refine((v) => [...v].length <= DISPLAY_NAME_MAX && !/[\p{Cc}\p{Cf}]/u.test(v) && !/^(you|member( \d+)?)$/i.test(v))
  .transform((v) => (v === '' ? null : v))

/** Trims; 1-30 characters, no control or format characters, not "You" or "Member N"; empty clears to null; a non-string is not ok. */
export function parseDisplayName(input: unknown): { ok: true; value: string | null } | { ok: false } {
  const r = displayName.safeParse(input)
  return r.success ? { ok: true, value: r.data } : { ok: false }
}

/** Spec B5 §5 "Me": every string of the Name on boards section. */
export const DISPLAY_NAME_COPY = {
  heading: 'Name on boards',
  hint: 'Members of your boards see this name. Leave it empty to show your username.',
  save: 'Save',
  saving: 'Saving…',
  saved: 'Name saved.',
  cleared: 'Name cleared. Members see your username.',
  invalid: 'Use up to 30 characters, without line breaks.',
  saveError: "Couldn't save your name. Try again in a moment.",
  offline: "You're offline, so your name wasn't saved.",
  loadError: "Couldn't load your name. Reload the page.",
} as const
