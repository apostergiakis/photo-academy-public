import { describe, expect, it } from 'vitest'
import { spinWhenLabel, toSpinDestination } from '@/domains/shots/domain/upload-sheet-model'

// S5 characterisation (passes on the existing code by design): the spin row to destination mapping and the day label
// in the sheet's options. Dates are by the calendar day in the given time zone.

const SPIN = '00000000-0000-4000-8000-0000000000a1'
const row: Parameters<typeof toSpinDestination>[0] = { id: SPIN, prompt_text: 'Something red', modifier_text: 'From a low angle', spun_at: '2026-10-12T10:00:00Z', timer_ends_at: '2026-10-12T10:30:00Z' }

describe('toSpinDestination', () => {
  it('maps a spins row to a spin destination keyed spin:<uuid>, with exactly these fields', () => {
    expect(toSpinDestination(row)).toEqual({
      kind: 'spin', slug: `spin:${SPIN}`, spinId: SPIN, title: 'Something red', twist: 'From a low angle',
      spunAt: '2026-10-12T10:00:00Z', timerEndsAt: '2026-10-12T10:30:00Z',
    })
  })
  it('keeps a missing twist and a missing timer as null, and ignores columns it does not know', () => {
    const d = toSpinDestination({ ...row, modifier_text: null, timer_ends_at: null, owner_id: 'someone', prompt_ref: 'subjects/red' } as Parameters<typeof toSpinDestination>[0])
    expect(d).toMatchObject({ twist: null, timerEndsAt: null })
    expect(Object.keys(d).sort()).toEqual(['kind', 'slug', 'spinId', 'spunAt', 'timerEndsAt', 'title', 'twist'])
  })
})

describe('spinWhenLabel', () => {
  const now = new Date('2026-10-17T12:00:00Z') // a Saturday
  const label = (at: string, tz = 'UTC', n = now) => spinWhenLabel(new Date(at), n, tz)

  it('says Today for the same calendar day, and for a future date (device clock skew)', () => {
    expect(label('2026-10-17T00:01:00Z')).toBe('Today')
    expect(label('2026-10-17T23:59:00Z')).toBe('Today')
    expect(label('2026-10-19T09:00:00Z')).toBe('Today')
  })
  it('says Yesterday for the previous calendar day, even a minute apart', () => {
    expect(label('2026-10-16T23:59:00Z', 'UTC', new Date('2026-10-17T00:01:00Z'))).toBe('Yesterday')
    expect(label('2026-10-16T01:00:00Z')).toBe('Yesterday')
  })
  it('names the weekday for 2 to 6 days back', () => {
    expect(label('2026-10-15T12:00:00Z')).toBe('Thursday')
    expect(label('2026-10-11T12:00:00Z')).toBe('Sunday')
  })
  it('gives the day and month from 7 days back, within the same year', () => {
    expect(label('2026-10-10T12:00:00Z')).toBe('10 October')
    expect(label('2026-01-05T12:00:00Z')).toBe('5 January')
  })
  it('adds the year for a spin from another year', () => {
    expect(label('2025-10-10T12:00:00Z')).toBe('10 October 2025')
    expect(label('2026-12-20T12:00:00Z', 'UTC', new Date('2027-01-02T12:00:00Z'))).toBe('20 December 2026')
  })
  it('counts days in the given time zone, not UTC', () => {
    const at = '2026-10-11T22:30:00Z' // 12 October 01:30 in Athens, 11 October in UTC
    const n = new Date('2026-10-12T10:00:00Z')
    expect(label(at, 'Europe/Athens', n)).toBe('Today')
    expect(label(at, 'UTC', n)).toBe('Yesterday')
  })
})
