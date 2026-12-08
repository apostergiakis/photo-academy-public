import { describe, expect, it } from 'vitest'
import { APERTURE_STOPS, openingRadius, stopIndex } from '@/domains/learning/domain/aperture-dof'

const TABLE = [
  [3.5, 'f/3.5', 8, 24, 'Widest opening on the 16-50 kit zoom: the most light and the shallowest depth of field.'],
  [4, 'f/4', 7, 21, 'Wide opening: more light, a thin sharp zone and a soft background.'],
  [5.6, 'f/5.6', 5, 15, 'Fairly wide opening: the background is still soft, but less than at f/4.'],
  [8, 'f/8', 3.5, 10.5, 'Middle opening: less light, and the background sits between soft and sharp.'],
  [11, 'f/11', 2.5, 7.5, 'Narrow opening: less light, and more of the scene looks sharp.'],
  [16, 'f/16', 1.5, 5.5, 'Narrow opening: little light and deep depth of field, enough to keep a landscape sharp.'],
  [22, 'f/22', 0.5, 4, 'Narrowest opening: the least light and the deepest depth of field, but tiny openings soften detail.'],
] as const

describe('aperture-dof model: the seven stops in slider order', () => {
  it('has seven stops in order f/3.5 to f/22', () => {
    expect(APERTURE_STOPS.map((s) => s.f)).toEqual([3.5, 4, 5.6, 8, 11, 16, 22])
  })
  it.each(TABLE.map((r, i) => [i, ...r] as const))('stop %i (f/%s): label, blur, radius and explanation match the spec table', (i, f, label, blur, radius, explanation) => {
    expect(APERTURE_STOPS[i]).toMatchObject({ f, label, blur, radius, explanation })
  })
  it('blur and radius strictly decrease as the f-number grows', () => {
    for (let i = 1; i < APERTURE_STOPS.length; i++) {
      expect(APERTURE_STOPS[i]!.blur).toBeLessThan(APERTURE_STOPS[i - 1]!.blur)
      expect(APERTURE_STOPS[i]!.radius).toBeLessThan(APERTURE_STOPS[i - 1]!.radius)
    }
  })
  it('keeps blur within 0.5 to 8 and radius within 4 to 24 (bounded numbers reach the SVG)', () => {
    for (const s of APERTURE_STOPS) {
      expect(s.blur).toBeGreaterThanOrEqual(0.5)
      expect(s.blur).toBeLessThanOrEqual(8)
      expect(s.radius).toBeGreaterThanOrEqual(4)
      expect(s.radius).toBeLessThanOrEqual(24)
    }
  })
  it('gives each explanation as one sentence ending in a full stop, never calling the first step a whole stop', () => {
    for (const s of APERTURE_STOPS) {
      expect(s.explanation.endsWith('.')).toBe(true)
      expect(s.explanation).not.toMatch(/one stop/i)
      expect(s.explanation).not.toMatch(/F\d|\d+f\b/)
    }
  })
  it('radius of each stop is openingRadius of its f-number (demo and diagram share geometry)', () => {
    for (const s of APERTURE_STOPS) expect(s.radius).toBe(openingRadius(s.f))
  })
})

describe('aperture-dof model: stopIndex and stepping', () => {
  it('stopIndex finds each stop in slider order', () => {
    expect([3.5, 4, 5.6, 8, 11, 16, 22].map(stopIndex)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
  it('stepping index + 1 from f/5.6 shows f/8; index - 1 shows f/4 (a step changes the label)', () => {
    const i = stopIndex(5.6)
    expect(i).toBe(2)
    expect(APERTURE_STOPS[i + 1]?.label).toBe('f/8')
    expect(APERTURE_STOPS[i - 1]?.label).toBe('f/4')
  })
  it('has no stop before f/3.5 or after f/22 (the native input clamps; the model is never asked)', () => {
    expect(APERTURE_STOPS[-1]).toBeUndefined()
    expect(APERTURE_STOPS[7]).toBeUndefined()
  })
})

describe('openingRadius: proportional to 1/f, rounded to 0.5', () => {
  it.each([
    [3.5, 24],
    [2.8, 30],
    [8, 10.5],
    [16, 5.5],
    [22, 4],
  ])('f/%s has radius %s', (f, r) => {
    expect(openingRadius(f)).toBe(r)
  })
  it('gets smaller as the f-number grows', () => {
    expect(openingRadius(2.8)).toBeGreaterThan(openingRadius(8))
    expect(openingRadius(8)).toBeGreaterThan(openingRadius(16))
  })
})
