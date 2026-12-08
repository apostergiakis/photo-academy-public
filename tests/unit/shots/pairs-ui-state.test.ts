import { describe, expect, it } from 'vitest'
import { afterUnpair, pairMessage, PAIRS_COPY as COPY, pickEmptyView, pickGridView, pickSubmitGuard, unpairRowView, type PairViewState } from '@/domains/shots/domain/pairs'

const err = (code: 'invalid' | 'not_found' | 'unauthenticated' | 'already_paired' | 'failed'): PairViewState => ({ status: 'error', code, message: 'ignored' })
const idle: PairViewState = { status: 'idle' }

describe('pickGridView (pick-mode grid: what the learner sees)', () => {
  const base = { state: idle, pending: false, offline: false }
  it('idle and online: no alert, no focus, not busy, choices enabled, empty status', () => {
    expect(pickGridView(base)).toEqual({ message: null, link: null, offline: false, focusAlert: false, status: '', busy: false, disabled: false })
  })
  it('a failure shows its message and link and takes focus', () => {
    const v = pickGridView({ ...base, state: err('already_paired') })
    expect(v).toMatchObject({ message: pairMessage('already_paired'), link: null, offline: false, focusAlert: true })
    expect(pickGridView({ ...base, state: err('not_found') }).link).toEqual({ label: expect.any(String), href: '/shots' })
    expect(pickGridView({ ...base, state: err('unauthenticated') }).link?.href).toBe('/login')
  })
  it('a pending request masks the previous error: no alert, no focus, busy, choices disabled, status Pairing…', () => {
    expect(pickGridView({ ...base, state: err('failed'), pending: true })).toEqual({ message: null, link: null, offline: false, focusAlert: false, status: COPY.pairing, busy: true, disabled: true })
  })
  it('a pending request after a success is busy and disabled too', () => {
    expect(pickGridView({ ...base, state: { status: 'done' }, pending: true })).toMatchObject({ busy: true, disabled: true, status: COPY.pairing, message: null })
  })
  it('offline shows the offline alert with the offline icon and takes focus; it wins over a stored error', () => {
    expect(pickGridView({ ...base, offline: true })).toMatchObject({ message: COPY.pairOffline, link: null, offline: true, focusAlert: true, busy: false, disabled: false, status: '' })
    expect(pickGridView({ ...base, offline: true, state: err('failed') })).toMatchObject({ message: COPY.pairOffline, offline: true })
  })
  it('online with an error is not flagged offline (error icon)', () => {
    expect(pickGridView({ ...base, state: err('failed') }).offline).toBe(false)
  })
})

describe('pickSubmitGuard (onSubmit of every Pair with… and Unpair form)', () => {
  it('online submits and clears any earlier offline alert', () => {
    expect(pickSubmitGuard(true)).toEqual({ action: 'submit', offline: false })
  })
  it('offline blocks the submit and shows the offline alert', () => {
    expect(pickSubmitGuard(false)).toEqual({ action: 'block-offline', offline: true })
  })
})

describe('unpairRowView (Unpair button)', () => {
  const label = 'Unpair Before, 3 Mar 2026'
  it('idle: visible text Unpair, accessible name names the partner shot (contains the visible text)', () => {
    const v = unpairRowView({ pending: false, label })
    expect(v).toEqual({ ariaLabel: label, text: COPY.unpair })
    expect(v.ariaLabel).toContain(v.text)
  })
  it('pending: visible text Unpairing… and no aria-label override, so the accessible name is the visible text (WCAG 2.5.3)', () => {
    const v = unpairRowView({ pending: true, label })
    expect(v.text).toBe(COPY.unpairing)
    expect(v.ariaLabel === undefined || v.ariaLabel.includes(v.text)).toBe(true)
    expect(v.ariaLabel).toBeUndefined()
  })
})

describe('afterUnpair (lightbox Before and after section)', () => {
  it('done: status Unpaired and focus moves to Pair with… because the row is gone', () => {
    expect(afterUnpair({ status: 'done' })).toEqual({ status: COPY.unpaired, focus: 'pair-with' })
  })
  it('idle and error: no status text and focus stays where it is', () => {
    expect(afterUnpair(idle)).toEqual({ status: '', focus: null })
    expect(afterUnpair(err('failed'))).toEqual({ status: '', focus: null })
  })
})

describe('pickEmptyView (pick mode under the filter form)', () => {
  it('a known total of 0 or 1 says you need one more shot', () => {
    expect(pickEmptyView({ totalKnown: true, total: 1, choices: 0 })).toBe('need-one-more')
    expect(pickEmptyView({ totalKnown: true, total: 0, choices: 0 })).toBe('need-one-more')
  })
  it('a known total of 2 or more with no filter match is the no-match block, with matches the grid', () => {
    expect(pickEmptyView({ totalKnown: true, total: 5, choices: 0 })).toBe('no-match')
    expect(pickEmptyView({ totalKnown: true, total: 5, choices: 3 })).toBe('choices')
  })
  it('an unknown total (count failed, total is the filtered length) never claims you need one more shot', () => {
    expect(pickEmptyView({ totalKnown: false, total: 1, choices: 0 })).toBe('no-match')
    expect(pickEmptyView({ totalKnown: false, total: 0, choices: 0 })).toBe('no-match')
    expect(pickEmptyView({ totalKnown: false, total: 1, choices: 1 })).toBe('choices')
  })
})
