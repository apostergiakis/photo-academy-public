import { MAX_FULL_BYTES, MAX_THUMB_BYTES } from '../domain/limits'

export type Size = { width: number; height: number }
/** The browser calls resizeImage needs, so tests can run it without a DOM. `source` is opaque to resizeImage. */
export type ResizeDeps = {
  decode(file: Blob): Promise<Size & { source: unknown; close(): void }>
  draw(source: unknown, size: Size): unknown
  encode(source: unknown, quality: number): Promise<Blob>
}
export type ResizeResult = { ok: true; full: Blob; thumb: Blob } | { ok: false; error: 'unreadable' | 'encode_failed' }

const FULL_EDGE = 1600
const THUMB_EDGE = 400
const QUALITIES = [0.85, 0.75, 0.65]

/**
 * The sizes to draw, in order, to bring `src` down to `maxEdge` on the long edge: halve while the long edge is over
 * twice the target (smoother than one big jump), then land exactly on the target. Never upscales (no steps if it
 * already fits) and skips steps over `maxPixels`, the iOS canvas area limit.
 */
export function downscaleSteps(src: Size, maxEdge: number, maxPixels = 16_777_216): Size[] {
  const longEdge = Math.max(src.width, src.height)
  if (longEdge <= maxEdge) return []
  const steps: Size[] = []
  let cur = src
  while (Math.max(cur.width, cur.height) > maxEdge * 2) {
    cur = { width: Math.max(1, Math.round(cur.width / 2)), height: Math.max(1, Math.round(cur.height / 2)) }
    if (cur.width * cur.height <= maxPixels) steps.push(cur)
  }
  const scale = maxEdge / longEdge
  steps.push({ width: Math.max(1, Math.round(src.width * scale)), height: Math.max(1, Math.round(src.height * scale)) })
  return steps
}

// Canvases are tracked so close() can zero them: iOS keeps their memory until they are resized or collected.
function browserDeps(): ResizeDeps {
  const canvases: HTMLCanvasElement[] = []
  const canvasOf = (source: unknown) => {
    if (!(source instanceof HTMLCanvasElement)) throw new Error('not a canvas')
    return source
  }
  return {
    async decode(file) {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      const close = () => {
        bitmap.close()
        for (const c of canvases) c.width = c.height = 0
      }
      return { width: bitmap.width, height: bitmap.height, source: bitmap, close }
    },
    draw(source, size) {
      if (!(source instanceof ImageBitmap || source instanceof HTMLCanvasElement)) throw new Error('not drawable')
      const canvas = document.createElement('canvas')
      canvas.width = size.width
      canvas.height = size.height
      canvases.push(canvas)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no 2d context')
      ctx.fillStyle = '#fff' // JPEG has no alpha: a transparent PNG would turn black
      ctx.fillRect(0, 0, size.width, size.height)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(source, 0, 0, size.width, size.height)
      return canvas
    },
    encode: (source, quality) =>
      new Promise((resolve, reject) =>
        canvasOf(source).toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', quality),
      ),
  }
}

type Stage = { source: unknown; size: Size }

function shrink(deps: ResizeDeps, from: Stage, edge: number): Stage {
  let stage = from
  const steps = downscaleSteps(from.size, edge)
  for (const size of steps.length > 0 ? steps : [from.size]) stage = { source: deps.draw(stage.source, size), size }
  return stage
}

// The first quality that fits the cap; a non-JPEG answer (a browser without JPEG toBlob) is a failure, not a retry.
async function encodeUnder(deps: ResizeDeps, source: unknown, cap: number): Promise<Blob | null> {
  for (const quality of QUALITIES) {
    const blob = await deps.encode(source, quality)
    if (blob.type !== 'image/jpeg') return null
    if (blob.size <= cap) return blob
  }
  return null
}

/**
 * Decodes the original upright, then produces a 1600 px full and a 400 px thumb as JPEG (ADR 0021). Re-encoding
 * through a canvas writes no EXIF, so no location survives. The thumb is made from the full, not the original.
 */
export async function resizeImage(file: Blob, deps: ResizeDeps = browserDeps()): Promise<ResizeResult> {
  let image: Awaited<ReturnType<ResizeDeps['decode']>>
  try {
    image = await deps.decode(file)
  } catch {
    return { ok: false, error: 'unreadable' }
  }
  try {
    const full = shrink(deps, { source: image.source, size: { width: image.width, height: image.height } }, FULL_EDGE)
    const fullBlob = await encodeUnder(deps, full.source, MAX_FULL_BYTES)
    const thumbBlob = fullBlob && (await encodeUnder(deps, shrink(deps, full, THUMB_EDGE).source, MAX_THUMB_BYTES))
    return fullBlob && thumbBlob ? { ok: true, full: fullBlob, thumb: thumbBlob } : { ok: false, error: 'encode_failed' }
  } catch {
    return { ok: false, error: 'encode_failed' }
  } finally {
    image.close()
  }
}
