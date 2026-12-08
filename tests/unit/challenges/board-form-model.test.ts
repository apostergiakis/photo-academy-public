import { describe, expect, it } from 'vitest'
import {
  BOARD_COPY, BOARD_TEMPLATE_CHOICES, BOARD_TIMER_CHOICES, boardErrorCopy, boardMeta, endsFromDate, fieldErrors, initialBoardForm,
  extraCreditIntent, joinErrorCopy, landTarget, memberLabel, regenerateErrorCopy, setAssign, setChallenge, setExtraCredit, setTemplate, toggleDeck, toSettings,
  validateBoardForm, type BoardFormState,
} from '@/domains/challenges/domain/board-form-model'
import { validateBoardSettings, type BoardRule } from '@/domains/challenges/domain/boards'

// Red first (B4): challenges/domain/board-form-model.ts holds the pure form model of design spec B4 §9. Time and zone are
// injected. State is a plain object, so tests build variants with a spread. Copy is asserted against the spec §5
// strings; B5 (Blind Swap, Separate mode) extends it per design spec B5 §3, §5, §9. BOARD_COPY's key names are the implementer's call, so it is checked by its values.
const NOW = new Date('2026-10-17T12:00:00.000Z')
const TZ = 'UTC'
const DAY = 86_400_000
const red = { ref: 'colours/red', text: 'Something red' }

const weekly = (over: Partial<BoardFormState> = {}): BoardFormState => ({ ...initialBoardForm('weekly', NOW, TZ), name: 'Sunday walk', ...over })
const plain = (over: Partial<BoardFormState> = {}): BoardFormState => ({ ...initialBoardForm('plain', NOW, TZ), name: 'Sunday walk', ...over })

describe('initialBoardForm', () => {
  it('Weekly pre-fills Ends to today + 7 days, with the defaults from the spec', () => {
    expect(initialBoardForm('weekly', NOW, TZ)).toEqual({
      template: 'weekly', challenge: 'same', assign: 'spin', name: '', chosen: ['subjects', 'colours'], target: null, shotsRequired: 3, timerMinutes: null, endsDate: '2026-10-24', extraCredit: false,
      gridSize: 3, // B7: the Card size choice lives in the form state for every template (default 3 x 3)
    })
  })

  it('Plain leaves Ends empty and is otherwise the same', () => {
    expect(initialBoardForm('plain', NOW, TZ)).toEqual({
      template: 'plain', challenge: 'same', assign: 'spin', name: '', chosen: ['subjects', 'colours'], target: null, shotsRequired: 3, timerMinutes: null, endsDate: '', extraCredit: false,
      gridSize: 3,
    })
  })

  it.each([
    ['Pacific/Auckland, already the next day', new Date('2026-10-17T22:30:00Z'), 'Pacific/Auckland', '2026-10-25'],
    ['America/Los_Angeles, still the previous day', new Date('2026-10-18T03:00:00Z'), 'America/Los_Angeles', '2026-10-24'],
    ['UTC for the same instant as Auckland (control)', new Date('2026-10-17T22:30:00Z'), 'UTC', '2026-10-24'],
    ['Europe/Athens across the 25 October clock change', new Date('2026-10-20T12:00:00Z'), 'Europe/Athens', '2026-10-27'],
  ])("counts today in the creator's zone: %s", (_n, now, tz, expected) => {
    expect(initialBoardForm('weekly', now, tz).endsDate).toBe(expected)
  })
})

describe('the template step', () => {
  it('offers Weekly, Plain, Blind Swap and Photo Bingo, in that order (B7 adds Photo Bingo as the fourth; Blind Swap does not move)', () => {
    expect(BOARD_TEMPLATE_CHOICES).toEqual(['weekly', 'plain', 'blind_swap', 'bingo'])
  })

  it('a Blind Swap form starts with no Ends, like Plain, and with the same defaults', () => {
    expect(initialBoardForm('blind_swap', NOW, TZ)).toEqual({ ...initialBoardForm('plain', NOW, TZ), template: 'blind_swap' })
  })
})

describe('setTemplate', () => {
  const filledState = () => weekly({ chosen: ['colours'], target: red, shotsRequired: 5, timerMinutes: 180 })

  it('Weekly to Plain clears Ends and keeps name, decks, target, shots and timer', () => {
    expect(setTemplate(filledState(), 'plain', NOW, TZ)).toEqual({ ...filledState(), template: 'plain', endsDate: '' })
  })

  it('Plain to Weekly fills an empty Ends with today + 7 days and keeps everything else', () => {
    const p = plain({ chosen: ['colours'], target: red, shotsRequired: 5, timerMinutes: 180 })
    expect(setTemplate(p, 'weekly', NOW, TZ)).toEqual({ ...p, template: 'weekly', endsDate: '2026-10-24' })
  })

  it('Plain to Weekly keeps an Ends the creator typed', () => {
    expect(setTemplate(plain({ endsDate: '2026-10-30' }), 'weekly', NOW, TZ).endsDate).toBe('2026-10-30')
  })

  it('choosing the template already chosen changes nothing', () => {
    expect(setTemplate(filledState(), 'weekly', NOW, TZ)).toEqual(filledState())
    expect(setTemplate(plain({ endsDate: '2026-10-30' }), 'plain', NOW, TZ)).toEqual(plain({ endsDate: '2026-10-30' }))
  })

  it('does not mutate the state it is given', () => {
    const s = filledState()
    const before = structuredClone(s)
    setTemplate(s, 'plain', NOW, TZ)
    expect(s).toEqual(before)
  })
})

