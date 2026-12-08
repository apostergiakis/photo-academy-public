import type { Page } from '@playwright/test'

export type Upload = { name: string; mimeType: string; buffer: Buffer }

/** n distinct plain JPEGs drawn in the browser (no EXIF), so no real photo is needed. */
export async function jpegs(page: Page, n: number): Promise<Upload[]> {
  const encoded = await page.evaluate(async (count) => {
    const out: string[] = []
    for (let i = 0; i < count; i++) {
      const c = document.createElement('canvas')
      c.width = 320
      c.height = 240
      const g = c.getContext('2d')!
      g.fillStyle = `hsl(${(i * 67) % 360} 60% 50%)`
      g.fillRect(0, 0, 320, 240)
      g.fillStyle = '#fff'
      g.fillRect(20 + i * 40, 20, 60, 60)
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.8))
      if (!blob) throw new Error('canvas cannot encode JPEG')
      out.push(btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer()))))
    }
    return out
  }, n)
  return encoded.map((b64, i) => ({ name: `e2e-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }))
}

/**
 * The same JPEG with a minimal EXIF block spliced in after SOI: DateTimeOriginal = `taken` (read as UTC) and
 * OffsetTimeOriginal +00:00. The app reads taken_at from this in the browser (read-exif.ts), so a shot can be dated
 * without a service-role seed.
 */
export function withExifTime(jpeg: Buffer, taken: Date): Buffer {
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  const clock =
    `${p(taken.getUTCFullYear(), 4)}:${p(taken.getUTCMonth() + 1)}:${p(taken.getUTCDate())} ` +
    `${p(taken.getUTCHours())}:${p(taken.getUTCMinutes())}:${p(taken.getUTCSeconds())}\0` // 20 bytes
  const offset = '+00:00\0' // 7 bytes
  // Little-endian TIFF: header (8) | IFD0 at 8 (1 entry: ExifIFD pointer) | ExifIFD at 26 (2 entries) | values at 56.
  const tiff = Buffer.alloc(84)
  tiff.write('II', 0, 'latin1')
  tiff.writeUInt16LE(0x2a, 2)
  tiff.writeUInt32LE(8, 4)
  tiff.writeUInt16LE(1, 8)
  tiff.writeUInt16LE(0x8769, 10) // tag ExifIFD pointer
  tiff.writeUInt16LE(4, 12) // type LONG
  tiff.writeUInt32LE(1, 14)
  tiff.writeUInt32LE(26, 18)
  tiff.writeUInt16LE(2, 26)
  tiff.writeUInt16LE(0x9003, 28) // DateTimeOriginal, ASCII
  tiff.writeUInt16LE(2, 30)
  tiff.writeUInt32LE(clock.length, 32)
  tiff.writeUInt32LE(56, 36)
  tiff.writeUInt16LE(0x9011, 40) // OffsetTimeOriginal, ASCII
  tiff.writeUInt16LE(2, 42)
  tiff.writeUInt32LE(offset.length, 44)
  tiff.writeUInt32LE(56 + clock.length, 48)
  tiff.write(clock, 56, 'latin1')
  tiff.write(offset, 56 + clock.length, 'latin1')
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 0]), Buffer.from('Exif\0\0', 'latin1'), tiff])
  app1.writeUInt16BE(app1.length - 2, 2)
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)])
}
