import { describe, expect, it } from 'vitest'
import { cardReducer, initialCardState, type CardEvent, type CardState } from '@/domains/challenges/domain/golden-hour-model'

// Red first: cardReducer and initialCardState are throwing stubs. They pin the GoldenHourCard interaction state machine
// as a pure reducer. Contract pinned here (the implementer may add fields, not rename these):
//   CardState  { saved: string | null; session: string | null; exact: {lat, lon} | null; panel: boolean | null;
//                pending: 'locating' | 'saving' | 'clearing' | null; requestId: number;
//                notice: 'denied' | 'unavailable' | null; alert: 'saved' | 'cleared' | 'error' | 'offline' | null }
//   events     { type: 'exactRequested' } -> { type: 'exactResult', requestId, result: {status:'ok', lat, lon} | {status:'denied'|'unavailable'} }
//              { type: 'exactStopped' } | { type: 'zonePicked', zone }
//              { type: 'saveStarted' } | { type: 'saveDone', requestId, zone } | { type: 'saveFailed', requestId, online }
//              { type: 'clearStarted' } | { type: 'clearDone', requestId } | { type: 'clearFailed', requestId, online }
//              { type: 'panelToggled', open: boolean }
//   A *Started / exactRequested event bumps requestId and the later result event carries the id it was started with
//   (read it from the state after the start event). zonePicked bumps requestId too. 'saved' in alert is never set here:
//   success has no alert, so alert stays null.
const run = (events: CardEvent[], from: CardState = initialCardState) => events.reduce(cardReducer, from)
const ok = { status: 'ok', lat: 38, lon: 23.7 } as const

describe('cardReducer: initial state', () => {
  it('has no pick, no exact location, nothing pending, no notice and no alert', () => {
    expect(initialCardState).toMatchObject({ session: null, exact: null, panel: null, pending: null, notice: null, alert: null })
  })
})

describe('cardReducer: exact location', () => {
  it('exactRequested sets locating and clears any alert; a matching result applies the rounded pair', () => {
    const asking = run([{ type: 'exactRequested' }])
    expect(asking.pending).toBe('locating')
    const done = cardReducer(asking, { type: 'exactResult', requestId: asking.requestId, result: ok })
    expect(done.pending).toBeNull()
    expect(done.exact).toEqual({ lat: 38, lon: 23.7 })
    expect(done.notice).toBeNull()
  })

  it('negative: a zone pick while locating makes the late result ignored (latest wins)', () => {
    const asking = run([{ type: 'exactRequested' }])
    const picked = cardReducer(asking, { type: 'zonePicked', zone: 'Asia/Tokyo' })
    expect(picked.pending).toBeNull()
    const late = cardReducer(picked, { type: 'exactResult', requestId: asking.requestId, result: ok })
    expect(late.exact).toBeNull()
    expect(late.session).toBe('Asia/Tokyo')
    expect(late.notice).toBeNull()
  })

  it('negative: a save or clear started while locating also supersedes the late result', () => {
    for (const start of ['saveStarted', 'clearStarted'] as const) {
      const asking = run([{ type: 'exactRequested' }])
      const later = cardReducer(asking, { type: start })
      expect(later.requestId).not.toBe(asking.requestId)
      expect(cardReducer(later, { type: 'exactResult', requestId: asking.requestId, result: ok }).exact).toBeNull()
    }
  })

  it('stop exact drops the pair and leaves the session pick alone', () => {
    const exact = run([{ type: 'zonePicked', zone: 'Asia/Tokyo' }, { type: 'exactRequested' }])
    const on = cardReducer(exact, { type: 'exactResult', requestId: exact.requestId, result: ok })
    expect(on.exact).not.toBeNull()
    const off = cardReducer(on, { type: 'exactStopped' })
    expect(off.exact).toBeNull()
    expect(off.session).toBe('Asia/Tokyo')
  })

  it('negative: stopping when there is no exact location changes nothing', () => {
    expect(cardReducer(initialCardState, { type: 'exactStopped' })).toEqual(initialCardState)
  })

  it.each(['denied', 'unavailable'] as const)('%s keeps the zone result, sets the notice and no exact pair', (status) => {
    const base = run([{ type: 'zonePicked', zone: 'Asia/Tokyo' }, { type: 'exactRequested' }])
    const s = cardReducer(base, { type: 'exactResult', requestId: base.requestId, result: { status } })
    expect(s).toMatchObject({ session: 'Asia/Tokyo', exact: null, pending: null, notice: status })
  })

  it('negative: a stale denied result sets no notice', () => {
    const asking = run([{ type: 'exactRequested' }])
    const picked = cardReducer(asking, { type: 'zonePicked', zone: 'Asia/Tokyo' })
    expect(cardReducer(picked, { type: 'exactResult', requestId: asking.requestId, result: { status: 'denied' } }).notice).toBeNull()
  })
})

describe('cardReducer: zone pick', () => {
  it('sets the session pick, opens the panel, drops exact and clears any alert', () => {
    const failed = run([{ type: 'saveStarted' }])
    const withAlert = cardReducer(failed, { type: 'saveFailed', requestId: failed.requestId, online: true })
    expect(withAlert.alert).toBe('error')
    const s = cardReducer(withAlert, { type: 'zonePicked', zone: 'Asia/Tokyo' })
    expect(s).toMatchObject({ session: 'Asia/Tokyo', exact: null, panel: true, alert: null })
  })

  it('negative: picking a zone does not save it or change the saved zone', () => {
    const s = run([{ type: 'zonePicked', zone: 'Asia/Tokyo' }], { ...initialCardState, saved: 'Europe/Athens' })
    expect(s.saved).toBe('Europe/Athens')
    expect(s.pending).toBeNull()
  })
})

