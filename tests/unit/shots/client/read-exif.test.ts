import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { readExif } from '@/domains/shots/client/read-exif'

const WHITELIST = ['deviceType', 'takenAt', 'aperture', 'shutter', 'iso', 'focalMm', 'lens']
const LOCATION = /gps|geo|lat|lon|location|altitude/i
const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
const tags = (raw: Record<string, unknown>) => vi.fn(async () => raw)
const read = (raw: Record<string, unknown> | null) => readExif(bytes, vi.fn(async () => raw))

describe('readExif: what is asked of the parser (ADR 0006)', () => {
  it('turns GPS and every non-whitelist block off and picks only the whitelist tags', async () => {
    const parse = tags({})
    await readExif(bytes, parse)
    expect(parse).toHaveBeenCalledTimes(1)
    const [src, options] = parse.mock.calls[0] as unknown as [unknown, { pick: string[] } & Record<string, unknown>]
    expect(src).toBe(bytes)
    expect(options).toMatchObject({ gps: false, xmp: false, icc: false, iptc: false, jfif: false, ihdr: false, interop: false, ifd1: false, reviveValues: false })
    expect([...options.pick].sort()).toEqual(
      ['DateTimeOriginal', 'ExposureTime', 'FNumber', 'FocalLength', 'ISO', 'LensModel', 'Make', 'Model', 'OffsetTimeOriginal'],
    )
    expect(options.pick.filter((t) => LOCATION.test(t))).toEqual([])
  })
})

describe('readExif: mapping', () => {
  it.each([
    ['NIKON CORPORATION', 'camera'], ['SONY', 'camera'], ['Canon', 'camera'], ['FUJIFILM', 'camera'], ['OLYMPUS CORPORATION', 'camera'],
    ['OM Digital Solutions', 'camera'], ['Panasonic', 'camera'], ['LEICA CAMERA AG', 'camera'], ['PENTAX', 'camera'], ['RICOH IMAGING', 'camera'],
    ['Hasselblad', 'camera'], ['Apple', 'phone'], ['samsung', 'phone'], ['Google', 'phone'],
  ])('Make %s is a %s', async (make, deviceType) => {
    expect((await read({ Make: make })).deviceType).toBe(deviceType)
  })

  it('treats a missing Make as a phone', async () => {
    expect(await read({ FNumber: 2 })).toEqual({ deviceType: 'phone', aperture: 2 })
  })

  describe('takenAt', () => {
    it('applies OffsetTimeOriginal and ends in Z', async () => {
      const r = await read({ DateTimeOriginal: '2026:10:01 08:30:00', OffsetTimeOriginal: '+02:00' })
      expect(r.takenAt).toBe('2026-10-01T06:30:00.000Z')
    })
    it('reads the clock as browser-local time when there is no offset, and ends in Z', async () => {
      const r = await read({ DateTimeOriginal: '2026:10:01 08:30:00' })
      expect(r.takenAt).toBe(new Date(2026, 9, 1, 8, 30, 0).toISOString())
      expect(r.takenAt).toMatch(/Z$/)
    })
    const future = new Date(Date.now() + 3 * 86_400_000)
    const pad = (n: number) => String(n).padStart(2, '0')
    it.each([
      ['garbage', 'not a date'], ['all zeros', '0000:00:00 00:00:00'], ['month 13', '2026:13:01 08:30:00'], ['before 1990', '1989:12:31 12:00:00'],
      ['more than a day in the future', `${future.getFullYear()}:${pad(future.getMonth() + 1)}:${pad(future.getDate())} 12:00:00`],
    ])('omits takenAt for %s', async (_name, value) => {
      const r = await read({ Make: 'Apple', DateTimeOriginal: value })
      expect(r).toEqual({ deviceType: 'phone' })
    })
    it('keeps a date in 1990', async () => {
      expect((await read({ DateTimeOriginal: '1990:06:01 12:00:00' })).takenAt).toMatch(/^1990-.*Z$/)
    })
  })

  it('rounds aperture and focal length to one decimal', async () => {
    expect(await read({ FNumber: 1.7999, FocalLength: 50.04 })).toMatchObject({ aperture: 1.8, focalMm: 50 })
    expect(await read({ FNumber: 2.84, FocalLength: 23.46 })).toMatchObject({ aperture: 2.8, focalMm: 23.5 })
  })
  it.each([[0], [-2], [1000], [Number.NaN], ['f/2']])('omits aperture and focal length %j as out of range', async (bad) => {
    const r = await read({ FNumber: bad, FocalLength: typeof bad === 'number' && bad === 1000 ? 10_000 : bad })
    expect(r).toEqual({ deviceType: 'phone' })
  })

  it('takes the first value of an ISO array and rounds it', async () => {
    expect((await read({ ISO: [200, 400] })).iso).toBe(200)
    expect((await read({ ISO: 100.4 })).iso).toBe(100)
  })
  it.each([[0], [-100], ['abc'], [[]], [null]])('omits ISO %j', async (bad) => {
    expect((await read({ ISO: bad })).iso).toBeUndefined()
  })

  it.each([
    [0.004, '1/250'], [1 / 3, '1/3'], [0.5, '1/2'], [0.4, '0.4s'], [2, '2s'], [1, '1s'], [30, '30s'], [0.0005, '1/2000'],
  ])('formats ExposureTime %f as %s', async (t, shutter) => {
    expect((await read({ ExposureTime: t })).shutter).toBe(shutter)
  })
  it.each([[0], [-1], ['x']])('omits shutter for ExposureTime %j', async (bad) => {
    expect((await read({ ExposureTime: bad })).shutter).toBeUndefined()
  })

  it('trims the lens, omits an empty one, and never returns more than 200 characters', async () => {
    expect((await read({ LensModel: '  Nikkor Z DX 16-50  ' })).lens).toBe('Nikkor Z DX 16-50')
    expect((await read({ LensModel: '   ' })).lens).toBeUndefined()
    const r = await read({ LensModel: 'x'.repeat(500) })
    expect((r.lens ?? '').length).toBeLessThanOrEqual(200)
  })
})

