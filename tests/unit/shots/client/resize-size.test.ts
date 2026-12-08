import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_FULL_BYTES, MAX_THUMB_BYTES } from '@/domains/shots/domain/limits'
import { downscaleSteps, resizeImage, type ResizeDeps, type Size } from '@/domains/shots/client/resize'

const area = (s: Size) => s.width * s.height
const long = (s: Size) => Math.max(s.width, s.height)

describe('downscaleSteps', () => {
  it('halves while the long edge is more than twice the target, then lands exactly on the target', () => {
    expect(downscaleSteps({ width: 4000, height: 3000 }, 1600)).toEqual([{ width: 2000, height: 1500 }, { width: 1600, height: 1200 }])
    expect(downscaleSteps({ width: 3000, height: 2000 }, 1600)).toEqual([{ width: 1600, height: 1067 }])
    expect(downscaleSteps({ width: 8000, height: 6000 }, 1600)).toEqual([
      { width: 4000, height: 3000 }, { width: 2000, height: 1500 }, { width: 1600, height: 1200 },
    ])
  })
  it('the thumb continues from the 1600 px size down to 400', () => {
    expect(downscaleSteps({ width: 1600, height: 1200 }, 400)).toEqual([{ width: 800, height: 600 }, { width: 400, height: 300 }])
  })
  it('handles portrait the same way, on the long edge', () => {
    expect(downscaleSteps({ width: 3000, height: 4000 }, 1600)).toEqual([{ width: 1500, height: 2000 }, { width: 1200, height: 1600 }])
  })
  it.each([[{ width: 800, height: 600 }], [{ width: 1600, height: 1200 }], [{ width: 1, height: 1 }]])('never upscales %j', (src) => {
    const steps = downscaleSteps(src, 1600)
    expect(steps.every((s) => s.width <= src.width && s.height <= src.height)).toBe(true)
    expect(steps.at(-1) ?? src).toEqual(src)
  })
  it('never returns a side below 1 pixel', () => {
    const steps = downscaleSteps({ width: 10_000, height: 1 }, 400)
    expect(steps.at(-1)).toEqual({ width: 400, height: 1 })
    expect(steps.every((s) => s.width >= 1 && s.height >= 1)).toBe(true)
  })
  it.each([[{ width: 8064, height: 6048 }], [{ width: 16_000, height: 12_000 }], [{ width: 30_000, height: 20_000 }]])(
    'keeps every step within the iOS canvas area cap for %j',
    (src) => {
      const steps = downscaleSteps(src, 1600)
      expect(steps.every((s) => area(s) <= 16_777_216)).toBe(true)
      expect(steps.at(-1)).toEqual({ width: 1600, height: Math.round((src.height * 1600) / src.width) })
      expect(steps.map(long)).toEqual([...steps.map(long)].sort((a, b) => b - a))
    },
  )
  it('honours an explicit maxPixels', () => {
    const steps = downscaleSteps({ width: 8000, height: 6000 }, 1600, 5_000_000)
    expect(steps.every((s) => area(s) <= 5_000_000)).toBe(true)
    expect(steps.at(-1)).toEqual({ width: 1600, height: 1200 })
  })
})

// A fake canvas pipeline: draw() chains sources so a test can see what each encoded blob was made from.
type Src = { from: Src | null; size: Size | null }
function fakeDeps(opts: { size?: Size; bytes?: (src: Src, q: number) => number; type?: string; decode?: () => never; encodeThrows?: boolean } = {}) {
  const size = opts.size ?? { width: 4000, height: 3000 }
  const orig: Src = { from: null, size }
  const close = vi.fn()
  const encoded: { src: Src; quality: number }[] = []
  const deps: ResizeDeps = {
    decode: async () => {
      if (opts.decode) opts.decode()
      return { ...size, source: orig, close }
    },
    draw: (source, size) => ({ from: source as Src, size }) satisfies Src,
    encode: async (source, quality) => {
      if (opts.encodeThrows) throw new Error('toBlob failed')
      encoded.push({ src: source as Src, quality })
      return new Blob([new Uint8Array((opts.bytes ?? (() => 1000))(source as Src, quality))], { type: opts.type ?? 'image/jpeg' })
    },
  }
  return { deps, close, encoded, orig }
}
const isThumb = (s: Src) => long(s.size as Size) <= 400
const file = new Blob(['x'])

