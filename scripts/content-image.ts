// ./run content:image <source-url> <course-slug> <name>: fetch one free-licence photo into public/lessons/ (ADR 0023).
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

const HOSTS = new Set(['images.unsplash.com', 'images.pexels.com', 'upload.wikimedia.org'])
const SLUG = /^[a-z0-9-]+$/
const MAX_EDGE = 1600
const MAX_BYTES = 25 * 1024 * 1024
const MAX_REDIRECTS = 5

/** Accepts only https URLs on the three image hosts and path-safe slugs; throws otherwise. */
export function parseContentImageArgs(url: string, course: string, name: string) {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new Error('source URL is not a valid URL')
  }
  if (u.protocol !== 'https:' || !HOSTS.has(u.hostname) || u.port !== '' || u.username !== '' || u.password !== '') {
    throw new Error(`source URL must be https on ${[...HOSTS].join(', ')}`)
  }
  if (!SLUG.test(course)) throw new Error('course slug must match [a-z0-9-]+')
  if (!SLUG.test(name)) throw new Error('name must match [a-z0-9-]+')
  return { url: u, course, name }
}

/** Resizes to at most 1600 px on the long edge (never upscaling) and encodes WebP quality 80; sharp drops all metadata unless asked to keep it. */
export async function toLessonWebp(input: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  // rotate() applies the EXIF orientation first, so stripping the tag does not turn the photo sideways.
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

/** Follows redirects by hand so every hop, not just the first URL, is checked against the host allowlist before it is requested. */
export async function download(start: string, fetchImpl: typeof fetch): Promise<Buffer> {
  let url = parseContentImageArgs(start, 'x', 'x').url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    parseContentImageArgs(url.href, 'x', 'x')
    const res = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(30_000), headers: { 'User-Agent': 'PhotoAcademyContentBot/1.0 (https://github.com/apostergiakis/photo-academy-public)' } })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url)
      continue
    }
    if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)
    if (!(res.headers.get('content-type') ?? '').startsWith('image/')) throw new Error('response is not an image')
    const bytes = Buffer.from(await res.arrayBuffer())
    if (bytes.length > MAX_BYTES) throw new Error('image is larger than 25 MB')
    return bytes
  }
  throw new Error('too many redirects')
}

async function main() {
  const [url = '', course = '', name = ''] = process.argv.slice(2)
  const args = parseContentImageArgs(url, course, name)
  const tmp = await mkdtemp(join(tmpdir(), 'content-image-'))
  try {
    const original = join(tmp, 'original')
    await writeFile(original, await download(args.url.href, fetch))
    const { data, width, height } = await toLessonWebp(await readFile(original))
    const dir = join(process.cwd(), 'public', 'lessons', args.course)
    await mkdir(dir, { recursive: true })
    // 'wx' refuses to overwrite: replacing a credited photo silently would leave its figures entry describing another file.
    await writeFile(join(dir, `${args.name}.webp`), data, { flag: 'wx' })
    console.log(`wrote public/lessons/${args.course}/${args.name}.webp\nwidth: ${width}\nheight: ${height}`)
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e: unknown) => {
    console.error(`content:image failed: ${e instanceof Error ? e.message : String(e)}`)
    process.exit(1)
  })
}