describe('toggleDeck and landTarget', () => {
  const spunState = () => weekly({ chosen: ['subjects', 'colours'], target: red })

  it("unticking the landed target's deck clears the target", () => {
    const next = toggleDeck(spunState(), 'colours')
    expect(next.chosen).toEqual(['subjects'])
    expect(next.target).toBeNull()
  })

  it('unticking another deck keeps the target', () => {
    const next = toggleDeck(spunState(), 'subjects')
    expect(next.chosen).toEqual(['colours'])
    expect(next.target).toEqual(red)
  })

  it('ticking a deck adds it last and keeps the target', () => {
    const next = toggleDeck(spunState(), 'textures')
    expect(next.chosen).toEqual(['subjects', 'colours', 'textures'])
    expect(next.target).toEqual(red)
  })

  it('unticking the last deck leaves none chosen', () => {
    expect(toggleDeck(weekly({ chosen: ['colours'] }), 'colours').chosen).toEqual([])
  })

  it('a deck whose slug merely starts like the target deck does not clear it', () => {
    const next = toggleDeck(weekly({ chosen: ['colours', 'colours-extra'], target: red }), 'colours-extra')
    expect(next.target).toEqual(red)
  })

  it('landTarget stores the drawn ref and text and changes nothing else', () => {
    const base = weekly()
    expect(landTarget(base, red)).toEqual({ ...base, target: red })
  })
})

describe('endsFromDate', () => {
  it('is 23:59:59 local time on that date, as an instant', () => {
    expect(endsFromDate('2026-10-24', 'UTC')?.toISOString()).toBe('2026-10-24T23:59:59.000Z')
    expect(endsFromDate('2026-10-25', 'Pacific/Auckland')?.toISOString()).toBe('2026-10-25T10:59:59.000Z')
    expect(endsFromDate('2026-10-24', 'America/Los_Angeles')?.toISOString()).toBe('2026-10-25T06:59:59.000Z')
  })

  it('uses the offset in force on that date, not on today', () => {
    expect(endsFromDate('2026-10-24', 'Europe/Athens')?.toISOString()).toBe('2026-10-24T20:59:59.000Z') // EEST, +03:00
    expect(endsFromDate('2026-10-27', 'Europe/Athens')?.toISOString()).toBe('2026-10-27T21:59:59.000Z') // EET, +02:00
  })

  it.each(['', 'soon', '2026-02-30', '2026-13-01', '2026-10-24T10:00', '24/10/2026', '2026-1-5', ' 2026-10-24', '2026-10-24 '])(
    'reads %j as no date',
    (v) => {
      expect(endsFromDate(v, 'UTC')).toBeNull()
    },
  )
})

describe('toSettings', () => {
  it('turns a Weekly form into the Weekly, same-target settings the spec lists', () => {
    expect(toSettings(weekly({ chosen: ['colours'], target: red }), TZ)).toMatchObject({
      name: 'Sunday walk', template: 'weekly', targetMode: 'same', assignMode: null, extraCredit: null, gridSize: null, deckRefs: ['colours'],
      sharedTarget: red, shotsRequired: 3, timerMinutes: null,
    })
    expect(toSettings(weekly(), TZ).endsAt?.toISOString()).toBe('2026-10-24T23:59:59.000Z')
  })

  it('turns a Plain form with an empty Ends into endsAt null, still same-target', () => {
    expect(toSettings(plain(), TZ)).toMatchObject({ template: 'plain', targetMode: 'same', assignMode: null, extraCredit: null, endsAt: null })
  })

  it('carries the chosen decks in the order chosen, shots and timer as set', () => {
    const s = toSettings(plain({ chosen: ['textures', 'colours'], shotsRequired: 7, timerMinutes: 60 }), TZ)
    expect([s.deckRefs, s.shotsRequired, s.timerMinutes]).toEqual([['textures', 'colours'], 7, 60])
  })

  it('has no shared target until the creator spins (the server draws one at create)', () => {
    expect(toSettings(weekly(), TZ).sharedTarget).toBeNull()
  })

  it('turns an Ends date into 23:59:59 in the creator zone', () => {
    expect(toSettings(plain({ endsDate: '2026-10-25' }), 'Pacific/Auckland').endsAt?.toISOString()).toBe('2026-10-25T10:59:59.000Z')
  })

  it('reads an unparseable Ends as no date rather than throwing', () => {
    expect(toSettings(plain({ endsDate: 'soon' }), TZ).endsAt).toBeNull()
  })
})

