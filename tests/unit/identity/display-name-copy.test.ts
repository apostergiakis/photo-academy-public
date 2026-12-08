import { describe, expect, it } from 'vitest'
import { DISPLAY_NAME_COPY } from '@/domains/identity/domain/display-name'

// Red first (B5): DISPLAY_NAME_COPY does not exist yet. Strings are design spec B5 §5 "Me"; key names are the implementer's
// call, so the copy is checked by value. parseDisplayName itself is covered by display-name.test.ts.
const SPEC_STRINGS = [
  'Name on boards',
  'Members of your boards see this name. Leave it empty to show your username.',
  'Save', 'Saving…',
  'Name saved.', 'Name cleared. Members see your username.',
  'Use up to 30 characters, without line breaks.',
  "Couldn't save your name. Try again in a moment.", "You're offline, so your name wasn't saved.", "Couldn't load your name. Reload the page.",
]

function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v]
  if (Array.isArray(v)) return v.flatMap(strings)
  if (typeof v === 'object' && v !== null) return Object.values(v).flatMap(strings)
  return []
}

describe('DISPLAY_NAME_COPY', () => {
  it('holds every static string of the spec, spelled exactly', () => {
    const have = new Set(strings(DISPLAY_NAME_COPY))
    expect(SPEC_STRINGS.filter((s) => !have.has(s))).toEqual([])
  })

  it('shows no error code and no emoji', () => {
    expect(strings(DISPLAY_NAME_COPY).length).toBeGreaterThan(0)
    for (const s of strings(DISPLAY_NAME_COPY)) {
      expect(s).not.toMatch(/\p{Extended_Pictographic}/u)
      expect(s).not.toMatch(/42501|23514|P0001/)
    }
  })
})
