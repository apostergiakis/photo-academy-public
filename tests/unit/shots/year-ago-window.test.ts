import { describe, expect, it } from 'vitest'
import { yearAgoWindow } from '@/domains/shots/domain/year-ago'

// P4: "A year ago" is the UTC date range ±7 days around today's date last year. Assumed shape: { from, to } ISO strings, `from`
// inclusive (00:00:00.000Z of day -7), `to` EXCLUSIVE (00:00:00.000Z of day +8), so day +7 is included through 23:59:59.999Z.
const win = (iso: string) => yearAgoWindow(new Date(iso))

describe('yearAgoWindow: the date last year, plus and minus 7 days', () => {
  it('spans day -7 00:00Z (inclusive) to day +8 00:00Z (exclusive) around the same date last year', () => {
    expect(win('2026-10-17T15:30:00Z')).toEqual({ from: '2025-10-10T00:00:00.000Z', to: '2025-10-25T00:00:00.000Z' })
  })

  it.each(['2026-10-17T00:00:00.000Z', '2026-10-17T12:00:00Z', '2026-10-17T23:59:59.999Z'])('is the same for every instant of one UTC day (%s)', (iso) => {
    expect(win(iso)).toEqual({ from: '2025-10-10T00:00:00.000Z', to: '2025-10-25T00:00:00.000Z' })
  })

  it('reads the date in UTC, not the learner or server zone', () => {
    // 23:30 on 17 Oct at UTC-5 is already 18 Oct in UTC.
    expect(win('2026-10-17T23:30:00-05:00')).toEqual({ from: '2025-10-11T00:00:00.000Z', to: '2025-10-26T00:00:00.000Z' })
    // 01:00 on 17 Oct at UTC+2 is still 16 Oct in UTC.
    expect(win('2026-10-17T01:00:00+02:00')).toEqual({ from: '2025-10-09T00:00:00.000Z', to: '2025-10-24T00:00:00.000Z' })
  })

  it('maps 29 Feb to 28 Feb of the previous year (that date does not exist)', () => {
    expect(win('2028-02-29T09:00:00Z')).toEqual({ from: '2027-02-21T00:00:00.000Z', to: '2027-03-08T00:00:00.000Z' })
    expect(win('2024-02-29T09:00:00Z')).toEqual({ from: '2023-02-21T00:00:00.000Z', to: '2023-03-08T00:00:00.000Z' })
  })

  it('keeps 28 Feb on 28 Feb', () => {
    expect(win('2027-02-28T09:00:00Z')).toEqual({ from: '2026-02-21T00:00:00.000Z', to: '2026-03-08T00:00:00.000Z' })
  })

  it('counts the real days of a leap February when last year was a leap year', () => {
    // 28 Feb 2025 -> 28 Feb 2024; +8 days crosses 29 Feb: 29 Feb, 1 Mar ... 7 Mar.
    expect(win('2025-02-28T09:00:00Z')).toEqual({ from: '2024-02-21T00:00:00.000Z', to: '2024-03-07T00:00:00.000Z' })
    expect(win('2025-03-01T09:00:00Z')).toEqual({ from: '2024-02-23T00:00:00.000Z', to: '2024-03-09T00:00:00.000Z' })
  })

  it('crosses the year boundary in both directions', () => {
    expect(win('2026-01-03T09:00:00Z')).toEqual({ from: '2024-12-27T00:00:00.000Z', to: '2025-01-11T00:00:00.000Z' })
    expect(win('2026-12-30T09:00:00Z')).toEqual({ from: '2025-12-23T00:00:00.000Z', to: '2026-01-07T00:00:00.000Z' })
  })

  it('does not mutate the date it was given', () => {
    const now = new Date('2026-10-17T15:30:00Z')
    yearAgoWindow(now)
    expect(now.toISOString()).toBe('2026-10-17T15:30:00.000Z')
  })
})