describe('resizeImage', () => {
  it('returns a 1600 px full and a 400 px thumb, both image/jpeg, the thumb derived from the full', async () => {
    const f = fakeDeps()
    const r = await resizeImage(file, f.deps)
    expect(r).toMatchObject({ ok: true })
    if (!r.ok) return
    expect(r.full.type).toBe('image/jpeg')
    expect(r.thumb.type).toBe('image/jpeg')
    const [fullEnc, thumbEnc] = [f.encoded.find((e) => long(e.src.size as Size) === 1600), f.encoded.find((e) => isThumb(e.src))]
    expect(fullEnc?.src.size).toEqual({ width: 1600, height: 1200 })
    expect(thumbEnc?.src.size).toEqual({ width: 400, height: 300 })
    const chain = (s: Src | null): Src[] => (s ? [s, ...chain(s.from)] : [])
    expect(chain(thumbEnc?.src ?? null)).toContain(fullEnc?.src)
    expect(chain(thumbEnc?.src ?? null)).toContain(f.orig) // still rooted in the decoded bitmap
  })

  it('falls back 0.85, 0.75, 0.65 and keeps the first encode that fits the cap', async () => {
    const f = fakeDeps({ bytes: (s, q) => (isThumb(s) ? 1000 : q > 0.8 ? MAX_FULL_BYTES + 1 : MAX_FULL_BYTES) })
    const r = await resizeImage(file, f.deps)
    expect(r.ok && r.full.size).toBe(MAX_FULL_BYTES)
    expect(f.encoded.filter((e) => !isThumb(e.src)).map((e) => e.quality)).toEqual([0.85, 0.75])
    expect(f.encoded.filter((e) => isThumb(e.src)).map((e) => e.quality)).toEqual([0.85])
  })
  it('falls back for the thumb too, up to 0.65', async () => {
    const f = fakeDeps({ bytes: (s, q) => (isThumb(s) ? (q > 0.7 ? MAX_THUMB_BYTES + 1 : 100) : 1000) })
    const r = await resizeImage(file, f.deps)
    expect(r).toMatchObject({ ok: true })
    expect(f.encoded.filter((e) => isThumb(e.src)).map((e) => e.quality)).toEqual([0.85, 0.75, 0.65])
  })
  it('answers encode_failed when the full is over the cap at every quality, after trying exactly three', async () => {
    const f = fakeDeps({ bytes: (s) => (isThumb(s) ? 100 : MAX_FULL_BYTES + 1) })
    expect(await resizeImage(file, f.deps)).toEqual({ ok: false, error: 'encode_failed' })
    expect(f.encoded.filter((e) => !isThumb(e.src)).map((e) => e.quality)).toEqual([0.85, 0.75, 0.65])
    expect(f.close).toHaveBeenCalled()
  })
  it('answers encode_failed when the thumb is over the cap at every quality', async () => {
    const f = fakeDeps({ bytes: (s) => (isThumb(s) ? MAX_THUMB_BYTES + 1 : 100) })
    expect(await resizeImage(file, f.deps)).toEqual({ ok: false, error: 'encode_failed' })
  })
  it.each(['image/png', 'image/webp', ''])('answers encode_failed when the browser returns %j instead of image/jpeg', async (type) => {
    const f = fakeDeps({ type })
    expect(await resizeImage(file, f.deps)).toEqual({ ok: false, error: 'encode_failed' })
    expect(f.close).toHaveBeenCalled()
  })
  it('answers unreadable when decode throws (for example HEIC outside Safari), and never encodes', async () => {
    const f = fakeDeps({ decode: () => { throw new Error('InvalidStateError') } })
    expect(await resizeImage(file, f.deps)).toEqual({ ok: false, error: 'unreadable' })
    expect(f.encoded).toHaveLength(0)
  })
  it('closes the decoded bitmap on success', async () => {
    const f = fakeDeps()
    await resizeImage(file, f.deps)
    expect(f.close).toHaveBeenCalledTimes(1)
  })
  it('closes the decoded bitmap even when the encoder throws', async () => {
    const f = fakeDeps({ encodeThrows: true })
    await resizeImage(file, f.deps).catch(() => null)
    expect(f.close).toHaveBeenCalledTimes(1)
  })
  it('a small original is not upscaled: full keeps its size, thumb still 400 px', async () => {
    const f = fakeDeps({ size: { width: 800, height: 600 } })
    expect(await resizeImage(file, f.deps)).toMatchObject({ ok: true })
    const sizes = f.encoded.map((e) => e.src.size as Size)
    expect(sizes.every((s) => long(s) <= 800)).toBe(true)
    expect(sizes.some((s) => long(s) === 400)).toBe(true)
  })
})

describe('resizeImage with the browser default deps (no DOM here: createImageBitmap is stubbed)', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('decodes with imageOrientation "from-image", so a rotated phone photo is upright', async () => {
    const createImageBitmap = vi.fn(async () => { throw new Error('stop here') })
    vi.stubGlobal('createImageBitmap', createImageBitmap)
    expect(await resizeImage(file)).toEqual({ ok: false, error: 'unreadable' })
    expect(createImageBitmap).toHaveBeenCalledWith(file, expect.objectContaining({ imageOrientation: 'from-image' }))
  })
})
