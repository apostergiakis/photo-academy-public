import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { sunDay, type SunDay } from '@/domains/challenges/domain/sun'

// Red first: challenges/domain/sun.ts does not exist yet. Contract: docs side-session s9-contract.md (sunDay, SunDay).
// Reference rows are USNO's published values (aa.usno.navy.mil/api/rstt/oneday, fetched 2026-10-17), local times,
// tolerance +-2 min. Civil twilight is the -6 degree line, so it is the blue-morning start and the blue-evening end.
// Accuracy note for the implementer: a single-noon SunCalc-style calculation misses these by up to 3 min (Tromso,
// Reykjavik); the NOAA formulas with the declination and equation of time re-evaluated at each event pass within 1 min.
const MIN = 60_000
const TOLERANCE = 2 * MIN

type Place = { name: string; lat: number; lon: number }
const ATHENS: Place = { name: 'Athens', lat: 37.98, lon: 23.72 }
const TROMSO: Place = { name: 'Tromso', lat: 69.65, lon: 18.96 }
const REYKJAVIK: Place = { name: 'Reykjavik', lat: 64.15, lon: -21.94 }

/** The instant of a local wall-clock time on a civil date, given the zone's UTC offset in hours. */
const local = (date: string, hhmm: string, offset: number) => Date.parse(`${date}T${hhmm}:00Z`) - offset * 60 * MIN
const civil = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return { year: year!, month: month!, day: day! }
}
const near = (actual: Date | null, expected: number) => {
  expect(actual).not.toBeNull()
  expect(Math.abs((actual as Date).getTime() - expected)).toBeLessThanOrEqual(TOLERANCE)
}
const t = (d: Date | null) => (d as Date).getTime()

describe.each([
  // [place, date, offset, civil begin, sunrise, sunset, civil end]
  [ATHENS, '2026-06-21', 3, '05:31', '06:03', '20:51', '21:22'],
  [ATHENS, '2026-12-21', 2, '07:08', '07:37', '17:09', '17:39'],
  [TROMSO, '2026-03-20', 1, '04:44', '05:44', '18:01', '19:02'],
  [REYKJAVIK, '2026-10-17', 0, '07:35', '08:24', '18:01', '18:50'],
] as const)('sunDay matches USNO: %o', (place, date, offset, civilBegin, rise, set, civilEnd) => {
  let day!: SunDay
  beforeAll(() => {
    day = sunDay(civil(date), place.lat, place.lon)
  })

  it(`${place.name} ${date}: sunrise and sunset within 2 min`, () => {
    near(day.sunrise, local(date, rise, offset))
    near(day.sunset, local(date, set, offset))
  })

  it(`${place.name} ${date}: blue hour starts at civil dawn and ends at civil dusk (-6 degrees)`, () => {
    near(day.blueMorning?.start ?? null, local(date, civilBegin, offset))
    near(day.blueEvening?.end ?? null, local(date, civilEnd, offset))
  })

  it(`${place.name} ${date}: is not polar and every window exists`, () => {
    expect(day.polar).toBeNull()
    for (const w of [day.goldenMorning, day.goldenEvening, day.blueMorning, day.blueEvening]) expect(w).not.toBeNull()
  })

  it(`${place.name} ${date}: events are in order, blue meets golden at -4 degrees, golden spans the sun line`, () => {
    const { blueMorning, goldenMorning, goldenEvening, blueEvening, sunrise, sunset, solarNoon } = day as SunDay & {
      blueMorning: NonNullable<SunDay['blueMorning']>
      goldenMorning: NonNullable<SunDay['goldenMorning']>
      goldenEvening: NonNullable<SunDay['goldenEvening']>
      blueEvening: NonNullable<SunDay['blueEvening']>
      sunrise: Date
      sunset: Date
    }
    const order = [
      t(blueMorning.start), t(blueMorning.end), t(goldenMorning.start), t(goldenMorning.end), t(solarNoon),
      t(goldenEvening.start), t(goldenEvening.end), t(blueEvening.start), t(blueEvening.end),
    ]
    expect(order).toEqual([...order].sort((a, b) => a - b))
    // Same -4 degree crossing, so the two intervals touch (no gap, no overlap).
    expect(Math.abs(t(blueMorning.end) - t(goldenMorning.start))).toBeLessThanOrEqual(1000)
    expect(Math.abs(t(goldenEvening.end) - t(blueEvening.start))).toBeLessThanOrEqual(1000)
    // Golden hour runs from below the horizon (-4) to +6 degrees, so sunrise and sunset fall inside it.
    expect(t(goldenMorning.start)).toBeLessThan(t(sunrise))
    expect(t(goldenMorning.end)).toBeGreaterThan(t(sunrise))
    expect(t(goldenEvening.start)).toBeLessThan(t(sunset))
    expect(t(goldenEvening.end)).toBeGreaterThan(t(sunset))
  })

  it(`${place.name} ${date}: blue and golden hours are a plausible length (10 min to 2.5 h)`, () => {
    for (const w of [day.goldenMorning, day.goldenEvening, day.blueMorning, day.blueEvening]) {
      const minutes = (t(w!.end) - t(w!.start)) / MIN
      expect(minutes).toBeGreaterThan(10)
      expect(minutes).toBeLessThan(150)
    }
  })
})