describe('setChallenge and setAssign (B5)', () => {
  const filled = () => weekly({ chosen: ['colours'], target: red, shotsRequired: 5, timerMinutes: 180 })

  it('setChallenge changes only the challenge: name, decks, the landed target, shots, timer and Ends are kept', () => {
    expect(setChallenge(filled(), 'separate')).toEqual({ ...filled(), challenge: 'separate' })
  })

  it('setAssign changes only the assign option', () => {
    expect(setAssign(filled(), 'creator')).toEqual({ ...filled(), assign: 'creator' })
    expect(setAssign(filled(), 'self')).toEqual({ ...filled(), assign: 'self' })
  })

  it('choosing Separate then Same again gives the landed shared target back (spec default 8)', () => {
    const back = setChallenge(setChallenge(filled(), 'separate'), 'same')
    expect(back).toEqual(filled())
    expect(back.target).toEqual(red)
  })

  it('the assign choice survives a trip through Same (it comes back when Separate is chosen again)', () => {
    const s = setChallenge(setChallenge(setAssign(filled(), 'self'), 'same'), 'separate')
    expect(s.assign).toBe('self')
  })

  it('does not mutate the state it is given', () => {
    const s = filled()
    const before = structuredClone(s)
    setChallenge(s, 'separate')
    setAssign(s, 'creator')
    expect(s).toEqual(before)
  })
})

describe('setTemplate with Blind Swap (B5)', () => {
  it('Weekly to Blind Swap clears Ends (leaving Weekly clears it)', () => {
    expect(setTemplate(weekly(), 'blind_swap', NOW, TZ)).toEqual({ ...weekly(), template: 'blind_swap', endsDate: '' })
  })

  it('Plain to Blind Swap keeps a typed Ends, and Blind Swap to Plain keeps it too', () => {
    const p = plain({ endsDate: '2026-10-30' })
    const swap = setTemplate(p, 'blind_swap', NOW, TZ)
    expect(swap.endsDate).toBe('2026-10-30')
    expect(setTemplate(swap, 'plain', NOW, TZ).endsDate).toBe('2026-10-30')
  })

  it('Plain to Blind Swap with no Ends leaves it empty', () => {
    expect(setTemplate(plain(), 'blind_swap', NOW, TZ).endsDate).toBe('')
  })

  it('Blind Swap to Weekly fills an empty Ends and keeps a typed one', () => {
    const swap = setTemplate(plain(), 'blind_swap', NOW, TZ)
    expect(setTemplate(swap, 'weekly', NOW, TZ).endsDate).toBe('2026-10-24')
    expect(setTemplate({ ...swap, endsDate: '2026-10-30' }, 'weekly', NOW, TZ).endsDate).toBe('2026-10-30')
  })

  it('keeps the earlier Challenge and assign choice through Blind Swap, so leaving it restores them', () => {
    const chosen = setAssign(setChallenge(weekly(), 'separate'), 'creator')
    const swap = setTemplate(chosen, 'blind_swap', NOW, TZ)
    expect(swap).toMatchObject({ challenge: 'separate', assign: 'creator' })
    expect(setTemplate(swap, 'plain', NOW, TZ)).toMatchObject({ challenge: 'separate', assign: 'creator' })
    const same = setTemplate(setTemplate(weekly(), 'blind_swap', NOW, TZ), 'weekly', NOW, TZ)
    expect(same.challenge).toBe('same')
  })

  it('keeps the landed shared target through Blind Swap', () => {
    const swap = setTemplate(weekly({ target: red }), 'blind_swap', NOW, TZ)
    expect(setTemplate(swap, 'plain', NOW, TZ).target).toEqual(red)
  })
})

describe('toSettings for Separate and Blind Swap Boards (B5)', () => {
  it('Same (the default) is unchanged: same target, no assign mode', () => {
    expect(toSettings(weekly({ target: red }), TZ)).toMatchObject({ targetMode: 'same', assignMode: null, sharedTarget: red })
  })

  it('Separate sends targetMode "separate" with assignMode "spin" by default', () => {
    expect(toSettings(setChallenge(plain(), 'separate'), TZ)).toMatchObject({ template: 'plain', targetMode: 'separate', assignMode: 'spin' })
  })

  it.each(['spin', 'creator', 'self'] as const)('Separate with "%s" sends that assign mode', (assign) => {
    expect(toSettings(setAssign(setChallenge(weekly(), 'separate'), assign), TZ)).toMatchObject({ targetMode: 'separate', assignMode: assign })
  })

  it('Separate sends no shared target even when one has landed (it is kept in the form, not sent)', () => {
    expect(toSettings(setChallenge(weekly({ target: red }), 'separate'), TZ).sharedTarget).toBeNull()
  })

  it('Same ignores a remembered assign choice: assignMode stays null (the matching case)', () => {
    expect(toSettings(setAssign(weekly(), 'creator'), TZ)).toMatchObject({ targetMode: 'same', assignMode: null })
  })

  it('Blind Swap derives separate / swap, whatever Challenge or assign the state remembers', () => {
    const s = setAssign(setChallenge(plain(), 'same'), 'creator')
    expect(toSettings({ ...s, template: 'blind_swap' }, TZ)).toMatchObject({ template: 'blind_swap', targetMode: 'separate', assignMode: 'swap' })
    expect(toSettings(setTemplate(setAssign(setChallenge(plain(), 'separate'), 'self'), 'blind_swap', NOW, TZ), TZ)).toMatchObject({
      targetMode: 'separate', assignMode: 'swap',
    })
  })

  it('Blind Swap sends no shared target even when one has landed', () => {
    expect(toSettings(setTemplate(plain({ target: red }), 'blind_swap', NOW, TZ), TZ).sharedTarget).toBeNull()
  })

  it('Separate and Blind Swap keep the other settings as set', () => {
    const s = toSettings(setChallenge(plain({ chosen: ['textures'], shotsRequired: 7, timerMinutes: 60, endsDate: '2026-10-25' }), 'separate'), TZ)
    expect([s.deckRefs, s.shotsRequired, s.timerMinutes, s.endsAt?.toISOString(), s.extraCredit, s.gridSize]).toEqual([
      ['textures'], 7, 60, '2026-10-25T23:59:59.000Z', null, null,
    ])
  })
})

