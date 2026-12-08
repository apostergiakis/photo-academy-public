import { describe, expect, it } from 'vitest'
import { spinBodySchema, toSpinRow } from '@/domains/challenges/domain/spin-body'

// Red first: challenges/domain/spin-body.ts does not exist yet. Limits mirror the spins CHECKs (S3 migration).
const OWNER = '00000000-0000-4000-8000-000000000001'
const SPIN_ID = '33333333-3333-4333-8333-333333333333'
const validBody = {
  id: SPIN_ID,
  owner: OWNER,
  promptRef: 'subjects/red',
  promptText: 'Something red',
  spunAt: '2026-10-17T10:00:00Z',
}
const parse = (over: Record<string, unknown>) => spinBodySchema.safeParse({ ...validBody, ...over })
const withModifier = { modifierRef: 'modifiers/from-low', modifierText: 'From a low angle' }
const MINUTE = 60_000

describe('spinBodySchema: accepts', () => {
  it('a minimal valid body', () => expect(parse({}).success).toBe(true))

  it('a body with a twist and a timer', () => {
    expect(parse({ ...withModifier, timerEndsAt: '2026-10-17T10:15:00Z' }).success).toBe(true)
  })

  it('a user Prompt uuid ref (no catalog shape)', () => {
    expect(parse({ promptRef: '44444444-4444-4444-8444-444444444444' }).success).toBe(true)
  })

  it('a lesson Prompt ref with a generated key', () => {
    expect(parse({ promptRef: 'find-it/alpha--first' }).success).toBe(true)
  })

  it('a spunAt with a UTC offset', () => expect(parse({ spunAt: '2026-10-17T13:00:00+03:00' }).success).toBe(true))

  it('a ref of exactly 200 characters and a text of exactly 120', () => {
    expect(parse({ promptRef: `subjects/${'a'.repeat(191)}`, promptText: 'x'.repeat(120) }).success).toBe(true)
  })

  it('a timer of exactly 24 h and of 1 s after the spin', () => {
    expect(parse({ timerEndsAt: '2026-10-18T10:00:00Z' }).success).toBe(true)
    expect(parse({ timerEndsAt: '2026-10-17T10:00:01Z' }).success).toBe(true)
  })

  it('trims the texts', () => {
    const r = parse({ promptText: '  Something red  ', ...withModifier, modifierText: ' From a low angle ' })
    expect(r.success && r.data.promptText).toBe('Something red')
    expect(r.success && r.data.modifierText).toBe('From a low angle')
  })
})

