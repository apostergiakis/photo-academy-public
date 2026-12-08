import { describe, expect, it } from 'vitest'
import { rhythm } from '@/domains/shots/domain/rhythm'

// P5 / DL-0025: rhythm over rolling 7-day windows ending at `now`, by created_at (ISO strings from the server).
// Conventions pinned here (the implementer follows them):
//  - Window k (0 = newest) covers (now - 7(k+1) days, now - 7k days]: lower edge exclusive, upper inclusive.
//    So a Shot exactly 7, 14 or 21 days old sits in the OLDER window (1, 2, 3); exactly 28 days old is outside.
//  - `weeks` is oldest first: weeks[3] is window 0, weeks[0] is window 3.
//  - A timestamp after `now` (clock skew) counts in the newest window; it is never dropped.
//  - An unparseable string is ignored.
const NOW = new Date('2026-10-17T12:00:00.000Z')
const DAY = 86_400_000
/** ISO string `ms` milliseconds before NOW. */
const before = (ms: number) => new Date(NOW.getTime() - ms).toISOString()
const days = (n: number, plusMs = 0) => before(n * DAY - plusMs)
const T = true
const F = false

describe('rhythm: windows, oldest first', () => {
  it('no Shots: four empty weeks, count 0', () => {
    expect(rhythm([], NOW)).toEqual({ weeks: [F, F, F, F], count: 0 })
  })

  it.each([
    [[1], [F, F, F, T], 1],
    [[1, 8], [F, F, T, T], 2],
    [[1, 8, 15], [F, T, T, T], 3],
    [[1, 8, 15, 22], [T, T, T, T], 4],
  ] as const)('Shots %j days old fill weeks %j, count %i', (ages, weeks, count) => {
    expect(rhythm(ages.map((a) => days(a)), NOW)).toEqual({ weeks, count })
  })

  it('a gap week stays empty: windows 0 and 2 filled, 1 and 3 not', () => {
    expect(rhythm([days(2), days(16)], NOW)).toEqual({ weeks: [F, T, F, T], count: 2 })
  })

  it('several Shots in one window count that window once', () => {
    expect(rhythm([days(1), days(2), days(3), before(5 * DAY + 1)], NOW)).toEqual({ weeks: [F, F, F, T], count: 1 })
  })

  it('input order does not matter', () => {
    expect(rhythm([days(22), days(1), days(15), days(8)], NOW)).toEqual({ weeks: [T, T, T, T], count: 4 })
  })
})

describe('rhythm: window edges', () => {
  it('a Shot created exactly now is in the newest window', () => {
    expect(rhythm([NOW.toISOString()], NOW).weeks).toEqual([F, F, F, T])
  })

  it.each([
    ['7 days minus 1 ms', days(7, 1), [F, F, F, T]],
    ['exactly 7 days', days(7), [F, F, T, F]],
    ['7 days plus 1 ms', days(7, -1), [F, F, T, F]],
    ['14 days minus 1 ms', days(14, 1), [F, F, T, F]],
    ['exactly 14 days', days(14), [F, T, F, F]],
    ['14 days plus 1 ms', days(14, -1), [F, T, F, F]],
    ['21 days minus 1 ms', days(21, 1), [F, T, F, F]],
    ['exactly 21 days', days(21), [T, F, F, F]],
    ['21 days plus 1 ms', days(21, -1), [T, F, F, F]],
    ['28 days minus 1 ms (oldest edge, inside)', days(28, 1), [T, F, F, F]],
  ] as const)('a Shot %s old', (_label, createdAt, weeks) => {
    expect(rhythm([createdAt], NOW).weeks).toEqual(weeks)
  })
})

describe('rhythm: what is ignored or tolerated', () => {
  it('a Shot exactly 28 days old is outside every window', () => {
    expect(rhythm([days(28)], NOW)).toEqual({ weeks: [F, F, F, F], count: 0 })
  })

  it('Shots older than 28 days are ignored, and do not change newer windows', () => {
    expect(rhythm([days(29), days(60), days(400)], NOW)).toEqual({ weeks: [F, F, F, F], count: 0 })
    expect(rhythm([days(29), days(3)], NOW)).toEqual({ weeks: [F, F, F, T], count: 1 })
  })

  it('a timestamp in the future (clock skew) counts in the newest window', () => {
    expect(rhythm([new Date(NOW.getTime() + 5 * 60_000).toISOString()], NOW)).toEqual({ weeks: [F, F, F, T], count: 1 })
  })

  it('an unparseable timestamp is ignored, not counted and not thrown', () => {
    expect(rhythm(['not a date', ''], NOW)).toEqual({ weeks: [F, F, F, F], count: 0 })
  })

  it('count always equals the number of filled weeks', () => {
    for (const ages of [[], [1], [1, 9], [3, 10, 17], [1, 8, 15, 22, 40]]) {
      const r = rhythm(ages.map((a) => days(a)), NOW)
      expect(r.count).toBe(r.weeks.filter(Boolean).length)
    }
  })

  it('does not mutate its input', () => {
    const input = [days(22), days(1)]
    const copy = [...input]
    rhythm(input, NOW)
    expect(input).toEqual(copy)
  })
})
