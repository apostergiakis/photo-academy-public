import { parse as exifrParse } from 'exifr'
import { z } from 'zod'
import { exifSchema, type Exif } from '../domain/exif'

// ADR 0006: only these tags are ever read. GPS and every other block are switched off in the parser itself.
const OPTIONS = {
  pick: ['Make', 'Model', 'DateTimeOriginal', 'OffsetTimeOriginal', 'FNumber', 'ExposureTime', 'ISO', 'FocalLength', 'LensModel'],
  gps: false, xmp: false, icc: false, iptc: false, jfif: false, ihdr: false, interop: false, ifd1: false,
  reviveValues: false,
}
const CAMERA_MAKE = /nikon|canon|fujifilm|olympus|om digital|panasonic|leica|pentax|ricoh|hasselblad|sony/i
const MIN_TIME = Date.UTC(1990, 0, 1)
const DAY_MS = 86_400_000

const tags = z.record(z.string(), z.unknown())
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const round1 = (v: number) => Math.round(v * 10) / 10
const inRange = (v: number | undefined, max: number) => (v !== undefined && v >= 0.01 && v <= max ? v : undefined)

/** EXIF "YYYY:MM:DD HH:MM:SS" (+ optional "+02:00") to an ISO string ending in Z; undefined when implausible. */
function takenAt(clock: unknown, offset: unknown): string | undefined {
  const m = typeof clock === 'string' ? /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(clock) : null
  if (!m) return undefined
  const [y = 0, mo = 0, d = 0, h = 0, mi = 0, s = 0] = m.slice(1).map(Number)
  const utc = new Date(Date.UTC(y, mo - 1, d, h, mi, s))
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== mo - 1 || utc.getUTCDate() !== d || utc.getUTCHours() !== h) return undefined
  const off = typeof offset === 'string' ? /^([+-])(\d{2}):(\d{2})$/.exec(offset) : null
  const ms = off
    ? utc.getTime() - (off[1] === '-' ? -1 : 1) * (Number(off[2]) * 60 + Number(off[3])) * 60_000
    : new Date(y, mo - 1, d, h, mi, s).getTime()
  return ms >= MIN_TIME && ms <= Date.now() + DAY_MS ? new Date(ms).toISOString() : undefined
}

function shutterOf(raw: unknown): string | undefined {
  const t = num(raw)
  if (t === undefined || t <= 0) return undefined
  const n = 1 / t
  return t < 1 && Math.abs(n - Math.round(n)) < 0.1 ? `1/${Math.round(n)}` : `${+t.toFixed(1)}s`
}

/**
 * Reads the whitelisted EXIF (ADR 0006) from the original photo, in the browser. Never throws and never blocks an
 * upload: an unreadable or EXIF-less file gives `{ deviceType: 'phone' }`. GPS is not requested and cannot appear.
 */
export async function readExif(src: Blob | ArrayBuffer | Uint8Array, parse: typeof exifrParse = exifrParse): Promise<Exif> {
  const fallback: Exif = { deviceType: 'phone' }
  try {
    // A Blob is read whole (<= 20 MB): exifr's own Blob reader needs FileReader, and HEIC keeps its EXIF anywhere in the file.
    const parsed = tags.safeParse(await parse(src instanceof Blob ? await src.arrayBuffer() : src, OPTIONS))
    if (!parsed.success) return fallback
    const t = parsed.data
    const aperture = num(t.FNumber)
    const focal = num(t.FocalLength)
    const iso = Array.isArray(t.ISO) ? num(t.ISO[0]) : num(t.ISO)
    const lens = typeof t.LensModel === 'string' ? t.LensModel.trim().slice(0, 200).trim() : ''
    return exifSchema.parse({
      deviceType: typeof t.Make === 'string' && CAMERA_MAKE.test(t.Make) ? 'camera' : 'phone',
      takenAt: takenAt(t.DateTimeOriginal, t.OffsetTimeOriginal),
      aperture: aperture === undefined ? undefined : inRange(round1(aperture), 999.99),
      shutter: shutterOf(t.ExposureTime),
      iso: iso !== undefined && Math.round(iso) > 0 ? Math.round(iso) : undefined,
      focalMm: focal === undefined ? undefined : inRange(round1(focal), 9999.99),
      lens: lens || undefined,
    })
  } catch {
    return fallback
  }
}