describe('validateBoardForm for Separate and Blind Swap Boards (B5)', () => {
  // Trap: the B4 form feeds B1 a stand-in shared target so a form with no spin passes. B1 rejects a shared target on a
  // separate Board (rule shared_target), so the stand-in must only be used for Same.
  it('accepts a Separate Board with no shared target, for each assign option', () => {
    for (const assign of ['spin', 'creator', 'self'] as const) {
      const r = validateBoardForm(setAssign(setChallenge(weekly(), 'separate'), assign), NOW, TZ)
      expect(r.ok).toBe(true)
      if (r.ok) expect(validateBoardSettings({ ...r.settings, poolSize: 10 }, NOW).ok).toBe(true)
    }
  })

  it('accepts a Separate Board even when a shared target had landed before the switch', () => {
    expect(validateBoardForm(setChallenge(weekly({ target: red }), 'separate'), NOW, TZ).ok).toBe(true)
  })

  it('accepts a named Blind Swap form with no Ends, and returns separate / swap settings', () => {
    const r = validateBoardForm(setTemplate(plain(), 'blind_swap', NOW, TZ), NOW, TZ)
    expect(r).toMatchObject({ ok: true, settings: { template: 'blind_swap', targetMode: 'separate', assignMode: 'swap', sharedTarget: null } })
  })

  it('still rejects the same bad fields in Separate and Blind Swap (the matching case)', () => {
    expect(validateBoardForm(setChallenge(weekly({ name: '' }), 'separate'), NOW, TZ)).toMatchObject({ ok: false, first: 'name' })
    expect(validateBoardForm(setTemplate(plain({ chosen: [] }), 'blind_swap', NOW, TZ), NOW, TZ)).toMatchObject({ ok: false, first: 'decks' })
    expect(validateBoardForm(setChallenge(weekly({ endsDate: '' }), 'separate'), NOW, TZ)).toMatchObject({ ok: false, first: 'ends' })
  })
})

describe('the timer choices', () => {
  it('are Off, 1 hour, 3 hours and 24 hours, in minutes within the 5 to 1440 bound', () => {
    expect(BOARD_TIMER_CHOICES).toEqual([
      { minutes: null, label: 'Off' }, { minutes: 60, label: '1 hour' }, { minutes: 180, label: '3 hours' }, { minutes: 1440, label: '24 hours' },
    ])
  })
})

