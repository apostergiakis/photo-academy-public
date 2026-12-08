import { describe, expect, it } from 'vitest'
import { endAnnouncement, timerEndsAt, timerState } from '@/domains/challenges/domain/timer'
import { TIMER_MAX_HOURS } from '@/domains/challenges/domain/limits'

// Red first: challenges/domain/timer.ts does not exist yet.
const HOUR = 3_600_000
const at = (iso: string) => new Date(iso)
const ATHENS = 'Europe/Athens'
const NEW_YORK = 'America/New_York'

describe('timerEndsAt: off, 15m, 1h', () => {
  const spun = at('2026-10-17T10:00:00Z')
  it('off has no end', () => expect(timerEndsAt(spun, 'off', ATHENS)).toBeNull())
  it('15m adds 15 minutes', () => expect(timerEndsAt(spun, '15m', ATHENS)).toEqual(at('2026-10-17T10:15:00Z')))
  it('1h adds one hour', () => expect(timerEndsAt(spun, '1h', ATHENS)).toEqual(at('2026-10-17T11:00:00Z')))
  it('15m and 1h do not depend on the time zone', () => {
    expect(timerEndsAt(spun, '1h', NEW_YORK)).toEqual(timerEndsAt(spun, '1h', ATHENS))
  })
  it('does not mutate the spun-at date', () => {
    timerEndsAt(spun, '1h', ATHENS)
    expect(spun).toEqual(at('2026-10-17T10:00:00Z'))
  })
})

describe('timerEndsAt: today is the next local midnight', () => {
  it('an ordinary day in Athens (EEST, UTC+3)', () => {
    expect(timerEndsAt(at('2026-10-17T10:00:00Z'), 'today', ATHENS)).toEqual(at('2026-10-17T21:00:00Z'))
  })

  it('uses the learner time zone, not UTC: 23:30Z is already tomorrow in Athens (winter, UTC+2)', () => {
    expect(timerEndsAt(at('2026-01-15T23:30:00Z'), 'today', ATHENS)).toEqual(at('2026-01-16T22:00:00Z'))
  })

  it('one millisecond before local midnight ends one millisecond later', () => {
    expect(timerEndsAt(at('2026-01-15T21:59:59.999Z'), 'today', ATHENS)).toEqual(at('2026-01-15T22:00:00Z'))
  })

  it('a spin at exactly local midnight gets the following midnight, 24 h later', () => {
    const spun = at('2026-01-14T22:00:00Z') // 00:00 on 15 Jan in Athens (UTC+2)
    expect(timerEndsAt(spun, 'today', ATHENS)).toEqual(at('2026-01-15T22:00:00Z'))
  })

  it.each([
    // [name, zone, spun at, expected end]
    ['Athens, fall-back day (25 h, 25 Oct 2026): spin after the shift', ATHENS, '2026-10-25T10:00:00Z', '2026-10-25T22:00:00Z'],
    ['Athens, the evening before the fall-back day', ATHENS, '2026-10-24T19:00:00Z', '2026-10-24T21:00:00Z'],
    ['Athens, spring-forward day (23 h, 29 Mar 2026): spin after the shift', ATHENS, '2026-03-29T09:00:00Z', '2026-03-29T21:00:00Z'],
    ['Athens, the evening before spring-forward', ATHENS, '2026-03-28T20:00:00Z', '2026-03-28T22:00:00Z'],
    ['Athens, spring-forward day, spin 00:30 local (22.5 h to the 23 h day end)', ATHENS, '2026-03-28T22:30:00Z', '2026-03-29T21:00:00Z'],
    ['New York, spring-forward day (8 Mar 2026), spin 00:30 EST', NEW_YORK, '2026-03-08T05:30:00Z', '2026-03-09T04:00:00Z'],
    ['New York, fall-back day (1 Nov 2026), spin 12:00 EST', NEW_YORK, '2026-11-01T17:00:00Z', '2026-11-02T05:00:00Z'],
  ])('%s', (_name, zone, spun, end) => {
    expect(timerEndsAt(at(spun), 'today', zone)).toEqual(at(end))
  })

  it.each([
    // The calendar day is 25 h long: midnight-to-midnight exceeds the DB's 24 h CHECK, so the end must be capped.
    ['Athens, 00:30 local on the 25 h day', ATHENS, '2026-10-24T21:30:00Z'],
    ['Athens, exactly 00:00 local on the 25 h day', ATHENS, '2026-10-24T21:00:00Z'],
    ['New York, exactly 00:00 local on the 25 h day', NEW_YORK, '2026-11-01T04:00:00Z'],
  ])('%s: the end is after the spin and never more than %i h away', (_name, zone, spun) => {
    const spunAt = at(spun)
    const end = timerEndsAt(spunAt, 'today', zone)
    expect(end).not.toBeNull()
    expect(end!.getTime()).toBeGreaterThan(spunAt.getTime())
    expect(end!.getTime() - spunAt.getTime()).toBeLessThanOrEqual(TIMER_MAX_HOURS * HOUR)
  })

  it('every spin across a 3-day window over each DST change ends within (0, 24 h], in 15 minute steps', () => {
    const starts = [['2026-10-24T00:00:00Z', ATHENS], ['2026-03-28T00:00:00Z', ATHENS], ['2026-03-07T00:00:00Z', NEW_YORK], ['2026-10-31T00:00:00Z', NEW_YORK]] as const
    for (const [from, zone] of starts) {
      for (let t = at(from).getTime(); t < at(from).getTime() + 72 * HOUR; t += 15 * 60_000) {
        const end = timerEndsAt(new Date(t), 'today', zone)!
        expect(end.getTime() - t).toBeGreaterThan(0)
        expect(end.getTime() - t).toBeLessThanOrEqual(TIMER_MAX_HOURS * HOUR)
      }
    }
  })
})