describe('sunDay: golden and blue windows against an independent NOAA-formula calculation', () => {
  // Not USNO: derived with the NOAA spreadsheet formulas (declination re-evaluated per event), +-3 min. They pin the
  // -4 and +6 degree lines, which USNO does not publish.
  it('Athens 2026-06-21: golden hour runs from -4 to +6 degrees, morning and evening (UTC+3)', () => {
    const day = sunDay(civil('2026-06-21'), ATHENS.lat, ATHENS.lon)
    const within3 = (d: Date | null, hhmm: string) => expect(Math.abs(t(d) - local('2026-06-21', hhmm, 3))).toBeLessThanOrEqual(3 * MIN)
    within3(day.goldenMorning?.start ?? null, '05:43')
    within3(day.goldenMorning?.end ?? null, '06:42')
    within3(day.goldenEvening?.start ?? null, '20:11')
    within3(day.goldenEvening?.end ?? null, '21:10')
  })
})

describe('sunDay: polar day (the sun never sets)', () => {
  // Tromso 2026-06-21: the sun's lowest altitude is about +3 degrees (lat + declination - 90), above -0.833, -4 and -6.
  let day!: SunDay
  beforeAll(() => {
    day = sunDay(civil('2026-06-21'), TROMSO.lat, TROMSO.lon)
  })

  it('reports polar day with no sunrise and no sunset', () => {
    expect(day.polar).toBe('day')
    expect(day.sunrise).toBeNull()
    expect(day.sunset).toBeNull()
  })

  it('has no golden or blue hour at all: the sun never reaches -4 degrees, and there are no half intervals', () => {
    expect(day.goldenMorning).toBeNull()
    expect(day.goldenEvening).toBeNull()
    expect(day.blueMorning).toBeNull()
    expect(day.blueEvening).toBeNull()
  })

  it('still has a valid solar noon', () => {
    expect(Number.isNaN(day.solarNoon.getTime())).toBe(false)
  })
})

describe('sunDay: polar night (the sun never rises)', () => {
  // Tromso 2026-12-21: the highest altitude is about -3.1 degrees. USNO civil twilight 09:31-13:53 (UTC+1) therefore
  // crosses -6 but also -4, and never reaches +6. So (contract: an event never reached is null, no half intervals):
  // golden is null (+6 never reached); blue is NOT null (both -6 and -4 are crossed, morning and evening).
  let day!: SunDay
  beforeAll(() => {
    day = sunDay(civil('2026-12-21'), TROMSO.lat, TROMSO.lon)
  })
  const date = '2026-12-21'

  it('reports polar night with no sunrise and no sunset', () => {
    expect(day.polar).toBe('night')
    expect(day.sunrise).toBeNull()
    expect(day.sunset).toBeNull()
  })

  it('has no golden hour: the sun never climbs to +6 degrees', () => {
    expect(day.goldenMorning).toBeNull()
    expect(day.goldenEvening).toBeNull()
  })

  it('still has blue hour, from civil dawn (09:31) and ending at civil dusk (13:53)', () => {
    near(day.blueMorning?.start ?? null, local(date, '09:31', 1))
    near(day.blueEvening?.end ?? null, local(date, '13:53', 1))
  })

  it('ends the blue morning and starts the blue evening where the sun crosses -4 degrees, around solar noon', () => {
    // Independent NOAA-formula values: 10:29 and 12:54 local, +-3 min.
    expect(Math.abs(t(day.blueMorning?.end ?? null) - local(date, '10:29', 1))).toBeLessThanOrEqual(3 * MIN)
    expect(Math.abs(t(day.blueEvening?.start ?? null) - local(date, '12:54', 1))).toBeLessThanOrEqual(3 * MIN)
    expect(t(day.blueMorning?.end ?? null)).toBeLessThan(t(day.solarNoon))
    expect(t(day.blueEvening?.start ?? null)).toBeGreaterThan(t(day.solarNoon))
  })
})