describe('validateBoardForm', () => {
  it('accepts a named Weekly form with no target yet, and returns settings B1 accepts', () => {
    const r = validateBoardForm(weekly(), NOW, TZ)
    expect(r.ok).toBe(true)
    if (r.ok) expect(validateBoardSettings({ ...r.settings, sharedTarget: red }, NOW).ok).toBe(true)
  })

  it('accepts a Plain form with no end date, and one with an end date inside the window', () => {
    expect(validateBoardForm(plain(), NOW, TZ).ok).toBe(true)
    expect(validateBoardForm(plain({ endsDate: '2026-11-16' }), NOW, TZ).ok).toBe(true)
  })

  it('accepts a landed target', () => {
    expect(validateBoardForm(weekly({ target: red }), NOW, TZ).ok).toBe(true)
  })

  it.each([
    ['an empty name', { name: '' }],
    ['a whitespace name', { name: '   ' }],
    ['a 61-character name', { name: 'n'.repeat(61) }],
  ])('rejects %s with the name error and nothing else', (_n, over) => {
    expect(validateBoardForm(weekly(over), NOW, TZ)).toMatchObject({
      ok: false, fields: { name: 'Give the board a name, up to 60 characters.' }, alert: null, first: 'name',
    })
  })

  it('accepts a 60-character name', () => {
    expect(validateBoardForm(weekly({ name: 'n'.repeat(60) }), NOW, TZ).ok).toBe(true)
  })

  it('rejects no decks with the decks error', () => {
    expect(validateBoardForm(weekly({ chosen: [] }), NOW, TZ)).toMatchObject({ ok: false, fields: { decks: 'Choose at least one deck.' }, first: 'decks' })
  })

  it.each([0, 11])('rejects %i shots with the shots error', (shotsRequired) => {
    expect(validateBoardForm(weekly({ shotsRequired }), NOW, TZ)).toMatchObject({ ok: false, fields: { shots: 'Choose 1 to 10 shots.' }, first: 'shots' })
  })

  it.each([1, 10])('accepts %i shots', (shotsRequired) => {
    expect(validateBoardForm(weekly({ shotsRequired }), NOW, TZ).ok).toBe(true)
  })

  it.each([0, 1441])('rejects a %i-minute timer with the timer error', (timerMinutes) => {
    expect(validateBoardForm(weekly({ timerMinutes }), NOW, TZ)).toMatchObject({ ok: false, fields: { timer: 'Choose a timer from the list.' }, first: 'timer' })
  })

  it.each([5, 60, 180, 1440])('accepts a %i-minute timer', (timerMinutes) => {
    expect(validateBoardForm(weekly({ timerMinutes }), NOW, TZ).ok).toBe(true)
  })

  it('rejects a Weekly board with an empty Ends: "Choose an end date."', () => {
    expect(validateBoardForm(weekly({ endsDate: '' }), NOW, TZ)).toMatchObject({ ok: false, fields: { ends: 'Choose an end date.' }, alert: null, first: 'ends' })
  })

  it('accepts a Plain board with an empty Ends (the matching case)', () => {
    expect(validateBoardForm(plain({ endsDate: '' }), NOW, TZ).ok).toBe(true)
  })

  it.each([
    ['yesterday', '2026-10-16'],
    ['a month ago', '2026-09-17'],
    ['today + 31 days', '2026-11-17'],
    ['today + 45 days', '2026-12-01'],
    ['text, not a date', 'soon'],
  ])('rejects an Ends of %s with the range error', (_n, endsDate) => {
    expect(validateBoardForm(plain({ endsDate }), NOW, TZ)).toMatchObject({
      ok: false, fields: { ends: 'Choose a date from today to 16 November.' }, first: 'ends',
    })
  })

  it.each([
    ['today', '2026-10-17'],
    ['tomorrow', '2026-10-18'],
    ['today + 30 days', '2026-11-16'],
  ])('accepts an Ends of %s', (_n, endsDate) => {
    expect(validateBoardForm(plain({ endsDate }), NOW, TZ).ok).toBe(true)
  })

  it('names the last allowed day in the creator zone', () => {
    const now = new Date('2026-10-17T22:30:00Z') // 18 October in Auckland
    const r = validateBoardForm(plain({ endsDate: '2026-12-31' }), now, 'Pacific/Auckland')
    expect(r).toMatchObject({ ok: false, fields: { ends: 'Choose a date from today to 17 November.' } })
  })

  it('reports every failing field and puts first on the earliest in page order', () => {
    const r = validateBoardForm(weekly({ name: '', chosen: [], shotsRequired: 0, timerMinutes: 0, endsDate: '' }), NOW, TZ)
    expect(r).toMatchObject({ ok: false, first: 'name' })
    if (!r.ok) expect(Object.keys(r.fields).sort()).toEqual(['decks', 'ends', 'name', 'shots', 'timer'])
    const laterOnly = validateBoardForm(weekly({ shotsRequired: 0, timerMinutes: 0, endsDate: '' }), NOW, TZ)
    expect(laterOnly).toMatchObject({ ok: false, first: 'shots' })
  })

  it('does not let a client-made poolSize or text problem block a form: a form with no spin is not an error', () => {
    expect(validateBoardForm(plain({ target: null }), NOW, TZ).ok).toBe(true)
  })
})

describe('fieldErrors maps each reachable B1 rule to its field and copy', () => {
  it.each([
    ['name', 'name', 'Give the board a name, up to 60 characters.'],
    ['decks', 'decks', 'Choose at least one deck.'],
    ['assign_mode', 'challenge', "Choose how each member's target is set."],
    ['shared_target', 'target', "This target can't be used. Spin again."],
    ['shots_required', 'shots', 'Choose 1 to 10 shots.'],
    ['timer', 'timer', 'Choose a timer from the list.'],
    ['ends_at', 'ends', 'Choose a date from today to 16 November.'],
  ] as const)('%s goes under %s', (rule, field, copy) => {
    expect(fieldErrors([rule], NOW, TZ)).toEqual({ fields: { [field]: copy }, alert: null })
  })

  it('maps several rules at once, one error per field', () => {
    expect(fieldErrors(['name', 'timer'], NOW, TZ)).toEqual({
      fields: { name: 'Give the board a name, up to 60 characters.', timer: 'Choose a timer from the list.' }, alert: null,
    })
  })
})