describe('readExif: EXIF never blocks the upload', () => {
  it('answers { deviceType: "phone" } when the parser throws', async () => {
    expect(await readExif(bytes, vi.fn(async () => { throw new Error('corrupt') }))).toEqual({ deviceType: 'phone' })
  })
  it.each([[null], [undefined]])('answers { deviceType: "phone" } when the file has no EXIF (%s)', async (none) => {
    expect(await readExif(bytes, vi.fn(async () => none as never))).toEqual({ deviceType: 'phone' })
  })
})

describe('readExif: output is the whitelist, whatever the parser returns', () => {
  it('drops GPS and unknown tags even if the parser hands them back, and does not throw', async () => {
    const r = await read({
      Make: 'NIKON', FNumber: 2, GPSLatitude: [48, 51, 24], GPSLongitude: [2, 21, 8], latitude: 48.85, longitude: 2.35, GPSAltitude: 35,
      Software: 'x', SerialNumber: '123', ownerName: 'A. Person',
    })
    expect(r).toEqual({ deviceType: 'camera', aperture: 2 })
    expect(Object.keys(r).every((k) => WHITELIST.includes(k))).toBe(true)
    expect(JSON.stringify(r)).not.toMatch(LOCATION)
  })
})

describe('readExif: real exifr on a GPS-bearing JPEG (tests/fixtures/shots/gps.jpg)', () => {
  const file = new Uint8Array(readFileSync(new URL('../../../fixtures/shots/gps.jpg', import.meta.url)))

  it('the fixture really carries a location (guards against a fixture that proves nothing)', async () => {
    type Parse = (f: Uint8Array, o: object) => Promise<unknown>
    const mod = (await import('exifr')) as unknown as { parse?: Parse; default?: { parse: Parse } }
    const parse = (mod.parse ?? mod.default?.parse) as Parse
    const all = (await parse(file, { gps: true })) as { latitude?: number; longitude?: number }
    expect(typeof all.latitude).toBe('number')
    expect(typeof all.longitude).toBe('number')
  })

  it('returns the device and exposure fields and no location key at all', async () => {
    const r = await readExif(file)
    expect(r).toMatchObject({ deviceType: 'camera', aperture: 1.8, shutter: '1/250', iso: 200, focalMm: 35, lens: 'Nikkor Z DX 16-50' })
    expect(r.takenAt).toBe('2026-10-01T06:30:00.000Z')
    expect(Object.keys(r).every((k) => WHITELIST.includes(k))).toBe(true)
    expect(JSON.stringify(r)).not.toMatch(LOCATION)
    expect(JSON.stringify(r)).not.toContain('48.')
  })

  it('reads a Blob the same way', async () => {
    const r = await readExif(new Blob([file], { type: 'image/jpeg' }))
    expect(r.deviceType).toBe('camera')
    expect(JSON.stringify(r)).not.toMatch(LOCATION)
  })
})