describe('spinBodySchema: rejects what the spins table would reject, and more', () => {
  it.each([
    ['id not a uuid', { id: 'not-a-uuid' }],
    ['id missing', { id: undefined }],
    ['owner not a uuid', { owner: 'me' }],
    ['owner missing', { owner: undefined }],
    ['promptRef missing', { promptRef: undefined }],
    ['promptRef over 200 characters (the DB CHECK rejects it, parsePromptRef would not)', { promptRef: `subjects/${'a'.repeat(192)}` }],
    ['promptRef with no deck', { promptRef: 'red' }],
    ['promptRef with three parts', { promptRef: 'a/b/c' }],
    ['promptRef in upper case', { promptRef: 'Subjects/Red' }],
    ['promptRef empty', { promptRef: '' }],
    ['promptRef with a trailing space', { promptRef: 'subjects/red ' }],
    ['promptRef a number', { promptRef: 7 }],
    ['promptText whitespace only', { promptText: '   ' }],
    ['promptText empty', { promptText: '' }],
    ['promptText of 121 characters', { promptText: 'x'.repeat(121) }],
    ['promptText a number', { promptText: 5 }],
    ['promptText missing', { promptText: undefined }],
    ['modifierRef without modifierText', { modifierRef: 'modifiers/from-low' }],
    ['modifierText without modifierRef', { modifierText: 'From a low angle' }],
    ['modifierRef malformed', { ...withModifier, modifierRef: 'from-low' }],
    ['modifierRef over 200 characters', { ...withModifier, modifierRef: `modifiers/${'a'.repeat(191)}` }],
    ['modifierText whitespace only', { ...withModifier, modifierText: '  ' }],
    ['modifierText of 121 characters', { ...withModifier, modifierText: 'x'.repeat(121) }],
    ['timerEndsAt equal to spunAt', { timerEndsAt: '2026-10-17T10:00:00Z' }],
    ['timerEndsAt before spunAt', { timerEndsAt: '2026-10-17T09:59:59Z' }],
    ['timerEndsAt 24 h and 1 s after spunAt', { timerEndsAt: '2026-10-18T10:00:01Z' }],
    ['timerEndsAt not a date', { timerEndsAt: 'tomorrow' }],
    ['spunAt not ISO (words)', { spunAt: '17 Oct 2026 10:00' }],
    ['spunAt a date only', { spunAt: '2026-10-17' }],
    ['spunAt without an offset', { spunAt: '2026-10-17T10:00:00' }],
    ['spunAt an epoch number', { spunAt: 1_792_000_000_000 }],
    ['spunAt missing', { spunAt: undefined }],
    ['an extra key', { extra: 'x' }],
    ['an owner_id snake_case key smuggled in', { owner_id: OWNER }],
    ['a created_at key (a protected column)', { createdAt: '2020-01-01T00:00:00Z' }],
  ])('%s', (_name, over) => {
    expect(parse(over).success).toBe(false)
  })

  it.each([null, undefined, 'x', 7, []])('a non-object body %j', (input) => {
    expect(spinBodySchema.safeParse(input).success).toBe(false)
  })

  it('a timer relative to an offset spunAt (not to UTC wall time)', () => {
    // 13:00+03:00 is 10:00Z: 10:15Z is 15 minutes after it, 09:00Z is before it.
    expect(parse({ spunAt: '2026-10-17T13:00:00+03:00', timerEndsAt: '2026-10-17T10:15:00Z' }).success).toBe(true)
    expect(parse({ spunAt: '2026-10-17T13:00:00+03:00', timerEndsAt: '2026-10-17T09:00:00Z' }).success).toBe(false)
  })
})

describe('toSpinRow: the spins insert row', () => {
  const parsed = (over: Record<string, unknown> = {}) => {
    const r = spinBodySchema.parse({ ...validBody, ...over })
    return toSpinRow(r)
  }
  const ms = (s: unknown) => new Date(s as string).getTime()

  it('maps a minimal body to snake_case columns, with no modifier and no timer', () => {
    const row = parsed()
    expect(row).toMatchObject({ id: SPIN_ID, owner_id: OWNER, prompt_ref: 'subjects/red', prompt_text: 'Something red' })
    expect(ms(row.spun_at)).toBe(Date.UTC(2026, 9, 17, 10))
    expect(row.modifier_ref ?? null).toBeNull()
    expect(row.modifier_text ?? null).toBeNull()
    expect(row.timer_ends_at ?? null).toBeNull()
  })

  it('maps the twist and the timer', () => {
    const row = parsed({ ...withModifier, timerEndsAt: '2026-10-17T10:15:00Z' })
    expect(row).toMatchObject({ modifier_ref: 'modifiers/from-low', modifier_text: 'From a low angle' })
    expect(ms(row.timer_ends_at)).toBe(Date.UTC(2026, 9, 17, 10, 15))
    expect(ms(row.timer_ends_at) - ms(row.spun_at)).toBe(15 * MINUTE)
  })

  it('keeps the instant of an offset spunAt', () => {
    expect(ms(parsed({ spunAt: '2026-10-17T13:00:00+03:00' }).spun_at)).toBe(Date.UTC(2026, 9, 17, 10))
  })

  it('produces only columns the owner may insert (no created_at, no camelCase keys)', () => {
    const allowed = ['id', 'owner_id', 'prompt_ref', 'prompt_text', 'modifier_ref', 'modifier_text', 'spun_at', 'timer_ends_at']
    expect(Object.keys(parsed({ ...withModifier, timerEndsAt: '2026-10-17T10:15:00Z' })).sort()).toEqual([...allowed].sort())
  })
})