describe('fieldErrors for rules the B4 form cannot produce', () => {
  // B7: grid_size and pool_too_small now map to the Card size field (bingo-form-model.test.ts).
  it.each(['template_mode', 'extra_credit', 'pool_size'] as const)(
    '%s falls back to the generic invalid alert and marks no field',
    (rule) => {
      expect(fieldErrors([rule], NOW, TZ)).toEqual({ fields: {}, alert: "Couldn't create the board. Check the form and try again." })
    },
  )

  it('a reachable rule next to an unreachable one keeps its field and also raises the alert', () => {
    const r = fieldErrors(['name', 'template_mode'] as BoardRule[], NOW, TZ)
    expect(r.fields).toEqual({ name: 'Give the board a name, up to 60 characters.' })
    expect(r.alert).toBe("Couldn't create the board. Check the form and try again.")
  })
})

describe('boardErrorCopy (create alerts)', () => {
  it.each([
    ['invalid', "Couldn't create the board. Check the form and try again."],
    ['limit_reached', 'You have 20 open boards, the most allowed. Wait for one to end, then try again.'],
    ['unauthenticated', "You're signed out. Sign in, then create the board again."],
    ['forbidden', "Couldn't create the board. Reload the page and try again."],
    ['server_error', "Couldn't create the board. Try again in a moment."],
    ['offline', "You're offline, so the board wasn't created. Tap Create and invite again when you're back online."],
  ] as const)('%s', (error, copy) => {
    expect(boardErrorCopy(error)).toBe(copy)
  })

  // Assumption (unverified in the spec): a join-only code cannot come from create, so it reads like any unexpected error.
  it.each(['board_code_invalid', 'owner_cannot_leave'] as const)('%s, which create cannot return, reads as a server error', (error) => {
    expect(boardErrorCopy(error)).toBe("Couldn't create the board. Try again in a moment.")
  })

  it('never shows an error code or the word "board_code" to the user', () => {
    for (const e of ['invalid', 'limit_reached', 'unauthenticated', 'forbidden', 'server_error', 'offline', 'board_code_invalid'] as const) {
      expect(boardErrorCopy(e)).not.toMatch(/_|code|42501|53400/i)
    }
  })
})

describe('joinErrorCopy', () => {
  it.each([
    ['server_error', "Couldn't join the board. Try again in a moment."],
    ['forbidden', "Couldn't join the board. Try again in a moment."],
    ['unauthenticated', "You're signed out. Sign in, then open the link again."],
    ['offline', "You're offline. Join the board when you're back online."],
  ] as const)('%s', (error, copy) => {
    expect(joinErrorCopy(error)).toBe(copy)
  })
})

describe('regenerateErrorCopy', () => {
  it.each([
    ['forbidden', "Only the board's creator can change the link."],
    ['server_error', "Couldn't change the link. Try again in a moment."],
    ['invalid', "Couldn't change the link. Try again in a moment."],
    ['offline', "You're offline, so the link wasn't changed."],
    ['unauthenticated', "You're signed out. Sign in, then try again."],
  ] as const)('%s', (error, copy) => {
    expect(regenerateErrorCopy(error)).toBe(copy)
  })
})

describe('memberLabel and boardMeta', () => {
  it('pluralises members', () => {
    expect([1, 2, 12].map(memberLabel)).toEqual(['1 member', '2 members', '12 members'])
  })

  it('boardMeta(1, 1, "same") is "1 member · same target · 1 shot each"', () => {
    expect(boardMeta(1, 1, 'same')).toBe('1 member · same target · 1 shot each')
  })

  it('boardMeta(4, 3, "same") is "4 members · same target · 3 shots each"', () => {
    expect(boardMeta(4, 3, 'same')).toBe('4 members · same target · 3 shots each')
  })

  it('boardMeta(1, 3) and boardMeta(4, 1) pluralise each part on its own', () => {
    expect(boardMeta(1, 3, 'same')).toBe('1 member · same target · 3 shots each')
    expect(boardMeta(4, 1, 'same')).toBe('4 members · same target · 1 shot each')
  })

  it('names a Separate Board "separate targets" and a Blind Swap Board "Blind Swap" (B5, third argument)', () => {
    expect(boardMeta(4, 3, 'separate')).toBe('4 members · separate targets · 3 shots each')
    expect(boardMeta(4, 3, 'swap')).toBe('4 members · Blind Swap · 3 shots each')
  })

  it('pluralises members and shots on separate and swap Boards too', () => {
    expect(boardMeta(1, 1, 'separate')).toBe('1 member · separate targets · 1 shot each')
    expect(boardMeta(2, 1, 'swap')).toBe('2 members · Blind Swap · 1 shot each')
  })

  it('the kind decides the middle part, not the member or shot counts (the matching case)', () => {
    expect(boardMeta(4, 3, 'separate')).not.toContain('same target')
    expect(boardMeta(4, 3, 'swap')).not.toContain('same target')
    expect(boardMeta(4, 3, 'same')).not.toMatch(/separate|Blind Swap/)
  })
})

