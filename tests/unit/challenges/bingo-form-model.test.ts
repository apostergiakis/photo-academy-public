import { describe, expect, it } from 'vitest'
import * as model from '@/domains/challenges/domain/board-form-model'
import { validateBoardSettings, type BoardSettings } from '@/domains/challenges/domain/boards'

// Red first (B7, design spec B7-bingo.md §3.1, §5.1, §7, §9): the Photo Bingo additions to the pure form model. The new API is
// reached through `model` and typed here (the B3 upload-sheet precedent), so this file typechecks before the implementer adds
// the types; the casts go away once they do. Pinned shapes:
//   BoardFormTemplate += 'bingo'; BoardFormState += gridSize: 3 | 5 (default 3, kept for every template)
//   BOARD_TEMPLATE_CHOICES = weekly, plain, blind_swap, bingo
//   setGridSize(state, 3 | 5): changes gridSize and nothing else
//   toSettings(bingo state): targetMode 'grid', assignMode null, sharedTarget null, extraCredit null, gridSize, shotsRequired the
//     default (3, whatever the hidden "Shots each" holds); every other template keeps gridSize null
//   validateBoardForm(state, now, tz, poolCount?): the 4th argument is the client's distinct-prompt count (poolSize of the chosen
//     decks); a Bingo form with a count below gridSize^2 fails on the new field `grid` (first in PAGE_ORDER after `name`)
//   fieldErrors: grid_size and pool_too_small map to field `grid` with the server wording (no count)
//   boardMeta(members, shotsRequired, 'bingo', gridSize): "<m> members · Photo Bingo · 3 × 3", no "shots each"
// Other cases and stale B5 assertions are in board-form-model.test.ts.
const NOW = new Date('2026-10-17T12:00:00.000Z')
const TZ = 'UTC'
const red = { ref: 'colours/red', text: 'Something red' }

type Size = 3 | 5
type FormState = model.BoardFormState & { gridSize: Size }
type FieldErrs = Record<string, string | undefined>
type FormResult = { ok: true; settings: BoardSettings } | { ok: false; fields: FieldErrs; alert: string | null; first: string }
const m = model as unknown as {
  initialBoardForm: (template: string, now: Date, tz: string) => FormState
  setTemplate: (s: FormState, template: string, now: Date, tz: string) => FormState
  setGridSize: (s: FormState, size: Size) => FormState
  toSettings: (s: FormState, tz: string) => BoardSettings
  validateBoardForm: (s: FormState, now: Date, tz: string, poolCount?: number) => FormResult
  fieldErrors: (rules: string[], now: Date, tz: string) => { fields: FieldErrs; alert: string | null }
  boardMeta: (members: number, shotsRequired: number, kind: string, gridSize?: number) => string
}

const bingo = (over: Partial<FormState> = {}): FormState => ({ ...m.initialBoardForm('bingo', NOW, TZ), name: 'Sunday walk', ...over })
const plain = (over: Partial<FormState> = {}): FormState => ({ ...m.initialBoardForm('plain', NOW, TZ), name: 'Sunday walk', ...over })
const weekly = (over: Partial<FormState> = {}): FormState => ({ ...m.initialBoardForm('weekly', NOW, TZ), name: 'Sunday walk', ...over })
const failure = (r: FormResult) => {
  if (r.ok) throw new Error('expected the form to fail')
  return r
}

describe('initialBoardForm and the template step', () => {
  it('a Bingo form is a Plain-like form: 3 x 3, no Ends, the usual defaults', () => {
    expect(m.initialBoardForm('bingo', NOW, TZ)).toEqual({ ...m.initialBoardForm('plain', NOW, TZ), template: 'bingo' })
    expect(m.initialBoardForm('bingo', NOW, TZ)).toMatchObject({ template: 'bingo', gridSize: 3, endsDate: '', shotsRequired: 3 })
  })
  it('every template starts at 3 x 3', () => {
    for (const t of ['weekly', 'plain', 'blind_swap']) expect(m.initialBoardForm(t, NOW, TZ).gridSize).toBe(3)
  })
  it('offers Photo Bingo fourth', () => {
    expect(model.BOARD_TEMPLATE_CHOICES).toHaveLength(4)
    expect(model.BOARD_TEMPLATE_CHOICES[3]).toBe('bingo')
  })
})

