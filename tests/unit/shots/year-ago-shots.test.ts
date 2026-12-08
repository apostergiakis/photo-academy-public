import { describe, expect, it } from 'vitest'
import { YEAR_AGO_COPY, YEAR_AGO_LIMIT, reshootHref, yearAgoShots } from '@/domains/shots/domain/year-ago'
import type { ShotPair } from '@/domains/shots/domain/pairs'

// P4: which shots the card keeps. Window (UTC) for NOW = 2026-10-17 is [2025-10-10T00:00Z, 2025-10-25T00:00Z); the date last year is 17 Oct 2025.
const NOW = new Date('2026-10-17T15:30:00Z')
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const shot = (n: number, takenAt: string | null, createdAt = '2026-10-01T00:00:00Z') => ({ id: id(n), takenAt, createdAt })
const pair = (beforeN: number, afterN: number): ShotPair => ({
  id: `p-${beforeN}-${afterN}`,
  createdAt: '2026-10-02T00:00:00Z',
  before: { id: id(beforeN), takenAt: null, createdAt: '2025-10-17T00:00:00Z', thumbUrl: null },
  after: { id: id(afterN), takenAt: null, createdAt: '2026-10-01T00:00:00Z', thumbUrl: null },
})
const ids = (shots: { id: string }[]) => shots.map((s) => s.id)

describe('yearAgoShots: the window by taken_at ?? created_at', () => {
  it.each([
    ['day -7 at 00:00:00.000Z (first instant in)', '2025-10-10T00:00:00.000Z', true],
    ['day -7 at noon', '2025-10-10T12:00:00Z', true],
    ['day 0', '2025-10-17T08:00:00Z', true],
    ['day +7 at noon', '2025-10-24T12:00:00Z', true],
    ['day +7 at 23:59:59.999Z (last instant in)', '2025-10-24T23:59:59.999Z', true],
    ['day -8 at 23:59:59.999Z (just out)', '2025-10-09T23:59:59.999Z', false],
    ['day -8 at noon', '2025-10-09T12:00:00Z', false],
    ['day +8 at 00:00:00.000Z (just out)', '2025-10-25T00:00:00.000Z', false],
    ['day +8 at noon', '2025-10-25T12:00:00Z', false],
    ['today, not last year', '2026-10-17T08:00:00Z', false],
    ['two years ago', '2024-10-17T08:00:00Z', false],
  ])('taken_at on %s: kept is %s', (_name, takenAt, kept) => {
    expect(ids(yearAgoShots([shot(1, takenAt)], [], NOW))).toEqual(kept ? [id(1)] : [])
  })

  it('falls back to created_at when taken_at is null', () => {
    expect(ids(yearAgoShots([shot(1, null, '2025-10-17T08:00:00Z'), shot(2, null, '2025-10-25T00:00:00.000Z'), shot(3, null, '2025-10-10T00:00:00.000Z')], [], NOW)).sort()).toEqual([id(1), id(3)])
  })

  it('uses taken_at over created_at: taken last year but uploaded today is kept; uploaded last year but taken long ago is not', () => {
    expect(ids(yearAgoShots([shot(1, '2025-10-17T08:00:00Z', '2026-10-17T08:00:00Z')], [], NOW))).toEqual([id(1)])
    expect(ids(yearAgoShots([shot(2, '2024-03-01T08:00:00Z', '2025-10-17T08:00:00Z')], [], NOW))).toEqual([])
  })

  it('reads the window in UTC: 29 Feb 2028 looks at 21 Feb to 7 Mar 2027', () => {
    const leap = new Date('2028-02-29T09:00:00Z')
    const kept = ids(yearAgoShots([shot(1, '2027-02-21T00:00:00Z'), shot(2, '2027-03-07T23:00:00Z'), shot(3, '2027-02-20T23:59:59Z'), shot(4, '2027-03-08T00:00:00Z')], [], leap))
    expect(kept.sort()).toEqual([id(1), id(2)])
  })

  it('returns [] for no shots', () => {
    expect(yearAgoShots([], [], NOW)).toEqual([])
  })

  it('returns the shots it was given (extra fields survive) and does not mutate the input', () => {
    const input = [{ ...shot(1, '2025-10-17T08:00:00Z'), thumbUrl: 'https://r2.test/1', assignmentSlugs: ['c/a'] }]
    const copy = structuredClone(input)
    expect(yearAgoShots(input, [], NOW)).toEqual(copy)
    expect(input).toEqual(copy)
  })
})

describe('yearAgoShots: a shot already a "before" leaves the card (G6)', () => {
  const inWindow = [shot(1, '2025-10-16T08:00:00Z'), shot(2, '2025-10-17T08:00:00Z'), shot(3, '2025-10-18T08:00:00Z')]

  it('drops a shot that is the before of a pair', () => {
    expect(ids(yearAgoShots(inWindow, [pair(2, 90)], NOW)).sort()).toEqual([id(1), id(3)])
  })

  it('drops a shot that is the before of several pairs (G1)', () => {
    expect(ids(yearAgoShots(inWindow, [pair(2, 90), pair(2, 91)], NOW))).not.toContain(id(2))
  })

  it('keeps a shot that is only an "after": it can still be reshot', () => {
    expect(ids(yearAgoShots(inWindow, [pair(90, 2)], NOW))).toContain(id(2))
  })

  it('an empty card when every shot in the window is already a before', () => {
    expect(yearAgoShots(inWindow, [pair(1, 90), pair(2, 91), pair(3, 92)], NOW)).toEqual([])
  })

  it('a pair outside the window or about unknown shots changes nothing', () => {
    expect(ids(yearAgoShots(inWindow, [pair(80, 81)], NOW))).toHaveLength(3)
  })
})