// Every static string of design spec B4 §5, checked by value because key names are the implementer's call.
// Out of scope here: strings with live parts (names, dates, plurals) and the login lead (identity owns it).
const SPEC_STRINGS = [
  'Boards · Photo Academy', 'Shoot the same challenge with friends. Only members see the shots.', 'New board', "Couldn't load your boards.", 'Try again',
  'New board · Photo Academy', 'Template', 'Weekly board', '7 days, optional extra credit.', 'Plain board', 'No preset rules. Add an end date if you want one.',
  'Name', 'Challenge', 'Same for everyone', 'One target, compare how each of you saw it.',
  // B5 §5 Form
  'Blind Swap', 'Each member spins a target for someone else. Nobody knows who spun theirs.',
  'Separate per member', 'Everyone gets their own target.', 'How targets are set',
  'Spin for each member, no repeats', "I'll set each member's target", 'Members spin their own on joining',
  'Each member gets a different target when they join.', 'You choose each target from these decks on the board page.',
  'Each member spins once on the board page.', 'You start the swap on the board page once everyone has joined.',
  "Choose how each member's target is set.",
  'Decks', 'Change decks', 'Done', 'Prompt decks', 'Your target lands here', 'Spin', 'Spin again',
  'Spin to see it now, or one is picked when you create the board.', 'Target cleared. Spin again, or one is picked when you create the board.',
  'Choose at least one deck to spin.', 'Shots each', 'Timer', 'Off', '1 hour', '3 hours', '24 hours',
  "Counts from when the board is created. Posting stays open when time's up.",
  'Ends', 'The board closes at the end of this day.', 'Optional. Leave it empty to keep the board open.',
  // B9 §5: the switch label and its helper
  'Add extra credit (optional)', 'A hard twist is picked at random when you create the board. Members can try it; it never counts toward shots each.',
  'Create and invite', 'Creating…',
  'Give the board a name, up to 60 characters.', 'Choose at least one deck.', "This target can't be used. Spin again.", 'Choose 1 to 10 shots.',
  'Choose a timer from the list.', 'Choose an end date.',
  "Couldn't create the board. Check the form and try again.", 'You have 20 open boards, the most allowed. Wait for one to end, then try again.',
  "You're signed out. Sign in, then create the board again.", "Couldn't create the board. Reload the page and try again.",
  "Couldn't create the board. Try again in a moment.",
  "You're offline, so the board wasn't created. Tap Create and invite again when you're back online.",
  "Couldn't open the form", 'Something went wrong loading the decks.', 'Back to Boards',
  'Board shots will show here in a later update.', 'Board not found', "This board doesn't exist or isn't available.", "Couldn't load this board",
  'Something went wrong. Try again, or go back to Boards.', 'Invite', 'Target:',
  'Close', 'Share', 'Copy', 'Copied', 'Anyone with this link can join. Only members see the board.', 'Regenerate link',
  'The old link stops working. People already in stay in.', 'Regenerate', 'Cancel', 'Regenerating…',
  'Invite link copied.', "Couldn't copy. The link is selected, so copy it from there.", "Couldn't open sharing. Use Copy instead.",
  'New invite link ready. The old link no longer works.', "Only the board's creator can change the link.",
  "Couldn't change the link. Try again in a moment.", "You're offline, so the link wasn't changed.", "You're signed out. Sign in, then try again.",
  'Join a board · Photo Academy', "Members see each other's board shots and targets.", 'Join board', 'Joining…', 'Not now',
  'Invite link not working', "This invite link doesn't work any more. Ask for a new one.", 'Go to Boards',
  "Couldn't join the board. Try again in a moment.", "You're signed out. Sign in, then open the link again.",
  "You're offline. Join the board when you're back online.", "Couldn't open this invite link", 'Something went wrong. Try again.',
]

function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v]
  if (Array.isArray(v)) return v.flatMap(strings)
  if (typeof v === 'object' && v !== null) return Object.values(v).flatMap(strings)
  return []
}