describe('cardReducer: save', () => {
  it('saveStarted sets saving; success clears the session pick and sets the saved zone', () => {
    const picked = run([{ type: 'zonePicked', zone: 'Asia/Tokyo' }, { type: 'saveStarted' }])
    expect(picked.pending).toBe('saving')
    const s = cardReducer(picked, { type: 'saveDone', requestId: picked.requestId, zone: 'Asia/Tokyo' })
    expect(s).toMatchObject({ saved: 'Asia/Tokyo', session: null, pending: null, alert: null })
  })

  it('negative: if another zone was picked while the save was in flight, that newer pick is kept', () => {
    const saving = run([{ type: 'zonePicked', zone: 'Asia/Tokyo' }, { type: 'saveStarted' }])
    const repicked = cardReducer(saving, { type: 'zonePicked', zone: 'Europe/Athens' })
    const s = cardReducer(repicked, { type: 'saveDone', requestId: saving.requestId, zone: 'Asia/Tokyo' })
    expect(s.saved).toBe('Asia/Tokyo')
    expect(s.session).toBe('Europe/Athens')
  })

  it('failure online sets the error alert and keeps the pick and saved zone', () => {
    const saving = run([{ type: 'zonePicked', zone: 'Asia/Tokyo' }, { type: 'saveStarted' }])
    const s = cardReducer(saving, { type: 'saveFailed', requestId: saving.requestId, online: true })
    expect(s).toMatchObject({ alert: 'error', pending: null, session: 'Asia/Tokyo', saved: null })
  })

  it('failure offline sets the offline alert, not the error alert', () => {
    const saving = run([{ type: 'zonePicked', zone: 'Asia/Tokyo' }, { type: 'saveStarted' }])
    const s = cardReducer(saving, { type: 'saveFailed', requestId: saving.requestId, online: false })
    expect(s).toMatchObject({ alert: 'offline', pending: null, session: 'Asia/Tokyo' })
  })
})

describe('cardReducer: clear', () => {
  const homed: CardState = { ...initialCardState, saved: 'Europe/Athens', session: 'Asia/Tokyo' }

  it('success empties saved, session pick and exact, and ends clearing', () => {
    const clearing = run([{ type: 'clearStarted' }], { ...homed, exact: { lat: 1, lon: 2 } })
    expect(clearing.pending).toBe('clearing')
    const s = cardReducer(clearing, { type: 'clearDone', requestId: clearing.requestId })
    expect(s).toMatchObject({ saved: null, session: null, exact: null, pending: null, alert: null })
  })

  it('negative: a stale clearDone empties saved but keeps a zone picked after the clear started, and exact stays null', () => {
    const clearing = run([{ type: 'clearStarted' }], { ...homed, exact: { lat: 1, lon: 2 } })
    const repicked = cardReducer(clearing, { type: 'zonePicked', zone: 'Europe/Paris' })
    expect(repicked.exact).toBeNull()
    const s = cardReducer(repicked, { type: 'clearDone', requestId: clearing.requestId })
    expect(s.saved).toBeNull()
    expect(s.session).toBe('Europe/Paris')
    expect(s.exact).toBeNull()
  })

  it('negative: failure online keeps the saved zone and sets the error alert', () => {
    const clearing = run([{ type: 'clearStarted' }], homed)
    const s = cardReducer(clearing, { type: 'clearFailed', requestId: clearing.requestId, online: true })
    expect(s).toMatchObject({ saved: 'Europe/Athens', alert: 'error', pending: null })
  })

  it('negative: failure offline keeps the saved zone and sets the offline alert', () => {
    const clearing = run([{ type: 'clearStarted' }], homed)
    const s = cardReducer(clearing, { type: 'clearFailed', requestId: clearing.requestId, online: false })
    expect(s).toMatchObject({ saved: 'Europe/Athens', alert: 'offline', pending: null })
  })
})

describe('cardReducer: pending after a terminal event', () => {
  // The card's busy guard stops overlapping actions, so every terminal event for the current request ends pending.
  const homed: CardState = { ...initialCardState, saved: 'Europe/Athens', session: 'Asia/Tokyo' }
  const saving = run([{ type: 'saveStarted' }], homed)
  const clearing = run([{ type: 'clearStarted' }], homed)

  it.each([
    ['saveDone', saving, { type: 'saveDone', requestId: saving.requestId, zone: 'Asia/Tokyo' }],
    ['saveFailed', saving, { type: 'saveFailed', requestId: saving.requestId, online: true }],
    ['clearDone', clearing, { type: 'clearDone', requestId: clearing.requestId }],
    ['clearFailed', clearing, { type: 'clearFailed', requestId: clearing.requestId, online: false }],
  ] as [string, CardState, CardEvent][])('%s leaves nothing pending', (_name, from, event) => {
    expect(from.pending).not.toBeNull()
    expect(cardReducer(from, event).pending).toBeNull()
  })
})

describe('cardReducer: panel and purity', () => {
  it('panelToggled sets the panel open flag', () => {
    expect(cardReducer(initialCardState, { type: 'panelToggled', open: true }).panel).toBe(true)
    expect(cardReducer({ ...initialCardState, panel: true }, { type: 'panelToggled', open: false }).panel).toBe(false)
  })

  it('does not mutate the state it is given', () => {
    const frozen = Object.freeze({ ...initialCardState })
    expect(() => cardReducer(frozen, { type: 'zonePicked', zone: 'Asia/Tokyo' })).not.toThrow()
  })
})
