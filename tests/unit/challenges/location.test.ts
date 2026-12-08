import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { readExactLocation, roundCoords } from '@/domains/challenges/domain/location'

// Red first: challenges/domain/location.ts does not exist yet.
// Contract: roundCoords({ latitude, longitude }) -> { lat, lon } | null (input is a GeolocationCoordinates shape;
// output is rounded to 0.1 degree). readExactLocation(geo) rounds BEFORE resolving, so raw coordinates never leave
// the geolocation callback (ADR 0009 / DL-0005: device location is never stored, logged, sent or shown unrounded).
const RAW_LAT = 37.98456
const RAW_LON = 23.72784

describe('roundCoords', () => {
  it.each([
    [RAW_LAT, RAW_LON, 38, 23.7],
    [-21.94, 64.15, -21.9, 64.2],
    [-33.8688, 151.2093, -33.9, 151.2],
    [0, 0, 0, 0],
    [90, 180, 90, 180],
    [-90, -180, -90, -180],
  ])('rounds (%s, %s) to one decimal: %s, %s', (latitude, longitude, lat, lon) => {
    expect(roundCoords({ latitude, longitude })).toEqual({ lat, lon })
  })

  it('returns exactly lat and lon, so no extra field (accuracy, altitude, timestamp) can ride along', () => {
    const rounded = roundCoords({ latitude: RAW_LAT, longitude: RAW_LON, accuracy: 5, altitude: 120, speed: 1 } as never)
    expect(Object.keys(rounded ?? {}).sort()).toEqual(['lat', 'lon'])
  })

  it('does not keep the raw value anywhere in the result', () => {
    const json = JSON.stringify(roundCoords({ latitude: RAW_LAT, longitude: RAW_LON }))
    expect(json).not.toContain('37.98456')
    expect(json).not.toContain('23.72784')
    expect(json).not.toContain('37.9')
  })

  it.each([
    ['NaN latitude', { latitude: NaN, longitude: 10 }],
    ['NaN longitude', { latitude: 10, longitude: NaN }],
    ['Infinity latitude', { latitude: Infinity, longitude: 10 }],
    ['-Infinity longitude', { latitude: 10, longitude: -Infinity }],
    ['latitude above 90', { latitude: 90.1, longitude: 0 }],
    ['latitude below -90', { latitude: -90.1, longitude: 0 }],
    ['longitude above 180', { latitude: 0, longitude: 180.1 }],
    ['longitude below -180', { latitude: 0, longitude: -180.1 }],
    ['numeric strings', { latitude: '37.98', longitude: '23.72' }],
    ['null latitude', { latitude: null, longitude: 23.72 }],
    ['missing longitude', { latitude: 37.98 }],
    ['empty object', {}],
    ['null', null],
    ['undefined', undefined],
    ['a string', 'Athens'],
  ])('returns null for %s', (_name, input) => {
    expect(roundCoords(input as never)).toBeNull()
  })
})

type Success = (p: { coords: { latitude: number; longitude: number; accuracy: number }; timestamp: number }) => void
type Failure = (e: { code: number; message: string }) => void
const geoThat = (behave: (ok: Success, fail: Failure) => void) => ({
  getCurrentPosition: vi.fn((ok: Success, fail: Failure, _options?: PositionOptions) => behave(ok, fail)),
})
const position = (latitude: number, longitude: number) => ({ coords: { latitude, longitude, accuracy: 25 }, timestamp: 1 })

describe('readExactLocation', () => {
  it('ok: resolves only the rounded pair, with status ok', async () => {
    const geo = geoThat((ok) => ok(position(RAW_LAT, RAW_LON)))
    const result = await readExactLocation(geo as never)
    expect(result).toEqual({ status: 'ok', lat: 38, lon: 23.7 })
  })

  it('ok: the raw device coordinates appear nowhere in the result, and nothing else rides along', async () => {
    const geo = geoThat((ok) => ok(position(RAW_LAT, RAW_LON)))
    const result = await readExactLocation(geo as never)
    const json = JSON.stringify(result)
    expect(json).not.toContain('37.98456')
    expect(json).not.toContain('23.72784')
    expect(json).not.toContain('accuracy')
    expect(json).not.toContain('timestamp')
    expect(Object.keys(result).sort()).toEqual(['lat', 'lon', 'status'])
  })

  it('ok: rounds negative coordinates too', async () => {
    const geo = geoThat((ok) => ok(position(-33.8688, -70.6693)))
    expect(await readExactLocation(geo as never)).toEqual({ status: 'ok', lat: -33.9, lon: -70.7 })
  })

  it('calls getCurrentPosition exactly once per read, low accuracy, with a timeout of at most 15 s', async () => {
    const geo = geoThat((ok) => ok(position(RAW_LAT, RAW_LON)))
    await readExactLocation(geo as never)
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1)
    const options = geo.getCurrentPosition.mock.calls[0]?.[2] as PositionOptions
    expect(options.enableHighAccuracy).toBe(false)
    expect(options.timeout).toBeGreaterThan(0)
    expect(options.timeout).toBeLessThanOrEqual(15_000)
    // watchPosition-style tracking is out of scope: only one call, and the result is one-shot.
  })

  it('denied: error code 1 (PERMISSION_DENIED) resolves { status: denied } and nothing else', async () => {
    const geo = geoThat((_ok, fail) => fail({ code: 1, message: 'User denied Geolocation' }))
    const result = await readExactLocation(geo as never)
    expect(result).toEqual({ status: 'denied' })
    expect(JSON.stringify(result)).not.toContain('User denied')
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['POSITION_UNAVAILABLE', 2],
    ['TIMEOUT', 3],
    ['an unknown code', 99],
    ['code 0', 0],
  ])('unavailable: error code %s (%s) resolves { status: unavailable } and nothing else', async (_name, code) => {
    const geo = geoThat((_ok, fail) => fail({ code, message: 'secret detail 37.98456' }))
    const result = await readExactLocation(geo as never)
    expect(result).toEqual({ status: 'unavailable' })
    expect(JSON.stringify(result)).not.toContain('secret')
  })

  it('unavailable: no geolocation at all (undefined) resolves without throwing', async () => {
    await expect(readExactLocation(undefined)).resolves.toEqual({ status: 'unavailable' })
  })

  it('unavailable: a position that rounds to nothing (non-finite coordinates) is not reported as ok', async () => {
    const geo = geoThat((ok) => ok(position(NaN, RAW_LON)))
    expect(await readExactLocation(geo as never)).toEqual({ status: 'unavailable' })
  })

  it('unavailable: getCurrentPosition throwing synchronously still resolves', async () => {
    const geo = { getCurrentPosition: vi.fn(() => { throw new Error('boom') }) }
    await expect(readExactLocation(geo as never)).resolves.toEqual({ status: 'unavailable' })
  })
})

describe('location.ts source: no imports, no network, no storage, no logging', () => {
  const raw = readFileSync(join(process.cwd(), 'src/domains/challenges/domain/location.ts'), 'utf8')
  // Comments may name what the module avoids; only code counts.
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

  it('imports nothing at all (static, dynamic or require, including type-only imports)', () => {
    expect(code).not.toMatch(/^\s*import\b/m)
    expect(code).not.toMatch(/\bimport\s*\(/)
    expect(code).not.toMatch(/\brequire\s*\(/)
    expect(code).not.toMatch(/^\s*export\s+[^;]*\bfrom\b/m)
  })

  it.each(['fetch', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie', 'console', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'watchPosition'])(
    'does not reference %s',
    (name) => {
      expect(code).not.toMatch(new RegExp(`\\b${name}\\b`))
    },
  )
})
