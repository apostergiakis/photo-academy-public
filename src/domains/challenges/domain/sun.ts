export type Interval = { start: Date; end: Date }
export type SunDay = {
  sunrise: Date | null
  sunset: Date | null
  solarNoon: Date
  goldenMorning: Interval | null
  goldenEvening: Interval | null
  blueMorning: Interval | null
  blueEvening: Interval | null
  polar: 'day' | 'night' | null
}

const DEG = Math.PI / 180
const MIN = 60_000
const SUN_LINE = -0.833 // sunrise and sunset: refraction plus the sun's radius

/** Declination (rad) and equation of time (min) at an instant: the NOAA solar-position formulas. */
function sunAt(ms: number): { decl: number; eqTime: number } {
  const T = (ms / 86_400_000 + 2_440_587.5 - 2_451_545) / 36_525
  const L0 = (280.46646 + T * (36_000.76983 + T * 0.0003032)) * DEG
  const M = (357.52911 + T * (35_999.05029 - T * 0.0001537)) * DEG
  const e = 0.016708634 - T * (0.000042037 + T * 0.0000001267)
  const C = (Math.sin(M) * (1.914602 - T * (0.004817 + T * 0.000014)) + Math.sin(2 * M) * (0.019993 - T * 0.000101) + Math.sin(3 * M) * 0.000289) * DEG
  const omega = (125.04 - 1934.136 * T) * DEG
  const lambda = L0 + C - 0.00569 * DEG - 0.00478 * DEG * Math.sin(omega)
  const eps = (23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(omega)) * DEG
  const y = Math.tan(eps / 2) ** 2
  const eqTime =
    (4 / DEG) * (y * Math.sin(2 * L0) - 2 * e * Math.sin(M) + 4 * e * y * Math.sin(M) * Math.cos(2 * L0) - 0.5 * y * y * Math.sin(4 * L0) - 1.25 * e * e * Math.sin(2 * M))
  return { decl: Math.asin(Math.sin(eps) * Math.sin(lambda)), eqTime }
}

/**
 * Sun events for a civil date at a place, as UTC instants (the caller picks the date in the position's zone). Altitudes:
 * sunrise and sunset -0.833, golden hour -4 to +6, blue hour -6 to -4. An event the sun never reaches is null, and an
 * interval missing an end is null. Declination and equation of time are re-evaluated at each event, which keeps the
 * result within a minute of USNO.
 */
export function sunDay(date: { year: number; month: number; day: number }, lat: number, lon: number): SunDay {
  const anchor = Date.UTC(date.year, date.month - 1, date.day, 12) - lon * 4 * MIN // mean solar noon of this local solar day
  const sinLat = Math.sin(lat * DEG)
  const cosLat = Math.cos(lat * DEG)
  const noonAt = (ms: number) => anchor - sunAt(ms).eqTime * MIN
  /** cos of the hour angle at which the sun is at `alt` degrees, around the instant `ms`. */
  const cosH = (alt: number, ms: number) => (Math.sin(alt * DEG) - sinLat * Math.sin(sunAt(ms).decl)) / (cosLat * Math.cos(sunAt(ms).decl))
  const cross = (alt: number, sign: 1 | -1): Date | null => {
    let t = noonAt(anchor)
    for (let i = 0; i < 4; i++) {
      const c = cosH(alt, t)
      if (c < -1 || c > 1) return null
      t = noonAt(t) + sign * (Math.acos(c) / DEG) * 4 * MIN
    }
    return new Date(t)
  }
  const span = (from: Date | null, to: Date | null): Interval | null => (from && to ? { start: from, end: to } : null)
  const rise = (alt: number) => cross(alt, -1)
  const set = (alt: number) => cross(alt, 1)

  const c = cosH(SUN_LINE, noonAt(anchor))
  return {
    sunrise: rise(SUN_LINE),
    sunset: set(SUN_LINE),
    solarNoon: new Date(noonAt(noonAt(anchor))),
    goldenMorning: span(rise(-4), rise(6)),
    goldenEvening: span(set(6), set(-4)),
    blueMorning: span(rise(-6), rise(-4)),
    blueEvening: span(set(-4), set(-6)),
    polar: c < -1 ? 'day' : c > 1 ? 'night' : null,
  }
}
