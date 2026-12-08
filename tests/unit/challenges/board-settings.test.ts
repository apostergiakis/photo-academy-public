import { describe, expect, it } from 'vitest'
import { BOARD_TEMPLATES, templateDefaults, validateBoardSettings } from '@/domains/challenges/domain/boards'
import * as limits from '@/domains/challenges/domain/limits'
import {
  boardSettingsFixtures, FIXTURE_NOW, INVALID_BOARD_INPUT, INVALID_BOARD_SETTINGS, VALID_BOARD_SETTINGS,
} from '../../fixtures/board-settings'

// Red first: challenges/domain/boards.ts does not exist yet.
const fixture = (label: string) => {
  const found = VALID_BOARD_SETTINGS.find((v) => v.label === label)
  if (!found) throw new Error(`missing fixture: ${label}`)
  return found.settings
}
const plain = fixture('plain, same target')

describe('validateBoardSettings: valid Board settings', () => {
  it.each(VALID_BOARD_SETTINGS)('accepts $label and echoes the settings', ({ settings }) => {
    expect(validateBoardSettings(settings, FIXTURE_NOW)).toEqual({ ok: true, settings })
  })

  it('trims the Board name', () => {
    const settings = plain
    const result = validateBoardSettings({ ...settings, name: '  Sunday walk \n' }, FIXTURE_NOW)
    expect(result).toEqual({ ok: true, settings: { ...settings, name: 'Sunday walk' } })
  })

  it('accepts an ISO string endsAt and returns it as a Date', () => {
    const settings = fixture('weekly with extra credit')
    const result = validateBoardSettings({ ...settings, endsAt: settings.endsAt!.toISOString() }, FIXTURE_NOW)
    expect(result).toEqual({ ok: true, settings })
    expect(result.ok && result.settings.endsAt).toBeInstanceOf(Date)
  })
})

describe('validateBoardSettings: rejected Board settings', () => {
  it.each(INVALID_BOARD_SETTINGS)('rejects $label with exactly the $rule rule', ({ settings, rule }) => {
    expect(validateBoardSettings(settings, FIXTURE_NOW)).toEqual({ ok: false, rules: [rule] })
  })

  it.each(INVALID_BOARD_INPUT)('rejects parse-only input $label with exactly the $rule rule', ({ settings, rule }) => {
    expect(validateBoardSettings(settings, FIXTURE_NOW)).toEqual({ ok: false, rules: [rule] })
  })

  it('reports every broken rule once, in declaration order', () => {
    const settings = plain
    const result = validateBoardSettings({ ...settings, name: '', timerMinutes: 0, shotsRequired: 0, deckRefs: [] }, FIXTURE_NOW)
    expect(result).toEqual({ ok: false, rules: ['name', 'decks', 'shots_required', 'timer'] })
  })

  it.each([null, undefined, {}, 'board', 42, [], { name: 'x' }])('never throws on %j and returns ok:false', (garbage) => {
    const result = validateBoardSettings(garbage, FIXTURE_NOW)
    expect(result.ok).toBe(false)
    expect(!result.ok && result.rules.length).toBeGreaterThan(0)
  })

  it('does not accept unknown extra fields as settings', () => {
    const settings = plain
    const result = validateBoardSettings({ ...settings, isAdmin: true }, FIXTURE_NOW)
    expect(result.ok && 'isAdmin' in result.settings).toBe(false)
  })
})

describe('boardSettingsFixtures: relative to any now', () => {
  const otherNow = new Date('2031-02-28T23:59:59.500Z')
  const { valid, invalid, invalidInput } = boardSettingsFixtures(otherNow)

  it('has the same entries as the constant lists', () => {
    expect(valid.map((v) => v.label)).toEqual(VALID_BOARD_SETTINGS.map((v) => v.label))
    expect(invalid.map((v) => v.label)).toEqual(INVALID_BOARD_SETTINGS.map((v) => v.label))
    expect(invalidInput.map((v) => v.label)).toEqual(INVALID_BOARD_INPUT.map((v) => v.label))
  })

  it.each(valid)('accepts $label against another now', ({ settings }) => {
    expect(validateBoardSettings(settings, otherNow)).toEqual({ ok: true, settings })
  })

  it.each([...invalid, ...invalidInput])('rejects $label against another now with exactly the $rule rule', ({ settings, rule }) => {
    expect(validateBoardSettings(settings, otherNow)).toEqual({ ok: false, rules: [rule] })
  })
})

describe('deck ref length', () => {
  it('MAX_DECK_REF_LENGTH is 100, the boards.deck_refs CHECK bound', () => {
    // Read through the namespace so the file typechecks before the constant exists (red-first); it is a plain import after.
    expect((limits as Record<string, unknown>).MAX_DECK_REF_LENGTH).toBe(100)
  })

  it('accepts a deck ref of exactly MAX_DECK_REF_LENGTH and rejects one character more, as the decks rule', () => {
    const at = { ...plain, deckRefs: ['d'.repeat(100)] }
    expect(validateBoardSettings(at, FIXTURE_NOW)).toEqual({ ok: true, settings: at })
    expect(validateBoardSettings({ ...plain, deckRefs: ['d'.repeat(101)] }, FIXTURE_NOW)).toEqual({ ok: false, rules: ['decks'] })
  })

  it('rejects an overlong deck ref even when it is not the first of several decks', () => {
    expect(validateBoardSettings({ ...plain, deckRefs: ['colours', 'd'.repeat(101)] }, FIXTURE_NOW)).toEqual({ ok: false, rules: ['decks'] })
  })
})

describe('templateDefaults', () => {
  const day = 86_400_000

  it('plain is same target, no assign mode, no grid, no end', () => {
    expect(templateDefaults('plain', FIXTURE_NOW)).toEqual({
      template: 'plain', targetMode: 'same', assignMode: null, gridSize: null, endsAt: null,
      shotsRequired: 3, timerMinutes: null, extraCredit: null,
    })
  })

  it('weekly ends exactly now + 7 days', () => {
    const d = templateDefaults('weekly', FIXTURE_NOW)
    expect(d).toMatchObject({ template: 'weekly', targetMode: 'same', assignMode: null, gridSize: null })
    expect(d.endsAt?.getTime()).toBe(FIXTURE_NOW.getTime() + 7 * day)
  })

  it('bingo is a 3x3 grid with no end', () => {
    expect(templateDefaults('bingo', FIXTURE_NOW)).toMatchObject({
      template: 'bingo', targetMode: 'grid', assignMode: null, gridSize: 3, endsAt: null,
    })
  })

  it('blind swap is separate with the swap assign mode', () => {
    expect(templateDefaults('blind_swap', FIXTURE_NOW)).toMatchObject({
      template: 'blind_swap', targetMode: 'separate', assignMode: 'swap', gridSize: null, endsAt: null,
    })
  })

  it.each(BOARD_TEMPLATES)('%s defaults: 3 Shots, no timer, no extra credit', (template) => {
    expect(templateDefaults(template, FIXTURE_NOW)).toMatchObject({ shotsRequired: 3, timerMinutes: null, extraCredit: null })
  })

  it.each(BOARD_TEMPLATES)('%s defaults plus name, decks and pool validate ok', (template) => {
    const d = templateDefaults(template, FIXTURE_NOW)
    const settings = {
      ...d,
      name: 'Defaults board',
      deckRefs: ['colours'],
      poolSize: 25,
      sharedTarget: d.targetMode === 'same' ? { ref: 'colours/red', text: 'Something red' } : null,
    }
    expect(validateBoardSettings(settings, FIXTURE_NOW)).toEqual({ ok: true, settings })
  })
})
