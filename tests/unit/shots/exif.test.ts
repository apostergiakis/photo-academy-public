import { describe, expect, it } from 'vitest'
import { exifSchema } from '@/domains/shots'

// Maps to shots columns: takenAt -> taken_at, deviceType -> device_type, aperture, shutter, iso, focalMm -> focal_mm, lens.
const valid = {
  takenAt: '2026-10-01T08:30:00.000Z',
  deviceType: 'camera',
  aperture: 1.8,
  shutter: '1/250',
  iso: 200,
  focalMm: 35,
  lens: 'Nikkor Z DX 16-50',
}

describe('exifSchema (ADR 0006 whitelist)', () => {
  it('accepts a full whitelist payload unchanged', () => {
    expect(exifSchema.parse(valid)).toEqual(valid)
  })

  it('accepts only deviceType, since every EXIF field but the device is optional', () => {
    expect(exifSchema.parse({ deviceType: 'phone' })).toEqual({ deviceType: 'phone' })
  })

  it.each(['camera', 'phone'])('accepts deviceType %s', (deviceType) => {
    expect(exifSchema.safeParse({ ...valid, deviceType }).success).toBe(true)
  })

  it.each([undefined, 'hacker', 'DSLR', '', 'Camera', 1, null])('rejects deviceType %j', (deviceType) => {
    expect(exifSchema.safeParse({ ...valid, deviceType }).success).toBe(false)
  })

  it('strips unknown non-GPS keys instead of passing them on', () => {
    const out = exifSchema.parse({ ...valid, Make: 'NIKON', Software: 'x', objectKey: 'u/a/b/full' })
    expect(out).toEqual(valid)
    expect(Object.keys(out)).not.toContain('Make')
  })

  it.each([
    'GPSLatitude', 'GPSLongitude', 'GPSAltitude', 'GPSInfo', 'GPSTimeStamp', 'gps', 'gpsLatitude',
    'latitude', 'longitude', 'Latitude', 'LONGITUDE', 'lat', 'lng', 'location', 'altitude',
  ])('rejects the whole payload when it carries the location key %s', (key) => {
    expect(exifSchema.safeParse({ ...valid, [key]: 37.97 }).success).toBe(false)
    expect(exifSchema.safeParse({ ...valid, [key]: undefined }).success).toBe(false)
  })

  it('rejects GPS keys even when every other field is absent', () => {
    expect(exifSchema.safeParse({ deviceType: 'phone', GPSLatitude: 1 }).success).toBe(false)
  })

  it.each([
    ['aperture as string', { aperture: 'f/1.8' }],
    ['aperture zero', { aperture: 0 }],
    ['negative aperture', { aperture: -1 }],
    ['iso as float', { iso: 100.5 }],
    ['iso zero', { iso: 0 }],
    ['iso as string', { iso: '200' }],
    ['focalMm negative', { focalMm: -5 }],
    ['shutter number', { shutter: 0.004 }],
    ['oversized shutter', { shutter: 'x'.repeat(65) }],
    ['oversized lens', { lens: 'x'.repeat(201) }],
    ['takenAt not a date', { takenAt: 'yesterday' }],
    ['NaN aperture', { aperture: Number.NaN }],
    ['Infinity iso', { iso: Number.POSITIVE_INFINITY }],
  ])('rejects %s', (_n, patch) => {
    expect(exifSchema.safeParse({ ...valid, ...patch }).success).toBe(false)
  })

  it.each([null, 'x', 5, [], undefined])('rejects a non-object input %j', (input) => {
    expect(exifSchema.safeParse(input).success).toBe(false)
  })

  // The Zod bounds must equal the DB bounds (aperture numeric(5,2), focal_mm numeric(6,2)) so L4's confirm cannot 500.
  it.each([
    ['aperture', 999.99, 1000],
    ['aperture', 999.99, 1e6],
    ['focalMm', 9999.99, 10000],
    ['focalMm', 9999.99, 1e6],
  ])('accepts %s at the DB maximum %j and rejects %j', (key, max, over) => {
    expect(exifSchema.safeParse({ ...valid, [key]: max }).success).toBe(true)
    expect(exifSchema.safeParse({ ...valid, [key]: over }).success).toBe(false)
  })

  it.each(['aperture', 'focalMm'])('rejects NaN and Infinity for %s', (key) => {
    for (const v of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(exifSchema.safeParse({ ...valid, [key]: v }).success).toBe(false)
    }
  })
})
