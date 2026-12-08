import { describe, expect, it } from 'vitest'
import { outsideTime } from '@/domains/challenges/domain/timer'

// S5 / DL-0033: outsideTime({ takenAt, createdAt }, { spunAt, timerEndsAt }) is computed on read. t = takenAt ?? createdAt;
// a spin with no timer never flags; inside is spunAt <= t <= timerEndsAt (both bounds inclusive). Inputs are ISO strings
// (WallShot and the spins columns), compared as instants. Red first: the stub throws 'not implemented'.
const SPUN = '2026-10-17T10:00:00Z'
const ENDS = '2026-10-17T11:00:00Z'
const timed = { spunAt: SPUN, timerEndsAt: ENDS }
const shot = (takenAt: string | null, createdAt = '2026-10-17T10:30:00Z') => ({ takenAt, createdAt })

describe('outsideTime: a spin with a timer', () => {
  it('is false for a shot taken inside the window', () => expect(outsideTime(shot('2026-10-17T10:30:00Z'), timed)).toBe(false))
  it('is false exactly at spun_at (inclusive)', () => expect(outsideTime(shot(SPUN), timed)).toBe(false))
  it('is false exactly at timer_ends_at (inclusive)', () => expect(outsideTime(shot(ENDS), timed)).toBe(false))
  it('is true one second before the spin', () => expect(outsideTime(shot('2026-10-17T09:59:59Z'), timed)).toBe(true))
  it('is true one second after the timer ended', () => expect(outsideTime(shot('2026-10-17T11:00:01Z'), timed)).toBe(true))
  it('is true for a shot taken days before or after', () => {
    expect(outsideTime(shot('2026-10-10T10:30:00Z'), timed)).toBe(true)
    expect(outsideTime(shot('2026-10-24T10:30:00Z'), timed)).toBe(true)
  })
  it('compares instants, not strings: an offset time inside the window is inside', () => {
    expect(outsideTime(shot('2026-10-17T13:30:00+03:00'), timed)).toBe(false) // 10:30Z
    expect(outsideTime(shot('2026-10-17T10:30:00+03:00'), timed)).toBe(true) // 07:30Z
  })
  it('compares instants with fractional seconds', () => {
    expect(outsideTime(shot('2026-10-17T11:00:00.500Z'), timed)).toBe(true)
    expect(outsideTime(shot('2026-10-17T10:00:00.000Z'), timed)).toBe(false)
  })
})

describe('outsideTime: missing EXIF time falls back to created_at', () => {
  it('uses createdAt when takenAt is null: inside', () => expect(outsideTime(shot(null, '2026-10-17T10:30:00Z'), timed)).toBe(false))
  it('uses createdAt when takenAt is null: after the end', () => expect(outsideTime(shot(null, '2026-10-17T12:00:00Z'), timed)).toBe(true))
  it('uses createdAt when takenAt is null: before the spin', () => expect(outsideTime(shot(null, '2026-10-17T09:00:00Z'), timed)).toBe(true))
  it('prefers takenAt over createdAt when both exist (an old photo uploaded now is outside)', () => {
    expect(outsideTime(shot('2026-10-01T10:30:00Z', '2026-10-17T10:30:00Z'), timed)).toBe(true)
  })
  it('prefers takenAt over createdAt when both exist (taken inside, uploaded long after)', () => {
    expect(outsideTime(shot('2026-10-17T10:30:00Z', '2026-10-20T10:30:00Z'), timed)).toBe(false)
  })
})

describe('outsideTime: a spin with no timer never flags', () => {
  const untimed = { spunAt: SPUN, timerEndsAt: null }
  it.each([
    ['before the spin', '2026-10-01T00:00:00Z'],
    ['at the spin', SPUN],
    ['long after', '2027-01-01T00:00:00Z'],
  ])('is false for a shot taken %s', (_n, t) => expect(outsideTime(shot(t), untimed)).toBe(false))
  it('is false with takenAt null too', () => expect(outsideTime(shot(null, '2030-01-01T00:00:00Z'), untimed)).toBe(false))
})