describe('setTemplate with Photo Bingo (the Plain Ends rule)', () => {
  it('Weekly to Bingo clears the Ends date', () => {
    expect(m.setTemplate(weekly(), 'bingo', NOW, TZ).endsDate).toBe('')
  })
  it('Plain to Bingo and Blind Swap to Bingo keep an Ends the creator typed', () => {
    expect(m.setTemplate(plain({ endsDate: '2026-10-30' }), 'bingo', NOW, TZ).endsDate).toBe('2026-10-30')
    expect(m.setTemplate(m.setTemplate(plain({ endsDate: '2026-10-30' }), 'blind_swap', NOW, TZ), 'bingo', NOW, TZ).endsDate).toBe('2026-10-30')
  })
  it('Bingo to Weekly fills an empty Ends with today + 7 days; Bingo to Plain leaves it empty', () => {
    expect(m.setTemplate(bingo(), 'weekly', NOW, TZ).endsDate).toBe('2026-10-24')
    expect(m.setTemplate(bingo(), 'plain', NOW, TZ).endsDate).toBe('')
  })
  it('entering and leaving Bingo changes only the template and the Ends: Challenge, assign, target, Shots each and the card size come back', () => {
    const filled = plain({ challenge: 'separate', assign: 'creator', target: red, shotsRequired: 5, timerMinutes: 180, chosen: ['colours'], gridSize: 5 })
    const there = m.setTemplate(filled, 'bingo', NOW, TZ)
    expect(there).toEqual({ ...filled, template: 'bingo' })
    expect(m.setTemplate(there, 'plain', NOW, TZ)).toEqual(filled)
  })
  it('choosing Bingo again changes nothing', () => {
    const s = bingo({ gridSize: 5 })
    expect(m.setTemplate(s, 'bingo', NOW, TZ)).toEqual(s)
  })
})

describe('setGridSize', () => {
  it('sets 5 and sets 3 back, and changes no other field', () => {
    const s = bingo({ chosen: ['colours'], target: red, shotsRequired: 7, timerMinutes: 60, endsDate: '2026-10-30' })
    expect(m.setGridSize(s, 5)).toEqual({ ...s, gridSize: 5 })
    expect(m.setGridSize(m.setGridSize(s, 5), 3)).toEqual(s)
  })
  it('does not mutate the state it is given', () => {
    const s = bingo()
    const before = structuredClone(s)
    m.setGridSize(s, 5)
    expect(s).toEqual(before)
  })
})

describe('toSettings for Photo Bingo', () => {
  it('is Bingo on a grid: no assign mode, no shared target, no extra credit, the chosen size', () => {
    expect(m.toSettings(bingo(), TZ)).toMatchObject({
      name: 'Sunday walk', template: 'bingo', targetMode: 'grid', assignMode: null, sharedTarget: null, extraCredit: null, gridSize: 3, endsAt: null,
    })
    expect(m.toSettings(bingo({ gridSize: 5 }), TZ).gridSize).toBe(5)
  })
  it('sends the default 3 shots each however the hidden field was left', () => {
    expect(m.toSettings(bingo({ shotsRequired: 9 }), TZ).shotsRequired).toBe(3)
  })
  it('ignores a landed target and the Separate choice kept in the form state', () => {
    const s = m.toSettings(bingo({ challenge: 'separate', assign: 'self', target: red }), TZ)
    expect([s.targetMode, s.assignMode, s.sharedTarget]).toEqual(['grid', null, null])
  })
  it('carries the decks in the order chosen, the timer, and an optional Ends date', () => {
    const s = m.toSettings(bingo({ chosen: ['textures', 'colours'], timerMinutes: 60, endsDate: '2026-10-24' }), TZ)
    expect([s.deckRefs, s.timerMinutes, s.endsAt?.toISOString()]).toEqual([['textures', 'colours'], 60, '2026-10-24T23:59:59.000Z'])
  })
  it('every other template keeps gridSize null, even when the form holds 5 x 5', () => {
    for (const s of [weekly({ gridSize: 5 }), plain({ gridSize: 5 }), m.setTemplate(plain({ gridSize: 5 }), 'blind_swap', NOW, TZ)]) {
      expect(m.toSettings(s, TZ).gridSize).toBeNull()
    }
  })
})