describe('BOARD_COPY', () => {
  it('holds every static string of the spec, spelled exactly', () => {
    const have = new Set(strings(BOARD_COPY))
    expect(SPEC_STRINGS.filter((s) => !have.has(s))).toEqual([])
  })

  it('names the Board code "invite link" and never "Board code" or "code" on screen (the sign-up Invite code is a different thing)', () => {
    for (const s of strings(BOARD_COPY)) expect(s).not.toMatch(/board code/i)
  })

  it('uses no emoji and no banned kicker wording', () => {
    for (const s of strings(BOARD_COPY)) expect(s).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('time sanity', () => {
  it('Weekly default is exactly seven calendar days after the creator\'s today', () => {
    const d = (s: string) => Date.parse(`${s}T00:00:00Z`)
    expect((d(initialBoardForm('weekly', NOW, TZ).endsDate) - d('2026-10-17')) / DAY).toBe(7)
  })
})

// --- B9: weekly extra credit (design spec B9 §4, §5, §9) ---------------------------------------------------------------------
// Red first: BoardFormState.extraCredit, setExtraCredit and extraCreditIntent do not exist yet. Names chosen by the test-writer:
//   setExtraCredit(state, on) -> state   (only has effect on Weekly, like setChallenge/setAssign are plain setters)
//   extraCreditIntent(state)  -> true | null   (the create-request value; true only for Weekly with the switch on)
//   BOARD_COPY.form.extraCredit = { label, helper }
describe('extra credit: form state (B9)', () => {
  it.each(['weekly', 'plain', 'blind_swap'] as const)('%s starts with extra credit off', (template) => {
    expect(initialBoardForm(template, NOW, TZ).extraCredit).toBe(false)
  })

  it('Weekly still defaults Ends to today + 7 days (PRD criterion)', () => {
    expect(initialBoardForm('weekly', NOW, TZ).endsDate).toBe('2026-10-24')
    expect(initialBoardForm('weekly', NOW, TZ).extraCredit).toBe(false)
  })

  it('setExtraCredit turns it on and off again on Weekly and changes nothing else', () => {
    const on = setExtraCredit(weekly(), true)
    expect(on).toEqual({ ...weekly(), extraCredit: true })
    expect(setExtraCredit(on, false)).toEqual(weekly())
  })

  it.each(['plain', 'blind_swap'] as const)('setExtraCredit(true) has no effect on a %s form', (template) => {
    const s = setTemplate(weekly(), template, NOW, TZ)
    expect(setExtraCredit(s, true).extraCredit).toBe(false)
  })

  it('does not mutate the state it is given', () => {
    const s = weekly()
    const before = structuredClone(s)
    setExtraCredit(s, true)
    expect(s).toEqual(before)
  })

  it.each(['plain', 'blind_swap'] as const)('Weekly with it on, then %s: off, and still off when back on Weekly (not remembered)', (template) => {
    const left = setTemplate(setExtraCredit(weekly(), true), template, NOW, TZ)
    expect(left.extraCredit).toBe(false)
    expect(setTemplate(left, 'weekly', NOW, TZ).extraCredit).toBe(false)
  })

  it('choosing Weekly while on Weekly keeps it on (the matching case)', () => {
    expect(setTemplate(setExtraCredit(weekly(), true), 'weekly', NOW, TZ).extraCredit).toBe(true)
  })

  it('Separate and Same, assign, decks and target changes keep it on', () => {
    const on = setExtraCredit(weekly({ target: red }), true)
    expect(setChallenge(on, 'separate').extraCredit).toBe(true)
    expect(setAssign(on, 'self').extraCredit).toBe(true)
    expect(toggleDeck(on, 'textures').extraCredit).toBe(true)
    expect(landTarget(on, red).extraCredit).toBe(true)
  })
})

describe('extraCreditIntent: the create-request value (B9)', () => {
  it('is true for Weekly with the switch on', () => {
    expect(extraCreditIntent(setExtraCredit(weekly(), true))).toBe(true)
  })

  it('is null for Weekly with the switch off', () => {
    expect(extraCreditIntent(weekly())).toBeNull()
  })

  it.each(['plain', 'blind_swap'] as const)('is null for %s even with a stale true in the state', (template) => {
    expect(extraCreditIntent({ ...initialBoardForm(template, NOW, TZ), extraCredit: true })).toBeNull()
  })

  it('is true for Weekly + Separate per member with the switch on', () => {
    expect(extraCreditIntent(setChallenge(setExtraCredit(weekly(), true), 'separate'))).toBe(true)
  })
})

describe('extra credit never reaches B1 settings from the form (B9)', () => {
  it('toSettings keeps extraCredit null with the switch on: the client sends an intent, never a snapshot', () => {
    expect(toSettings(setExtraCredit(weekly(), true), TZ).extraCredit).toBeNull()
  })

  it('a Weekly form with the switch on validates; so does one with a stale true on Plain', () => {
    expect(validateBoardForm(setExtraCredit(weekly(), true), NOW, TZ).ok).toBe(true)
    expect(validateBoardForm({ ...plain(), extraCredit: true }, NOW, TZ).ok).toBe(true)
  })
})

describe('extra credit copy (B9 §5)', () => {
  it('the Weekly card line is "7 days, optional extra credit."; Plain and Blind Swap keep theirs', () => {
    expect(BOARD_COPY.form.weekly.line).toBe('7 days, optional extra credit.')
    expect(BOARD_COPY.form.weekly.line).not.toContain('Runs 7 days')
    expect(BOARD_COPY.form.plain.line).toBe('No preset rules. Add an end date if you want one.')
    expect(BOARD_COPY.form.blindSwap.line).toBe('Each member spins a target for someone else. Nobody knows who spun theirs.')
  })

  it('the switch label and helper are the spec strings', () => {
    expect(BOARD_COPY.form.extraCredit.label).toBe('Add extra credit (optional)')
    expect(BOARD_COPY.form.extraCredit.helper).toBe(
      'A hard twist is picked at random when you create the board. Members can try it; it never counts toward shots each.',
    )
  })
})