describe('yearAgoShots: closest to the date last year first, ties newer first, at most 3', () => {
  it('owns the cap: 3', () => {
    expect(YEAR_AGO_LIMIT).toBe(3)
  })

  it('orders by whole UTC days from 17 Oct 2025, whatever the input order', () => {
    const a = shot(1, '2025-10-24T12:00:00Z') // +7
    const b = shot(2, '2025-10-17T23:00:00Z') // 0
    const c = shot(3, '2025-10-15T12:00:00Z') // -2
    expect(ids(yearAgoShots([a, b, c], [], NOW))).toEqual([id(2), id(3), id(1)])
    expect(ids(yearAgoShots([c, a, b], [], NOW))).toEqual([id(2), id(3), id(1)])
  })

  it('a shot taken late on the date counts as that day, not as a day away', () => {
    // 17 Oct 23:00Z is day 0; 16 Oct 23:00Z is day -1. Raw distance from 00:00Z would wrongly rank the 16th ahead of the 17th at 23:00.
    expect(ids(yearAgoShots([shot(1, '2025-10-16T23:00:00Z'), shot(2, '2025-10-17T23:00:00Z')], [], NOW))[0]).toBe(id(2))
  })

  it('ties on distance go to the newer shot (+2 before -2), and within one day to the later instant', () => {
    expect(ids(yearAgoShots([shot(1, '2025-10-15T12:00:00Z'), shot(2, '2025-10-19T12:00:00Z')], [], NOW))).toEqual([id(2), id(1)])
    expect(ids(yearAgoShots([shot(3, '2025-10-17T06:00:00Z'), shot(4, '2025-10-17T18:00:00Z')], [], NOW))).toEqual([id(4), id(3)])
  })

  it('keeps only the 3 nearest of many; the rest do not appear', () => {
    const many = [shot(1, '2025-10-10T12:00:00Z'), shot(2, '2025-10-24T12:00:00Z'), shot(3, '2025-10-16T12:00:00Z'), shot(4, '2025-10-17T12:00:00Z'), shot(5, '2025-10-19T12:00:00Z'), shot(6, '2025-10-12T12:00:00Z')]
    const out = ids(yearAgoShots(many, [], NOW))
    expect(out).toEqual([id(4), id(3), id(5)])
    expect(out).toHaveLength(YEAR_AGO_LIMIT)
  })

  it('applies G6 before the cap: a dropped "before" does not use up a place', () => {
    // Without shot 1 (day 0): 2 (-1), 3 (+1), 4 (-2), 5 (+2). Ties go newer first: 3 then 2, then 5 then 4. Cap 3 gives [3, 2, 5]; capping first would give only [3, 2].
    const many = [shot(1, '2025-10-17T12:00:00Z'), shot(2, '2025-10-16T12:00:00Z'), shot(3, '2025-10-18T12:00:00Z'), shot(4, '2025-10-15T12:00:00Z'), shot(5, '2025-10-19T12:00:00Z')]
    expect(ids(yearAgoShots(many, [pair(1, 90)], NOW))).toEqual([id(3), id(2), id(5)])
  })
})

describe('reshootHref and YEAR_AGO_COPY', () => {
  it('builds the relative sheet URL ?post&reshoot=<id>', () => {
    expect(reshootHref(id(1))).toBe(`?post&reshoot=${id(1)}`)
  })

  it('pins the card strings to design spec §5', () => {
    expect(YEAR_AGO_COPY.heading).toBe('A year ago')
    expect(YEAR_AGO_COPY.lead).toBe("Shots from around this date last year. Take one again and see what's changed.")
    expect(YEAR_AGO_COPY.listLabel).toBe('Shots from a year ago')
    expect(YEAR_AGO_COPY.reshoot).toBe('Reshoot')
    expect(YEAR_AGO_COPY.reshootName('Golden hour, 3 March 2025')).toBe('Reshoot Golden hour, 3 March 2025')
    expect(YEAR_AGO_COPY.reshootThis).toBe('Reshoot this shot')
  })

  it('obeys the copy rule: no countdown, no "don\'t miss", no streak or loss framing, no notification language', () => {
    const all = [YEAR_AGO_COPY.heading, YEAR_AGO_COPY.lead, YEAR_AGO_COPY.listLabel, YEAR_AGO_COPY.reshoot, YEAR_AGO_COPY.reshootThis].join(' ')
    expect(all.length).toBeGreaterThan(20)
    expect(all).not.toMatch(/don'?t (miss|lose|forget)|countdown|streak|days? (left|remaining|to go)|hurry|last chance|expire|reminder|notif|running out|only \d|\bmissed\b|\blost\b|\bnew\b/i)
  })
})