describe('validateBoardForm for Photo Bingo with the client pool count', () => {
  it('passes with exactly size x size distinct prompts, and the settings are valid for B1 at that pool size', () => {
    for (const [size, pool] of [[3, 9], [5, 25]] as const) {
      const r = m.validateBoardForm(bingo({ gridSize: size }), NOW, TZ, pool)
      expect(r.ok).toBe(true)
      if (r.ok) expect(validateBoardSettings({ ...r.settings, poolSize: pool }, NOW).ok).toBe(true)
    }
  })
  it('passes with more than enough, returning the grid settings (a rule with no field must not read as a pass)', () => {
    for (const [size, pool] of [[3, 40], [5, 200]] as const) {
      const r = m.validateBoardForm(bingo({ gridSize: size }), NOW, TZ, pool)
      expect(r.ok).toBe(true)
      if (r.ok) expect(r.settings).toMatchObject({ template: 'bingo', targetMode: 'grid', gridSize: size })
    }
  })
  it('one short fails on the Card size field: 8 for 3 x 3 and 24 for 5 x 5', () => {
    expect(failure(m.validateBoardForm(bingo(), NOW, TZ, 8)).first).toBe('grid')
    expect(failure(m.validateBoardForm(bingo({ gridSize: 5 }), NOW, TZ, 24)).first).toBe('grid')
  })
  it('3 x 3: "Your decks have N different prompts, and a 3 × 3 card needs 9. Add a deck."', () => {
    expect(failure(m.validateBoardForm(bingo(), NOW, TZ, 7)).fields.grid).toBe('Your decks have 7 different prompts, and a 3 × 3 card needs 9. Add a deck.')
  })
  it('5 x 5: "... a 5 × 5 card needs 25. Add a deck or choose 3 × 3."', () => {
    expect(failure(m.validateBoardForm(bingo({ gridSize: 5 }), NOW, TZ, 13)).fields.grid).toBe(
      'Your decks have 13 different prompts, and a 5 × 5 card needs 25. Add a deck or choose 3 × 3.',
    )
  })
  it('says "1 different prompt" for one', () => {
    expect(failure(m.validateBoardForm(bingo(), NOW, TZ, 1)).fields.grid).toBe('Your decks have 1 different prompt, and a 3 × 3 card needs 9. Add a deck.')
  })
  it('with no decks chosen the error is the decks error ("Choose at least one deck."), not a Card size error', () => {
    const r = failure(m.validateBoardForm(bingo({ chosen: [] }), NOW, TZ, 0))
    expect(r.fields.decks).toBe('Choose at least one deck.')
    expect(r.fields.grid).toBeUndefined()
    expect(r.first).toBe('decks')
  })
  it('the Card size field comes after Name and before Decks in the page order', () => {
    const both = failure(m.validateBoardForm(bingo({ name: '', chosen: [] }), NOW, TZ, 3))
    expect(both.first).toBe('name')
    const gridAndTimer = failure(m.validateBoardForm(bingo({ timerMinutes: 1 }), NOW, TZ, 3))
    expect(Object.keys(gridAndTimer.fields)).toEqual(expect.arrayContaining(['grid', 'timer']))
    expect(gridAndTimer.first).toBe('grid')
  })
  it('asks for no Ends date and no shared target, and raises no Challenge error, whatever the other template state holds', () => {
    const r = m.validateBoardForm(bingo({ challenge: 'separate', assign: 'creator', target: null, endsDate: '' }), NOW, TZ, 9)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.settings).toMatchObject({ targetMode: 'grid', assignMode: null, sharedTarget: null, endsAt: null })
  })
  it('Weekly still requires an Ends date, and Weekly and Plain ignore the pool count', () => {
    expect(failure(m.validateBoardForm(weekly({ endsDate: '' }), NOW, TZ, 100)).fields.ends).toBe('Choose an end date.')
    expect(m.validateBoardForm(plain(), NOW, TZ, 0).ok).toBe(true)
    expect(m.validateBoardForm(weekly(), NOW, TZ, 0).ok).toBe(true)
  })
})

describe('fieldErrors for the server rules a Bingo form can get back', () => {
  const server = "These decks don't have enough different prompts for this card. Add a deck or choose a smaller card."
  it.each(['pool_too_small', 'grid_size'])('%s marks the Card size field with the server wording (no count) and raises no alert', (rule) => {
    expect(m.fieldErrors([rule], NOW, TZ)).toEqual({ fields: { grid: server }, alert: null })
  })
  it('a Card size rule next to another keeps both fields', () => {
    expect(m.fieldErrors(['pool_too_small', 'name'], NOW, TZ).fields).toEqual({ grid: server, name: 'Give the board a name, up to 60 characters.' })
  })
  it('template_mode, extra_credit and pool_size still fall back to the generic alert', () => {
    for (const rule of ['template_mode', 'extra_credit', 'pool_size']) {
      expect(m.fieldErrors([rule], NOW, TZ)).toEqual({ fields: {}, alert: "Couldn't create the board. Check the form and try again." })
    }
  })
})

describe('boardMeta for Photo Bingo', () => {
  it('is "<m> members · Photo Bingo · 3 × 3" with no shots each', () => {
    expect(m.boardMeta(2, 3, 'bingo', 3)).toBe('2 members · Photo Bingo · 3 × 3')
    expect(m.boardMeta(1, 3, 'bingo', 5)).toBe('1 member · Photo Bingo · 5 × 5')
    expect(m.boardMeta(2, 3, 'bingo', 3)).not.toMatch(/shots? each/)
  })
  it('the other kinds are unchanged', () => {
    expect(m.boardMeta(4, 3, 'same')).toBe('4 members · same target · 3 shots each')
    expect(m.boardMeta(4, 3, 'swap')).toBe('4 members · Blind Swap · 3 shots each')
  })
})

describe('BOARD_COPY holds the Photo Bingo form strings of spec §5.1, spelled exactly', () => {
  const leaves = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(leaves) : typeof v === 'object' && v !== null ? Object.values(v).flatMap(leaves) : []
  it('has the template card, the Card size legend and cards, and the helper and server error lines', () => {
    const have = new Set(leaves(model.BOARD_COPY))
    expect(
      [
        'Photo Bingo', 'A card of prompts. Post a shot to mark one, then go for a line or the full card.', 'Card size',
        '3 × 3', '9 prompts. Good for one walk.', '5 × 5', '25 prompts. Good for a week.',
        'Choose decks to fill the card.', "These decks don't have enough different prompts for this card. Add a deck or choose a smaller card.",
      ].filter((s) => !have.has(s)),
    ).toEqual([])
  })
})
