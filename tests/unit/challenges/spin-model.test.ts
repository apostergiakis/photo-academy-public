import { describe, expect, it } from 'vitest'
import {
  activeSpin, addTwist, countdownLabel, deckCaption, DEFAULT_PROMPT_DECKS, DEFAULT_TWIST_DECKS, initialSpinModel,
  leadFor, lessonHref, promptParts, promptSize, removeTwist, saveErrorFor, saveFailed, setTimer, settle, spin,
  spinBody, spinDateLabel, spinTimerLabel, spinView, startSave, toggleDeck,
  type SpinModel,
} from '@/domains/challenges/domain/spin-model'
import { spinBodySchema } from '@/domains/challenges/domain/spin-body'
import type { DrawDeck } from '@/domains/challenges/domain/draw'

// Every test deck carries a title, as the real `Deck` does: spinView needs it for the captions.
type TestDeck = DrawDeck & { title: string }

// Red first: challenges/domain/spin-model.ts does not exist yet. Shape and strings: docs/design/specs/S4-spin-wheel.md
// §3, §5 and §9. Random, ids, now and timeZone are injected; no real time, no DOM.
const OWNER = '00000000-0000-4000-8000-0000000000aa'
const deck = (slug: string, title: string, kind: TestDeck['kind'], prompts: TestDeck['prompts']) => ({ slug, title, kind, prompts })
// Order matches the default caption "Subjects, Colours" whether the model follows chosen order or deck order.
const DECKS = [
  deck('subjects', 'Subjects', 'prompt', [{ key: 'red', text: 'Something red' }]),
  deck('colours', 'Colours', 'prompt', [{ key: 'deep-blue', text: 'Deep blue' }, { key: 'yellow', text: 'Warm yellow' }]),
  deck('find-the-lesson-in-the-wild', 'Find the Lesson in the Wild', 'prompt', [
    { key: 'course-1--aperture', text: 'Find Aperture in the wild', lessonSlug: 'course-1/aperture' },
  ]),
  deck('modifiers', 'Modifiers', 'modifier', [{ key: 'ground', text: 'Shoot from ground level' }]),
] as const satisfies readonly TestDeck[]
const DECKS_LIST: readonly TestDeck[] = DECKS

