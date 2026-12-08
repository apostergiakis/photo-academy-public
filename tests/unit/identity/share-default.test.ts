import { describe, expect, it } from 'vitest'
import {
  parseShareDefaultChoice,
  SHARE_DEFAULT_COPY,
  shareDefaultMessage,
  shareDefaultSubtitle,
  type ShareDefaultState,
} from '@/domains/identity'

// E2 design spec §5 (copy), §7 (pure functions). Key names of SHARE_DEFAULT_COPY are the spec's suggestions; the
// strings are fixed, so the copy test pins the set of values, not the key names.
// Red first: the exports are stubs that throw 'not implemented' (SHARE_DEFAULT_COPY is empty).

const OFF = 'Off: new shots stay private until you share them. Shots you already posted stay as they are.'
const ON = 'On: Share to Everyone starts on when you post to an assignment. Shots you already posted stay as they are.'
const UNKNOWN = 'Applies to new shots only. Shots you already posted stay as they are.'
const SAVING = 'Saving…'
const SAVED_ON = 'Saved. Sharing by default is on.'
const SAVED_OFF = 'Saved. Sharing by default is off.'
const SAVE_ERROR = "Couldn't save your sharing setting. Try again."
const OFFLINE = "You're offline, so your sharing setting wasn't saved. Try again when you're connected."
const LOAD_ERROR = "Couldn't load your sharing setting. Reload the page to try again."
const LABEL = 'Share assignment shots by default'
const HEADING = 'Sharing'

const idle: ShareDefaultState = { status: 'idle' }
const calm = { pending: false, offline: false, loadError: false }

describe('SHARE_DEFAULT_COPY', () => {
  it('holds every spec §5 Me string verbatim', () => {
    const values = Object.values(SHARE_DEFAULT_COPY)
    for (const s of [HEADING, LABEL, OFF, ON, UNKNOWN, SAVING, SAVED_ON, SAVED_OFF, SAVE_ERROR, OFFLINE, LOAD_ERROR]) {
      expect(values).toContain(s)
    }
  })

  it('uses no emoji, error codes or apology words', () => {
    expect(Object.values(SHARE_DEFAULT_COPY).length).toBeGreaterThan(0)
    for (const s of Object.values(SHARE_DEFAULT_COPY)) {
      expect(s).not.toMatch(/\p{Extended_Pictographic}/u)
      expect(s).not.toMatch(/42501|PGRST|sorry|oops|unfortunately/i)
    }
  })

  it('says in both states that shots already posted stay as they are (J4: the setting is not retroactive)', () => {
    for (const on of [true, false, null]) expect(shareDefaultSubtitle(on)).toContain('Shots you already posted stay as they are.')
  })
})

describe('parseShareDefaultChoice', () => {
  it.each([
    ['true', true],
    ['false', false],
  ])('%j parses to %s', (value, expected) => {
    expect(parseShareDefaultChoice(value)).toBe(expected)
  })

  // Probe what it wrongly accepts: boolean-ish spellings, real booleans, case and whitespace variants, non-strings.
  it.each([
    'on', 'off', '', '1', '0', 'TRUE', 'False', ' true', 'true ', 'yes', 'null', 'undefined', 'true,false', 'truefalse',
    true, false, 1, 0, null, undefined, {}, [], ['true'], new File(['true'], 'true.txt'),
  ])('%j is null (never coerced to a boolean)', (value) => {
    expect(parseShareDefaultChoice(value)).toBeNull()
  })

  it('is null for an oversized string', () => {
    expect(parseShareDefaultChoice('true'.repeat(10_000))).toBeNull()
  })
})

describe('shareDefaultSubtitle', () => {
  it.each([
    [false, OFF],
    [true, ON],
    [null, UNKNOWN],
  ])('for %s shows the spec line', (on, text) => {
    expect(shareDefaultSubtitle(on)).toBe(text)
  })

  it('names the state in words ("Off:" / "On:"), not by colour alone', () => {
    expect(shareDefaultSubtitle(false)).toMatch(/^Off:/)
    expect(shareDefaultSubtitle(true)).toMatch(/^On:/)
  })
})

describe('shareDefaultMessage', () => {
  it('is silent when idle', () => {
    expect(shareDefaultMessage(idle, calm)).toEqual({ status: null, alert: null })
  })

  it('shows Saving… as status while pending', () => {
    expect(shareDefaultMessage(idle, { ...calm, pending: true })).toEqual({ status: SAVING, alert: null })
  })

  it.each([
    [true, SAVED_ON],
    [false, SAVED_OFF],
  ])('shows the Saved line for on = %s as status', (on, text) => {
    expect(shareDefaultMessage({ status: 'saved', on }, calm)).toEqual({ status: text, alert: null })
  })

  it('shows the save error as an alert, never a status', () => {
    expect(shareDefaultMessage({ status: 'error' }, calm)).toEqual({ status: null, alert: SAVE_ERROR })
  })

  it('shows the offline alert when offline', () => {
    expect(shareDefaultMessage(idle, { ...calm, offline: true })).toEqual({ status: null, alert: OFFLINE })
  })

  it('shows the load-error alert when the setting could not be read', () => {
    expect(shareDefaultMessage(idle, { ...calm, loadError: true })).toEqual({ status: null, alert: LOAD_ERROR })
  })

  // Precedence (spec §7, as GearPicker): pending, then offline, then error, then saved, then load error.
  it('pending wins over offline, error, saved and load error', () => {
    expect(shareDefaultMessage({ status: 'error' }, { pending: true, offline: true, loadError: true })).toEqual({ status: SAVING, alert: null })
  })

  it('offline wins over error, saved and load error', () => {
    expect(shareDefaultMessage({ status: 'error' }, { pending: false, offline: true, loadError: true })).toEqual({ status: null, alert: OFFLINE })
    expect(shareDefaultMessage({ status: 'saved', on: true }, { pending: false, offline: true, loadError: false })).toEqual({ status: null, alert: OFFLINE })
  })

  it('error wins over load error', () => {
    expect(shareDefaultMessage({ status: 'error' }, { ...calm, loadError: true })).toEqual({ status: null, alert: SAVE_ERROR })
  })

  it('saved wins over load error', () => {
    expect(shareDefaultMessage({ status: 'saved', on: false }, { ...calm, loadError: true })).toEqual({ status: SAVED_OFF, alert: null })
  })

  it('never has text in both status and alert (only one live region speaks at a time)', () => {
    const states: ShareDefaultState[] = [idle, { status: 'saved', on: true }, { status: 'saved', on: false }, { status: 'error' }]
    for (const s of states) {
      for (const pending of [false, true]) for (const offline of [false, true]) for (const loadError of [false, true]) {
        const m = shareDefaultMessage(s, { pending, offline, loadError })
        expect(m.status !== null && m.alert !== null).toBe(false)
      }
    }
  })
})