describe('sunDay: a polar-night place where the sun stays below -6 degrees has no windows at all', () => {
  // Resolute (74.70 N), 2026-12-21: highest altitude about -8 degrees, so neither -4 nor -6 is crossed.
  let day!: SunDay
  beforeAll(() => {
    day = sunDay(civil('2026-12-21'), 74.6956, -94.83)
  })
  it('reports night and null for every interval', () => {
    expect(day.polar).toBe('night')
    expect(day.sunrise).toBeNull()
    expect(day.sunset).toBeNull()
    for (const w of [day.goldenMorning, day.goldenEvening, day.blueMorning, day.blueEvening]) expect(w).toBeNull()
  })
})

describe('sunDay: the civil date is the date in the position zone, wherever the longitude', () => {
  // The caller picks the date in the position's zone; instants are UTC Dates. East of Greenwich, sunrise is on the
  // previous UTC date; west of it, sunset is on the next one. Both stay around the same solar day as solarNoon.
  it('Tokyo 2026-10-17: sunrise is the evening of 16 Oct UTC (about 05:49 JST), noon is 17 Oct 02:26Z', () => {
    const day = sunDay(civil('2026-10-17'), 35.6544, 139.7447)
    expect(Math.abs(t(day.sunrise) - Date.parse('2026-10-16T20:49:00Z'))).toBeLessThanOrEqual(3 * MIN)
    expect(Math.abs(t(day.solarNoon) - Date.parse('2026-10-17T02:26:00Z'))).toBeLessThanOrEqual(3 * MIN)
    expect(Math.abs(t(day.sunset) - Date.parse('2026-10-17T08:04:00Z'))).toBeLessThanOrEqual(3 * MIN)
  })

  it('Honolulu 2026-10-17: sunset is 18 Oct 04:05Z (about 18:05 HST), noon is 17 Oct 22:17Z', () => {
    const day = sunDay(civil('2026-10-17'), 21.3069, -157.8583)
    expect(Math.abs(t(day.solarNoon) - Date.parse('2026-10-17T22:17:00Z'))).toBeLessThanOrEqual(3 * MIN)
    expect(Math.abs(t(day.sunset) - Date.parse('2026-10-18T04:05:00Z'))).toBeLessThanOrEqual(3 * MIN)
  })
})

// Zones more than 12 h from their longitude (Apia, Kiritimati) are covered through sunView in golden-hour-model.test.ts:
// sunDay itself takes a UTC-anchored civil date (the zone is not an input), so the civil-day choice lives in the model.

describe('sunDay: purity', () => {
  it('returns the same result for the same input and does not touch its argument', () => {
    const date = civil('2026-06-21')
    const frozen = Object.freeze({ ...date })
    expect(sunDay(frozen, ATHENS.lat, ATHENS.lon)).toEqual(sunDay(civil('2026-06-21'), ATHENS.lat, ATHENS.lon))
  })

  it('imports nothing from next, react, supabase, server-only or the identity and shots contexts, and does no I/O', () => {
    const src = readFileSync(join(process.cwd(), 'src/domains/challenges/domain/sun.ts'), 'utf8')
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    for (const banned of [/from\s+['"](next|react|react-dom|@supabase|server-only)/, /\bfetch\b/, /\blocalStorage\b/, /\bsessionStorage\b/, /\bindexedDB\b/, /\bconsole\b/]) {
      expect(code).not.toMatch(banned)
    }
  })
})