let counter = 0
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`
const opts = (over: Partial<{ random: () => number; reducedMotion: boolean; newId: () => string }> = {}) => ({
  random: () => 0,
  reducedMotion: false,
  newId: uuid,
  ...over,
})
const calm = opts({ reducedMotion: true })
const view = (m: SpinModel) => spinView(m, DECKS)
/** Default model narrowed to the given chosen decks (toggling the others off). */
const choose = (...slugs: string[]) => {
  let m = initialSpinModel()
  for (const s of [...m.chosen]) if (!slugs.includes(s)) m = toggleDeck(m, s)
  for (const s of slugs) if (!m.chosen.includes(s)) m = toggleDeck(m, s)
  return m
}
/** One prompt deck with one prompt: the draw is deterministic whatever the random source. */
const onlyRed = (twist = false) => {
  const m = choose('subjects', 'modifiers') // Modifiers stay chosen so a twist can be added; it is off unless asked for
  return twist ? addTwist(m, DECKS_LIST, calm) : m
}
const landed = (m: SpinModel, o = calm) => {
  const s = spin(m, DECKS_LIST, o)
  return s.prompt.phase === 'spinning' ? settle(s) : s
}

describe('first use: defaults and the one-tap spin', () => {
  it('chooses Subjects, Colours (prompt) and Modifiers (twist) with the timer off and no twist', () => {
    const m = initialSpinModel()
    expect(m.chosen).toEqual(['subjects', 'colours', 'modifiers'])
    expect([...DEFAULT_PROMPT_DECKS, ...DEFAULT_TWIST_DECKS]).toEqual(m.chosen)
    expect(m).toMatchObject({ timer: 'off', twistOn: false, id: null, save: { status: 'idle' } })
    expect(m.prompt).toMatchObject({ phase: 'idle', drawn: null })
    expect(m.twist).toMatchObject({ phase: 'idle', drawn: null })
  })

  it('Spin is enabled and labelled Spin, with no block reason, nothing to shoot and no announcement', () => {
    expect(view(initialSpinModel())).toMatchObject({
      spinLabel: 'Spin', canSpin: true, canShoot: false, blockReason: null, announcement: '', lessonSlug: null,
      saveLabel: 'Shoot this', errorMessage: null,
    })
  })

  it('one tap on Spin with the defaults draws a prompt from Subjects or Colours', () => {
    const m = landed(initialSpinModel())
    expect(m.prompt.phase).toBe('landed')
    expect(m.prompt.drawn?.ref).toMatch(/^(subjects|colours)\//)
    expect(m.id).not.toBeNull()
  })

  it('names the default decks in the idle captions', () => {
    expect(view(initialSpinModel())).toMatchObject({ promptCaption: 'Prompt · Subjects, Colours', twistCaption: null })
  })

  it('uses the first-use lead for no spins and the returning lead for one or more', () => {
    expect(leadFor(0)).toBe('A spin picks one thing for you to photograph. Tap Spin, then go out and shoot it.')
    for (const n of [1, 2, 50]) expect(leadFor(n)).toBe('Pick decks, spin, go shoot.')
  })
})

describe('spin: decks and the draw', () => {
  it('never draws a prompt from a modifier deck, whatever the random source says', () => {
    const m = choose('colours', 'modifiers')
    for (let i = 0; i < 6; i++) {
      expect(landed(m, opts({ reducedMotion: true, random: () => i / 6 })).prompt.drawn?.ref).toMatch(/^colours\//)
    }
  })

  it('never draws from a deck that is not chosen (Find the Lesson in the Wild is off by default)', () => {
    const refs = Array.from({ length: 12 }, (_, i) => landed(initialSpinModel(), opts({ reducedMotion: true, random: () => i / 12 })).prompt.drawn?.ref)
    expect(refs.every((r) => r?.startsWith('subjects/') || r?.startsWith('colours/'))).toBe(true)
  })

  it('draws from a deck once it is chosen, and the lesson slug lands in the view', () => {
    const m = landed(choose('find-the-lesson-in-the-wild'))
    expect(m.prompt.drawn).toMatchObject({ ref: 'find-the-lesson-in-the-wild/course-1--aperture', lessonSlug: 'course-1/aperture' })
    expect(view(m).lessonSlug).toBe('course-1/aperture')
    expect(view(landed(onlyRed())).lessonSlug).toBeNull()
  })

  it('toggleDeck unchooses a chosen deck and chooses it back, and never redraws a landed prompt', () => {
    const m = landed(initialSpinModel())
    const off = toggleDeck(m, 'colours')
    expect(off.chosen).not.toContain('colours')
    expect(off.prompt).toEqual(m.prompt)
    expect(new Set(toggleDeck(off, 'colours').chosen)).toEqual(new Set(['subjects', 'colours', 'modifiers']))
  })

  it('toggleDeck updates the captions at once, using the 3+ rule for three prompt decks', () => {
    const m = choose('subjects', 'colours', 'find-the-lesson-in-the-wild')
    expect(view(m).promptCaption).toBe('Prompt · Subjects, Colours and 1 more')
    expect(view(choose('colours')).promptCaption).toBe('Prompt · Colours')
  })

  it('does not mutate the model it is given', () => {
    const m = initialSpinModel()
    const before = structuredClone(m)
    spin(m, DECKS_LIST, opts())
    toggleDeck(m, 'subjects')
    setTimer(m, '1h')
    expect(m).toEqual(before)
  })
})

describe('spin: reel phases and reduced motion', () => {
  it('with motion allowed: Spin goes to spinning (motion spin), settle lands it, and nothing is announced meanwhile', () => {
    const s = spin(onlyRed(), DECKS_LIST, opts())
    expect(s.prompt).toMatchObject({ phase: 'spinning', motion: 'spin' })
    expect(view(s)).toMatchObject({ announcement: '', canSpin: false, canShoot: false })
    const l = settle(s)
    expect(l.prompt).toMatchObject({ phase: 'landed', drawn: { ref: 'subjects/red', text: 'Something red' } })
    expect(view(l).spinLabel).toBe('Spin again')
  })

  it('with reduced motion: Spin goes straight to landed with a fade, and no spinning phase appears', () => {
    const s = spin(onlyRed(), DECKS_LIST, calm)
    expect(s.prompt).toMatchObject({ phase: 'landed', motion: 'fade' })
    expect(view(s)).toMatchObject({ spinLabel: 'Spin again', announcement: 'Your prompt: Something red.' })
    expect(settle(s).prompt.phase).toBe('landed')
  })

  it('reduced motion is read at each spin: a later spin with motion allowed spins', () => {
    const first = spin(onlyRed(), DECKS_LIST, calm)
    expect(spin(first, DECKS_LIST, opts()).prompt.phase).toBe('spinning')
  })

  it('settle on a model that is not spinning changes nothing', () => {
    const idle = initialSpinModel()
    expect(settle(idle)).toEqual(idle)
    const l = landed(onlyRed())
    expect(settle(l)).toEqual(l)
  })

  it('presses while spinning are ignored', () => {
    const s = spin(onlyRed(), DECKS_LIST, opts())
    expect(spin(s, DECKS_LIST, opts({ random: () => 0.99 }))).toEqual(s)
  })

  it('announces the landed prompt, with the twist when there is one', () => {
    expect(view(landed(onlyRed())).announcement).toBe('Your prompt: Something red.')
    expect(view(landed(onlyRed(true), opts({ reducedMotion: true }))).announcement).toBe('Your prompt: Something red. Twist: Shoot from ground level.')
  })
})

describe('blocked spins say why', () => {
  const blocked = (m: SpinModel, reason: string) => {
    expect(view(m)).toMatchObject({ canSpin: false, blockReason: reason })
    expect(spin(m, DECKS_LIST, opts())).toEqual(m) // Spin does nothing
  }

  it('nothing chosen: Choose at least one deck to spin.', () => blocked(choose(), 'Choose at least one deck to spin.'))

  it('only a twist deck chosen: Twist decks only add a twist.', () => {
    blocked(choose('modifiers'), 'Twist decks only add a twist. Choose a prompt deck to spin.')
    expect(view(choose('modifiers')).promptCaption).toBe('Prompt · No decks chosen')
  })

  it('twist on with no twist deck: Spin and Shoot this are blocked, with the twist reason', () => {
    const m = toggleDeck(addTwist(landed(onlyRed(true)), DECKS_LIST, calm), 'modifiers')
    expect(view(m)).toMatchObject({ canSpin: false, canShoot: false, blockReason: 'Choose a twist deck, or remove the twist.' })
    expect(view(removeTwist(m))).toMatchObject({ canSpin: true, canShoot: true, blockReason: null })
  })

  it('a prompt deck alone is not blocked (negative twin of the twist-only reason)', () => {
    expect(view(choose('subjects'))).toMatchObject({ canSpin: true, blockReason: null })
  })
})

describe('twist: add, remove, spin', () => {
  it('addTwist on a landed prompt draws a modifier now and leaves the prompt alone', () => {
    const m = landed(onlyRed())
    const t = addTwist(m, DECKS_LIST, calm)
    expect(t.twistOn).toBe(true)
    expect(t.twist).toMatchObject({ phase: 'landed', motion: 'fade' })
    expect(t.twist.drawn?.ref).toMatch(/^modifiers\//)
    expect(t.prompt).toEqual(m.prompt)
    expect(view(t).announcement).toContain('Twist: Shoot from ground level.')
  })

  it('addTwist with motion allowed spins only the twist reel, then settle lands it', () => {
    const t = addTwist(landed(onlyRed()), DECKS_LIST, opts())
    expect(t.prompt.phase).toBe('landed')
    expect(t.twist.phase).toBe('spinning')
    expect(settle(t).twist.phase).toBe('landed')
  })

  it('addTwist before a prompt has landed shows an idle twist reel; the next Spin draws both', () => {
    const t = addTwist(initialSpinModel(), DECKS_LIST, opts())
    expect(t).toMatchObject({ twistOn: true, twist: { phase: 'idle', drawn: null } })
    expect(view(t).twistCaption).toBe('Twist · Modifiers')
    const s = landed(t)
    expect(s.prompt.drawn).not.toBeNull()
    expect(s.twist.drawn?.ref).toMatch(/^modifiers\//)
  })

  it('removeTwist drops the twist and its draw and keeps the landed prompt', () => {
    const t = addTwist(landed(onlyRed()), DECKS_LIST, calm)
    const r = removeTwist(t)
    expect(r).toMatchObject({ twistOn: false, twist: { phase: 'idle', drawn: null } })
    expect(r.prompt).toEqual(t.prompt)
    expect(r.id).toBe(t.id)
    expect(view(r)).toMatchObject({ twistCaption: null, announcement: 'Your prompt: Something red.' })
  })

  it('adding the twist again is a new draw: the random source is used again', () => {
    let calls = 0
    const o = opts({ reducedMotion: true, random: () => (calls++, 0) })
    const first = addTwist(landed(onlyRed(), o), DECKS_LIST, o)
    const before = calls
    const again = addTwist(removeTwist(first), DECKS_LIST, o)
    expect(calls).toBeGreaterThan(before)
    expect(again.twist.drawn?.ref).toMatch(/^modifiers\//)
  })

  it('Spin again with the twist on redraws both reels', () => {
    const t = addTwist(landed(choose('colours', 'modifiers')), DECKS_LIST, calm)
    const s = spin(t, DECKS_LIST, opts({ reducedMotion: true, random: () => 0.99 }))
    expect(s.prompt.drawn?.ref).toBe('colours/yellow')
    expect(s.twist.drawn?.ref).toMatch(/^modifiers\//)
  })

  it('presses on Add a twist and Remove twist while spinning are ignored', () => {
    const plain = spin(onlyRed(), DECKS_LIST, opts())
    expect(addTwist(plain, DECKS_LIST, opts())).toEqual(plain)
    const twisted = spin(onlyRed(true), DECKS_LIST, opts())
    const withTwist = { ...twisted, twistOn: true }
    expect(removeTwist(withTwist)).toEqual(withTwist)
  })
})

describe('id and saving', () => {
  it('sets the id when the prompt lands and reuses it through startSave and saveFailed', () => {
    const l = landed(onlyRed())
    expect(l.id).toMatch(/^[0-9a-f-]{36}$/)
    const saving = startSave(l)
    expect(saving.id).toBe(l.id)
    expect(saveFailed(saving, 'server_error').id).toBe(l.id)
    expect(startSave(saveFailed(saving, 'server_error')).id).toBe(l.id)
  })

  it('replaces the id on the next Spin, and a twist change keeps it', () => {
    const l = landed(onlyRed(true))
    const next = landed(l)
    expect(next.id).not.toBe(l.id)
    expect(addTwist(removeTwist(l), DECKS_LIST, calm).id).toBe(l.id)
  })

  it('the id comes from the injected newId: one call per landed draw, none for retries', () => {
    let calls = 0
    const o = opts({ reducedMotion: true, newId: () => `00000000-0000-4000-8000-${String(++calls).padStart(12, '0')}` })
    const l = landed(onlyRed(), o)
    startSave(saveFailed(startSave(l), 'server_error'))
    expect(calls).toBe(1)
    expect(l.id).toBe('00000000-0000-4000-8000-000000000001')
  })

  it('startSave: Shoot this reads Saving…, Spin and Shoot this are disabled, the alert is cleared', () => {
    const l = landed(onlyRed())
    expect(view(l)).toMatchObject({ canShoot: true, saveLabel: 'Shoot this', errorMessage: null })
    const s = startSave(saveFailed(l, 'server_error'))
    expect(s.save).toEqual({ status: 'saving' })
    expect(view(s)).toMatchObject({ saveLabel: 'Saving…', canShoot: false, canSpin: false, errorMessage: null })
  })

  it('presses on Spin while saving are ignored', () => {
    const s = startSave(landed(onlyRed()))
    expect(spin(s, DECKS_LIST, opts())).toEqual(s)
  })

  it('Shoot this is not available before anything has landed', () => {
    expect(view(initialSpinModel()).canShoot).toBe(false)
    expect(view(spin(onlyRed(), DECKS_LIST, opts())).canShoot).toBe(false)
  })
})

describe('save errors', () => {
  it.each([
    [400, 'invalid'], [401, 'unauthenticated'], [403, 'forbidden'], [429, 'rate_limited'],
    [500, 'server_error'], [502, 'server_error'], [404, 'server_error'], [418, 'server_error'],
  ] as const)('maps HTTP %i to %s', (status, error) => expect(saveErrorFor({ status })).toBe(error))

  it.each([
    ['rate_limited', "You've saved a lot of spins this hour. Wait a while, then tap Shoot this again.", true],
    ['invalid', "This prompt couldn't be saved. Spin again for a new one.", false],
    ['unauthenticated', "You're signed out. Sign in, then spin again.", undefined],
    ['forbidden', "Couldn't save this spin. Reload the page and try again.", undefined],
    ['server_error', "Couldn't save this spin. Try again in a moment.", true],
  ] as const)('after %s: the alert text is pinned and Shoot this is %s', (error, message, canShoot) => {
    const v = view(saveFailed(startSave(landed(onlyRed())), error))
    expect(v.errorMessage).toBe(message)
    if (canShoot !== undefined) expect(v.canShoot).toBe(canShoot)
    expect(v.saveLabel).toBe('Shoot this')
  })

  it('the draw stays after a failure', () => {
    const l = landed(onlyRed())
    expect(saveFailed(startSave(l), 'server_error').prompt).toEqual(l.prompt)
  })

  it('after invalid, Shoot this stays disabled until the next landing, which clears the alert', () => {
    const bad = saveFailed(startSave(landed(onlyRed())), 'invalid')
    expect(view(bad).canShoot).toBe(false)
    const again = landed(bad)
    expect(view(again)).toMatchObject({ canShoot: true, errorMessage: null })
  })

  it('alerts clear on the next Spin, a twist change and Shoot this', () => {
    const failed = saveFailed(startSave(landed(onlyRed())), 'server_error')
    expect(view(landed(failed)).errorMessage).toBeNull()
    expect(view(addTwist(failed, DECKS_LIST, calm)).errorMessage).toBeNull()
    expect(view(removeTwist(addTwist(failed, DECKS_LIST, calm))).errorMessage).toBeNull()
    expect(view(startSave(failed)).errorMessage).toBeNull()
  })
})

describe('spinBody: the POST /api/spins body', () => {
  const NOW = new Date('2026-10-17T10:00:00Z')
  const ctx = { owner: OWNER, now: NOW, timeZone: 'Europe/Athens' }

  it('is null until a prompt has landed with an id (idle and spinning)', () => {
    expect(spinBody(initialSpinModel(), ctx)).toBeNull()
    expect(spinBody(spin(onlyRed(), DECKS_LIST, opts()), ctx)).toBeNull()
  })

  it('builds a body that passes spinBodySchema, for the landed draw, owner and now', () => {
    const l = landed(onlyRed())
    const b = spinBody(l, ctx)
    expect(b).toMatchObject({ id: l.id, owner: OWNER, promptRef: 'subjects/red', promptText: 'Something red', spunAt: NOW.toISOString() })
    expect(b?.timerEndsAt).toBeUndefined()
    expect(b?.modifierRef).toBeUndefined()
    expect(spinBodySchema.safeParse(b).success).toBe(true)
  })

  it('carries the twist as a ref and text pair, and drops it after removeTwist', () => {
    const t = addTwist(landed(onlyRed()), DECKS_LIST, calm)
    const b = spinBody(t, ctx)
    expect(b).toMatchObject({ modifierRef: 'modifiers/ground', modifierText: 'Shoot from ground level' })
    expect(spinBodySchema.safeParse(b).success).toBe(true)
    const r = spinBody(removeTwist(t), ctx)
    expect(r?.modifierRef).toBeUndefined()
    expect(r?.modifierText).toBeUndefined()
  })

  it.each([
    ['15m', '2026-10-17T10:15:00.000Z'],
    ['1h', '2026-10-17T11:00:00.000Z'],
    ['today', '2026-10-17T21:00:00.000Z'], // local midnight in Athens (EEST)
  ] as const)('timer %s ends at the chosen time from the attempt time', (choice, end) => {
    const b = spinBody(setTimer(landed(onlyRed()), choice), ctx)
    expect(new Date(b?.timerEndsAt ?? '').toISOString()).toBe(end)
    expect(spinBodySchema.safeParse(b).success).toBe(true)
  })

  it('timer off sends no timerEndsAt, and setTimer does not redraw the landed prompt', () => {
    const l = landed(onlyRed())
    const t = setTimer(l, '1h')
    expect(t.prompt).toEqual(l.prompt)
    expect(t.id).toBe(l.id)
    expect(spinBody(setTimer(t, 'off'), ctx)?.timerEndsAt).toBeUndefined()
  })

  it('every attempt reuses the id but takes its own spunAt, so the timer starts when the spin is saved', () => {
    const m = setTimer(landed(onlyRed()), '15m')
    const first = spinBody(m, ctx)
    const retry = spinBody(saveFailed(startSave(m), 'server_error'), { ...ctx, now: new Date('2026-10-17T10:05:00Z') })
    expect(retry?.id).toBe(first?.id)
    expect(retry?.spunAt).toBe('2026-10-17T10:05:00.000Z')
    expect(new Date(retry?.timerEndsAt ?? '').toISOString()).toBe('2026-10-17T10:20:00.000Z')
  })
})

describe('activeSpin: the pinned card', () => {
  const NOW = new Date('2026-10-17T12:00:00Z')
  const s = (id: string, spun: string, ends: string | null) => ({ id, spun_at: spun, timer_ends_at: ends })
  const running1 = s('older-running', '2026-10-17T11:00:00Z', '2026-10-17T13:00:00Z')
  const running2 = s('newer-running', '2026-10-17T11:50:00Z', '2026-10-17T12:05:00Z')
  const ended = s('newest-ended', '2026-10-17T11:55:00Z', '2026-10-17T11:58:00Z')
  const untimed = s('newest-untimed', '2026-10-17T11:59:00Z', null)

  it('picks the newest spin whose timer is running, in any input order', () => {
    expect(activeSpin([running1, ended, running2, untimed], NOW)).toBe(running2)
    expect(activeSpin([untimed, running2, running1, ended], NOW)).toBe(running2)
  })

  it('ignores newer ended and untimed spins in favour of an older running one', () => {
    expect(activeSpin([untimed, ended, running1], NOW)).toBe(running1)
  })

  it('returns null with none running, none at all, and for a timer ending exactly now', () => {
    expect(activeSpin([ended, untimed], NOW)).toBeNull()
    expect(activeSpin([], NOW)).toBeNull()
    expect(activeSpin([s('edge', '2026-10-17T11:00:00Z', NOW.toISOString())], NOW)).toBeNull()
  })
})

describe('countdownLabel and spinTimerLabel', () => {
  const NOW = new Date('2026-10-17T12:00:00Z')
  const after = (ms: number) => new Date(NOW.getTime() + ms)

  it.each([
    [2_537_000, '42:17 left'],
    [3_599_000, '59:59 left'],
    [3_600_000, '1:00:00 left'],
    [11_525_000, '3:12:05 left'],
  ])('%i ms left reads %s', (ms, label) => expect(countdownLabel(after(ms), NOW)).toBe(label))

  it("reads Time's up at the end and after it, and null when untimed", () => {
    expect(countdownLabel(NOW, NOW)).toBe("Time's up")
    expect(countdownLabel(after(-1000), NOW)).toBe("Time's up")
    expect(countdownLabel(null, NOW)).toBeNull()
  })

  it('labels a past spin by its duration: 15 min, 1 hour, otherwise Today, none when untimed', () => {
    const spun = new Date('2026-10-17T10:00:00Z')
    const end = (ms: number) => new Date(spun.getTime() + ms)
    expect(spinTimerLabel(spun, end(15 * 60_000))).toBe('15 min')
    expect(spinTimerLabel(spun, end(60 * 60_000))).toBe('1 hour')
    expect(spinTimerLabel(spun, end(14 * 60_000))).toBe('Today')
    expect(spinTimerLabel(spun, end(15 * 60_000 + 1000))).toBe('Today')
    expect(spinTimerLabel(spun, end(11 * 3_600_000))).toBe('Today')
    expect(spinTimerLabel(spun, null)).toBeNull()
  })
})

describe('spinDateLabel (Europe/Athens, now = Sat 17 Oct 2026 12:00Z)', () => {
  const NOW = new Date('2026-10-17T12:00:00Z')
  const tz = 'Europe/Athens'
  const label = (iso: string, now = NOW) => spinDateLabel(new Date(iso), now, tz)

  it.each([
    ['2026-10-17T08:00:00Z', 'Today'],
    ['2026-10-16T10:00:00Z', 'Yesterday'],
    ['2026-10-15T10:00:00Z', 'Thursday'], // 2 days ago
    ['2026-10-14T10:00:00Z', 'Wednesday'],
    ['2026-10-11T10:00:00Z', 'Sunday'], // 6 days ago
    ['2026-10-10T10:00:00Z', '10 October'], // 7 days ago
    ['2026-10-07T10:00:00Z', '7 October'],
    ['2026-01-05T10:00:00Z', '5 January'],
    ['2025-10-12T10:00:00Z', '12 October 2025'],
  ])('%s reads %s', (iso, expected) => expect(label(iso)).toBe(expected))

  it('uses the learner calendar day, not UTC: 22:30Z is already the next day in Athens', () => {
    expect(label('2026-10-16T22:30:00Z')).toBe('Today') // 01:30 on 17 Oct in Athens, 16 Oct in UTC
    expect(label('2026-10-15T22:30:00Z')).toBe('Yesterday') // 01:30 on 16 Oct in Athens
  })

  it('compares days against now in the same zone: after Athens midnight, a morning spin is Yesterday', () => {
    expect(label('2026-10-17T10:00:00Z', new Date('2026-10-17T21:30:00Z'))).toBe('Yesterday') // now is 00:30 on 18 Oct
  })

  it('counts calendar days across a year boundary', () => {
    expect(label('2025-12-31T10:00:00Z', new Date('2026-01-02T10:00:00Z'))).toBe('Wednesday')
    expect(label('2025-12-31T10:00:00Z', new Date('2026-01-01T10:00:00Z'))).toBe('Yesterday')
  })
})

describe('lessonHref', () => {
  const lessons = new Set(['course-1/aperture'])
  it('links a Find the Lesson in the Wild ref to its lesson page', () => {
    expect(lessonHref('find-the-lesson-in-the-wild/course-1--aperture', lessons)).toBe('/learn/course-1/aperture')
  })
  it('gives null for a lesson no longer in the catalog (Lesson removed state)', () => {
    expect(lessonHref('find-the-lesson-in-the-wild/course-1--shutter', lessons)).toBeNull()
    expect(lessonHref('find-the-lesson-in-the-wild/course-1--aperture', new Set())).toBeNull()
  })
  it('gives null for a prompt with no lesson, a user Prompt uuid and junk', () => {
    expect(lessonHref('colours/red', lessons)).toBeNull()
    expect(lessonHref('44444444-4444-4444-8444-444444444444', lessons)).toBeNull()
    expect(lessonHref('nonsense', lessons)).toBeNull()
  })
})

describe('deckCaption, promptSize, promptParts', () => {
  it.each([
    [[], 'No decks chosen'],
    [['Subjects'], 'Subjects'],
    [['Subjects', 'Colours'], 'Subjects, Colours'],
    [['Subjects', 'Colours', 'Shapes'], 'Subjects, Colours and 1 more'],
    [['Subjects', 'Colours', 'Shapes', 'Light'], 'Subjects, Colours and 2 more'],
  ])('deckCaption(%j) is %s', (titles, expected) => expect(deckCaption(titles)).toBe(expected))

  it.each([[1, 'short'], [24, 'short'], [25, 'medium'], [60, 'medium'], [61, 'long'], [120, 'long']] as const)(
    'a prompt of %i characters is %s',
    (n, size) => expect(promptSize('x'.repeat(n))).toBe(size),
  )

  it('promptParts italicises the lesson title inside the text', () => {
    expect(promptParts('Find Aperture in the wild', 'Aperture')).toEqual([
      { text: 'Find ', em: false }, { text: 'Aperture', em: true }, { text: ' in the wild', em: false },
    ])
  })
  it('promptParts has no empty parts when the title is at an edge', () => {
    expect(promptParts('Aperture everywhere', 'Aperture')).toEqual([{ text: 'Aperture', em: true }, { text: ' everywhere', em: false }])
    expect(promptParts('Spot the Aperture', 'Aperture')).toEqual([{ text: 'Spot the ', em: false }, { text: 'Aperture', em: true }])
  })
  it('promptParts is one plain part with no emphasis, an empty emphasis, or a title the text lacks', () => {
    for (const e of [undefined, '', 'Shutter']) expect(promptParts('Find Aperture in the wild', e)).toEqual([{ text: 'Find Aperture in the wild', em: false }])
  })
  it('promptParts keeps markup as text and loses no characters', () => {
    const parts = promptParts('Find <b>Aperture</b> now', 'Aperture')
    expect(parts.map((p: { text: string }) => p.text).join('')).toBe('Find <b>Aperture</b> now')
  })
})

// --- Orchestrator rulings on the part-B ambiguities (2026-10-17), appended -------------------------------------------

describe('ruling 1: announce says what to read out, set on landing', () => {
  it('is null before anything has landed and while a reel is spinning', () => {
    expect(initialSpinModel().announce).toBeNull()
    const s = spin(onlyRed(true), DECKS_LIST, opts())
    expect(s.announce).toBeNull()
    expect(view(s).announcement).toBe('')
  })

  it("a joint spin announces 'both': Your prompt: X. Twist: Y.", () => {
    const m = landed(onlyRed(true))
    expect(m.announce).toBe('both')
    expect(view(m).announcement).toBe('Your prompt: Something red. Twist: Shoot from ground level.')
  })

  it("a prompt-only spin announces 'prompt'", () => {
    const m = landed(onlyRed())
    expect(m.announce).toBe('prompt')
    expect(view(m).announcement).toBe('Your prompt: Something red.')
  })

  it("a twist added after landing announces 'twist' only: Twist: Y.", () => {
    const m = addTwist(landed(onlyRed()), DECKS_LIST, calm)
    expect(m.announce).toBe('twist')
    expect(view(m).announcement).toBe('Twist: Shoot from ground level.')
  })

  it("with motion, a twist added after landing is announced once it settles, not while it spins", () => {
    const t = addTwist(landed(onlyRed()), DECKS_LIST, opts())
    expect(view(t).announcement).toBe('')
    const l = settle(t)
    expect(l.announce).toBe('twist')
    expect(view(l).announcement).toBe('Twist: Shoot from ground level.')
  })

  it("a twist re-added after removal announces 'twist' again", () => {
    const t = addTwist(landed(onlyRed()), DECKS_LIST, calm)
    const again = addTwist(removeTwist(t), DECKS_LIST, calm)
    expect(again.announce).toBe('twist')
    expect(view(again).announcement).toBe('Twist: Shoot from ground level.')
  })

  it("removing the twist returns to 'prompt'; Spin again with the twist on is 'both' again", () => {
    const t = addTwist(landed(onlyRed()), DECKS_LIST, calm)
    expect(removeTwist(t).announce).toBe('prompt')
    expect(landed(t).announce).toBe('both')
  })
})

describe('ruling 2: captions follow the chosen order, not the deck order', () => {
  const none = () => choose()
  it('colours chosen before subjects reads Colours, Subjects', () => {
    const m = toggleDeck(toggleDeck(none(), 'colours'), 'subjects')
    expect(m.chosen).toEqual(['colours', 'subjects'])
    expect(view(m).promptCaption).toBe('Prompt · Colours, Subjects')
  })
  it('subjects before colours reads Subjects, Colours (the same decks, the other order)', () => {
    expect(view(toggleDeck(toggleDeck(none(), 'subjects'), 'colours')).promptCaption).toBe('Prompt · Subjects, Colours')
  })
  it('a deck unchecked and checked again moves to the end', () => {
    expect(view(toggleDeck(toggleDeck(initialSpinModel(), 'subjects'), 'subjects')).promptCaption).toBe('Prompt · Colours, Subjects')
  })
  it('the 3+ rule names the first two chosen', () => {
    let m = none()
    for (const s of ['find-the-lesson-in-the-wild', 'colours', 'subjects']) m = toggleDeck(m, s)
    expect(view(m).promptCaption).toBe('Prompt · Find the Lesson in the Wild, Colours and 1 more')
  })
})

describe('ruling 3: countdown format and rounding', () => {
  const NOW = new Date('2026-10-17T12:00:00Z')
  const left = (ms: number) => countdownLabel(new Date(NOW.getTime() + ms), NOW)

  it.each([
    [303_000, '5:03 left'], // minutes unpadded without hours
    [9_000, '0:09 left'],
    [60_000, '1:00 left'],
    [3_903_000, '1:05:03 left'], // minutes padded with hours
    [3_600_001, '1:00:01 left'],
    [36_000_000, '10:00:00 left'], // hours unpadded
  ])('%i ms left reads %s', (ms, label) => expect(left(ms)).toBe(label))

  it.each([
    [1, '0:01 left'],
    [999, '0:01 left'],
    [1_000, '0:01 left'],
    [1_001, '0:02 left'],
    [59_001, '1:00 left'],
    [2_536_001, '42:17 left'], // rounded up to the next second
  ])('%i ms left rounds up to the next second: %s', (ms, label) => expect(left(ms)).toBe(label))

  it("0 ms and less read Time's up", () => {
    expect(left(0)).toBe("Time's up")
    expect(left(-1)).toBe("Time's up")
  })
})

describe('ruling 4: Shoot this stays enabled after signed out and forbidden', () => {
  it.each(['unauthenticated', 'forbidden'] as const)('after %s the alert explains and a retry is allowed', (error) => {
    const v = view(saveFailed(startSave(landed(onlyRed())), error))
    expect(v.canShoot).toBe(true)
    expect(v.errorMessage).not.toBeNull()
  })
  it('invalid is still the only error that disables Shoot this (negative twin)', () => {
    expect(view(saveFailed(startSave(landed(onlyRed())), 'invalid')).canShoot).toBe(false)
  })
})

describe('ruling 5: block reasons have a precedence', () => {
  const twistOnWith = (...chosen: string[]) => {
    let m = onlyRed(true) // twist on, defaults reduced to Subjects + Modifiers
    for (const s of [...m.chosen]) if (!chosen.includes(s)) m = toggleDeck(m, s)
    for (const s of chosen) if (!m.chosen.includes(s)) m = toggleDeck(m, s)
    return m
  }
  it('twist on, no prompt deck and no twist deck: no prompt deck wins', () => {
    expect(view(twistOnWith()).blockReason).toBe('Choose at least one deck to spin.')
  })
  it('twist on, only a twist deck chosen: twist decks only add a twist', () => {
    expect(view(twistOnWith('modifiers')).blockReason).toBe('Twist decks only add a twist. Choose a prompt deck to spin.')
  })
  it('twist on, a prompt deck but no twist deck: the twist reason (negative twin)', () => {
    expect(view(twistOnWith('subjects')).blockReason).toBe('Choose a twist deck, or remove the twist.')
  })
  it('with no prompt deck, Spin is blocked and does nothing', () => {
    const m = twistOnWith()
    expect(view(m).canSpin).toBe(false)
    expect(spin(m, DECKS_LIST, opts())).toEqual(m)
  })
})

describe('ruling 7: the id exists only after landing', () => {
  it('is null during spinning (also for a new Spin after a landing) and set by settle', () => {
    const first = landed(onlyRed())
    const s = spin(first, DECKS_LIST, opts())
    expect(s.prompt.phase).toBe('spinning')
    expect(s.id).toBeNull()
    expect(view(s).canShoot).toBe(false)
    const l = settle(s)
    expect(l.id).not.toBeNull()
    expect(l.id).not.toBe(first.id)
  })
  it('with reduced motion the id is set at once, because the prompt lands at once', () => {
    expect(spin(onlyRed(), DECKS_LIST, calm).id).not.toBeNull()
  })
  it('newId is called at landing: not at spin time with motion, once at settle', () => {
    let calls = 0
    const o = opts({ newId: () => `00000000-0000-4000-8000-${String(++calls).padStart(12, '0')}` })
    const s = spin(onlyRed(), DECKS_LIST, o)
    expect(calls).toBe(0)
    settle(s)
    expect(calls).toBe(1)
  })
  it('a twist added after landing keeps the id (the draw is the same Spin)', () => {
    const l = landed(onlyRed())
    expect(settle(addTwist(l, DECKS_LIST, opts())).id).toBe(l.id)
  })
})

// --- S4 rework: nothing left (a chosen prompt deck with no Prompts) ------------------------------------------------------
describe('nothing left', () => {
  const NOTHING = 'No prompts left in these decks. Choose more decks.'
  const EMPTY = { slug: 'empty', title: 'Empty', kind: 'prompt', prompts: [] } as const satisfies TestDeck
  const WITH_EMPTY: readonly TestDeck[] = [...DECKS, EMPTY]
  const EMPTY_TWISTS = { slug: 'no-twists', title: 'No twists', kind: 'modifier', prompts: [] } as const satisfies TestDeck
  const viewE = (m: SpinModel, decks: readonly TestDeck[] = WITH_EMPTY) => spinView(m, decks)
  const emptyOnly = () => toggleDeck(choose(), 'empty')

  it('is not announced before a draw: Spin is allowed on a chosen deck with no Prompts (negative twin)', () => {
    expect(viewE(emptyOnly())).toMatchObject({ blockReason: null, canSpin: true })
  })

  it('a Spin that draws nothing sets the exact spec reason, blocks Spin and lands nothing', () => {
    const m = spin(emptyOnly(), WITH_EMPTY, calm)
    expect(viewE(m)).toMatchObject({ blockReason: NOTHING, canSpin: false, canShoot: false, announcement: '' })
    expect(m.prompt).toMatchObject({ phase: 'idle', drawn: null })
    expect(m.id).toBeNull()
  })

  it('also with motion allowed: no spinning phase for an empty draw', () => {
    const m = spin(emptyOnly(), WITH_EMPTY, opts())
    expect(m.prompt.phase).toBe('idle')
    expect(viewE(m).blockReason).toBe(NOTHING)
  })

  it('a twist that finds no twist Prompt is also nothing left, and the prompt does not land', () => {
    const decks: readonly TestDeck[] = [...DECKS, EMPTY_TWISTS]
    let m = addTwist(choose('subjects'), decks, calm)
    m = toggleDeck(m, 'no-twists')
    const s = spin(m, decks, calm)
    expect(spinView(s, decks).blockReason).toBe(NOTHING)
    expect(s.prompt.drawn).toBeNull()
  })

  it('toggling a deck clears it, and Spin works again once a deck with Prompts is chosen', () => {
    const stuck = spin(emptyOnly(), WITH_EMPTY, calm)
    const fixed = toggleDeck(stuck, 'subjects')
    expect(viewE(fixed)).toMatchObject({ blockReason: null, canSpin: true })
    expect(landed(fixed).prompt.drawn?.ref).toBe('subjects/red')
  })

  it('an unrelated Spin on decks with Prompts never sets it (negative twin)', () => {
    expect(landed(onlyRed()).nothingLeft).toBe(false)
  })

  it('the no-deck reasons still win over it', () => {
    expect(viewE(toggleDeck(spin(emptyOnly(), WITH_EMPTY, calm), 'empty')).blockReason).toBe('Choose at least one deck to spin.')
  })
})

// S6 (characterisation: passes on current code by design). An own deck with no prompts stays choosable in the model
// (the picker only disables it), so a chosen empty own deck must neither block Spin nor leak into the draw.
describe('S6: a chosen own deck with no prompts', () => {
  const EMPTY_OWN: TestDeck = { slug: '00000000-0000-4000-8000-0000000000e1', title: 'Empty one', kind: 'prompt', own: true, prompts: [] }
  const WITH_EMPTY: readonly TestDeck[] = [...DECKS_LIST, EMPTY_OWN]

  it('does not block Spin while another chosen deck has prompts', () => {
    const m = toggleDeck(choose('subjects', 'modifiers'), EMPTY_OWN.slug)
    expect(spinView(m, WITH_EMPTY).canSpin).toBe(true)
  })
  it('draws from the deck that has prompts', () => {
    const m = toggleDeck(choose('subjects', 'modifiers'), EMPTY_OWN.slug)
    const s = spin(m, WITH_EMPTY, calm)
    expect(s.prompt.drawn?.text).toBe('Something red')
  })
  it('alone, it is "nothing left", not a crash', () => {
    const m = toggleDeck(choose('modifiers'), EMPTY_OWN.slug)
    const s = spin(m, WITH_EMPTY, calm)
    expect(s.prompt.phase).toBe('idle')
  })
})
