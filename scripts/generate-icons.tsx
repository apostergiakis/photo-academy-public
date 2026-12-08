// Generates the app icons in public/icons/ (spec 4.6, App icon). Run once; the PNGs are committed.
//   ./run npm exec -- tsx scripts/generate-icons.tsx
// The font (SIL OFL) is fetched at generation time and never committed (owner decision, spec 4.6 open question 1).
// Satori places text by its em box, not its ink, so each icon is rendered, measured and re-rendered until the
// P's ink box has the specified cap height and sits centred on the canvas.
import { writeFile } from 'node:fs/promises'
import { inflateSync } from 'node:zlib'
import { ImageResponse } from 'next/og'

const FONT_URL = 'https://github.com/google/fonts/raw/main/ofl/instrumentserif/InstrumentSerif-Regular.ttf'
const INK = '#111111'

const ICONS = [
  { file: 'icon-192.png', size: 192, glyph: 0.56 },
  { file: 'icon-512.png', size: 512, glyph: 0.56 },
  { file: 'icon-maskable-512.png', size: 512, glyph: 0.44 },
  { file: 'apple-touch-icon.png', size: 180, glyph: 0.52 },
] as const

type Box = { left: number; top: number; right: number; bottom: number }

async function render(size: number, fontSize: number, dx: number, dy: number, font: ArrayBuffer): Promise<Buffer> {
  const res = new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: INK }}>
        <div style={{ display: 'flex', color: '#ffffff', fontFamily: 'Instrument Serif', fontSize, lineHeight: 1, position: 'relative', left: dx, top: dy }}>
          P
        </div>
      </div>
    ),
    { width: size, height: size, fonts: [{ name: 'Instrument Serif', data: font, weight: 400, style: 'normal' }] },
  )
  return Buffer.from(await res.arrayBuffer())
}

/** Ink bounding box (pixels brighter than mid-grey) of an 8-bit RGB or RGBA, non-interlaced PNG. */
function inkBox(png: Buffer): Box {
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  const colorType = png[25]
  if (png[24] !== 8 || (colorType !== 2 && colorType !== 6) || png[28] !== 0) throw new Error('unsupported PNG')
  const bpp = colorType === 6 ? 4 : 3
  const idat: Buffer[] = []
  for (let at = 8; at < png.length; ) {
    const len = png.readUInt32BE(at)
    if (png.toString('ascii', at + 4, at + 8) === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + len))
    at += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * bpp
  const px = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x] ?? 0
      const a = x >= bpp ? (px[y * stride + x - bpp] ?? 0) : 0
      const b = y > 0 ? (px[(y - 1) * stride + x] ?? 0) : 0
      const c = x >= bpp && y > 0 ? (px[(y - 1) * stride + x - bpp] ?? 0) : 0
      const p = a + b - c
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c
      const pred = [0, a, b, (a + b) >> 1, paeth][filter ?? 0] ?? 0
      px[y * stride + x] = (v + pred) & 0xff
    }
  }
  const box: Box = { left: width, top: height, right: -1, bottom: -1 }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((px[y * stride + x * bpp] ?? 0) > 128) {
        box.left = Math.min(box.left, x)
        box.right = Math.max(box.right, x + 1)
        box.top = Math.min(box.top, y)
        box.bottom = Math.max(box.bottom, y + 1)
      }
    }
  }
  if (box.right < 0) throw new Error('no glyph rendered')
  return box
}

async function main() {
  const res = await fetch(FONT_URL)
  if (!res.ok) throw new Error(`font fetch failed: ${res.status}`)
  const font = await res.arrayBuffer()

  for (const { file, size, glyph } of ICONS) {
    const target = Math.round(size * glyph)
    let fontSize = size * glyph * 1.5
    let dx = 0
    let dy = 0
    let png = await render(size, fontSize, dx, dy, font)
    for (let pass = 0; pass < 4; pass++) {
      const box = inkBox(png)
      fontSize *= target / (box.bottom - box.top)
      dx += size / 2 - (box.left + box.right) / 2
      dy += size / 2 - (box.top + box.bottom) / 2
      png = await render(size, fontSize, dx, dy, font)
    }
    const box = inkBox(png)
    await writeFile(`public/icons/${file}`, png)
    console.log(file, { ink: box, capHeight: box.bottom - box.top, target })
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
