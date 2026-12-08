import { describe, expect, it } from 'vitest'
import { orderPair } from '@/domains/shots/domain/pairs'

// P3 / G8: the server orders a pair by shotDate (taken_at ?? created_at), older first; no swap control.
// Ties are decided deterministically (decision recorded in the test-writer report): created_at, then id, ascending.
const shot = (id: string, createdAt: string, takenAt: string | null = null) => ({ id, createdAt, takenAt })

describe('orderPair: by shot date', () => {
  it('puts the older taken_at first, whichever way round the arguments come', () => {
    const old = shot('a', '2026-09-01T00:00:00Z', '2026-01-10T00:00:00Z')
    const recent = shot('b', '2026-02-01T00:00:00Z', '2026-03-10T00:00:00Z')
    expect(orderPair(old, recent)).toEqual({ before: old, after: recent })
    expect(orderPair(recent, old)).toEqual({ before: old, after: recent })
  })

  it('falls back to created_at when taken_at is null', () => {
    const old = shot('a', '2026-01-10T00:00:00Z')
    const recent = shot('b', '2026-03-10T00:00:00Z')
    expect(orderPair(recent, old)).toEqual({ before: old, after: recent })
  })

  it('uses taken_at over created_at: a shot uploaded late but taken early is the Before', () => {
    const takenEarly = shot('a', '2026-10-01T00:00:00Z', '2026-01-01T00:00:00Z')
    const uploadedMid = shot('b', '2026-05-01T00:00:00Z')
    expect(orderPair(uploadedMid, takenEarly)).toEqual({ before: takenEarly, after: uploadedMid })
  })

  it('compares a taken_at against a created_at fallback as instants, not as strings', () => {
    // 2026-03-03T01:00+02:00 is 2026-03-02T23:00Z: earlier than the other shot, though its string sorts later.
    const early = shot('a', '2026-12-01T00:00:00Z', '2026-03-03T01:00:00+02:00')
    const late = shot('b', '2026-03-02T23:30:00Z')
    expect(orderPair(late, early)).toEqual({ before: early, after: late })
  })
})

describe('orderPair: ties are deterministic', () => {
  it('same shot date: the older created_at is the Before', () => {
    const first = shot('z', '2026-03-01T08:00:00Z', '2026-03-03T10:00:00Z')
    const second = shot('a', '2026-03-01T09:00:00Z', '2026-03-03T10:00:00Z')
    expect(orderPair(first, second)).toEqual({ before: first, after: second })
    expect(orderPair(second, first)).toEqual({ before: first, after: second })
  })

  it('same shot date and created_at: the lower id is the Before', () => {
    const low = shot('1111', '2026-03-01T08:00:00Z')
    const high = shot('2222', '2026-03-01T08:00:00Z')
    expect(orderPair(high, low)).toEqual({ before: low, after: high })
    expect(orderPair(low, high)).toEqual({ before: low, after: high })
  })

  it('returns the very objects it was given, with extra fields intact', () => {
    const a = { ...shot('a', '2026-01-01T00:00:00Z'), thumbUrl: 'x' }
    const b = { ...shot('b', '2026-02-01T00:00:00Z'), thumbUrl: 'y' }
    const out = orderPair(b, a)
    expect(out.before).toBe(a)
    expect(out.after).toBe(b)
  })
})