describe('timerState', () => {
  const now = at('2026-10-17T10:00:00Z')
  it('none without an end', () => expect(timerState(null, now)).toEqual({ kind: 'none' }))
  it('running with the milliseconds left', () => {
    expect(timerState(at('2026-10-17T10:15:00Z'), now)).toEqual({ kind: 'running', msLeft: 15 * 60_000 })
  })
  it('running one millisecond before the end', () => {
    expect(timerState(at('2026-10-17T10:00:00.001Z'), now)).toEqual({ kind: 'running', msLeft: 1 })
  })
  it('ended exactly at the end', () => expect(timerState(now, now)).toEqual({ kind: 'ended' }))
  it('ended after the end', () => expect(timerState(at('2026-10-17T09:59:59Z'), now)).toEqual({ kind: 'ended' }))
})

// S4 rework: one polite status region per page. The decision to announce is made from client time at mount, never
// from a server-rendered state (a timer already ended when the page loads must stay silent).
describe('endAnnouncement', () => {
  const running = { kind: 'running', msLeft: 5000 } as const
  const ended = { kind: 'ended' } as const

  it("announces \"Time's up.\" once a timer that was running at mount has ended, in the region that announces", () => {
    expect(endAnnouncement(true, ended, true)).toBe("Time's up.")
  })

  it('stays silent while the timer is running', () => {
    expect(endAnnouncement(true, running, true)).toBeNull()
  })

  it('stays silent when the timer had already ended at mount (the page loaded with Time\'s up)', () => {
    expect(endAnnouncement(false, ended, true)).toBeNull()
  })

  it('stays silent when this readout does not own the status region (the pinned card on /spin)', () => {
    expect(endAnnouncement(true, ended, false)).toBeNull()
    expect(endAnnouncement(false, ended, false)).toBeNull()
  })

  it('stays silent for an untimed spin', () => {
    expect(endAnnouncement(false, { kind: 'none' }, true)).toBeNull()
    expect(endAnnouncement(true, { kind: 'none' }, true)).toBeNull()
  })

  it('is decided by its arguments alone: the same inputs give the same answer', () => {
    expect(endAnnouncement(true, ended, true)).toBe(endAnnouncement(true, ended, true))
  })
})
