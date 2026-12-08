import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { download, parseContentImageArgs, toLessonWebp } from '../../../scripts/content-image'

describe('parseContentImageArgs', () => {
  it.each([
    ['https://images.unsplash.com/photo-123?w=2000'],
    ['https://images.pexels.com/photos/1/pexels-photo-1.jpeg'],
    ['https://upload.wikimedia.org/wikipedia/commons/a/ab/Tracks.jpg'],
  ])('accepts the allowed host %s', (url) => {
    expect(() => parseContentImageArgs(url, 'composition', 'leading-lines-tracks')).not.toThrow()
  })
  it.each([
    ['https://example.com/x.jpg'],
    ['https://images.unsplash.com.evil.example/x.jpg'],
    ['https://evil.example/images.unsplash.com/x.jpg'],
    ['https://images.unsplash.com@evil.example/x.jpg'],
    ['https://unsplash.com/photos/abc123'],
    ['https://commons.wikimedia.org/wiki/File:X.jpg'],
    ['http://images.unsplash.com/photo-123'],
    ['ftp://images.unsplash.com/photo-123'],
    ['file:///etc/passwd'],
    ['javascript:alert(1)'],
    ['https://127.0.0.1/x.jpg'],
    ['not a url'],
    [''],
  ])('refuses the URL %s', (url) => {
    expect(() => parseContentImageArgs(url, 'composition', 'x')).toThrow()
  })
  it.each([['../x'], ['a/b'], ['A'], ['x.webp'], ['x y'], [''], ['-x/../y'], ['x\\y'], ['ünï']])('refuses the name %j', (name) => {
    expect(() => parseContentImageArgs('https://images.unsplash.com/photo-1', 'composition', name)).toThrow()
  })
  it.each([['../x'], ['a/b'], ['Composition'], [''], ['..'], ['c/..']])('refuses the course slug %j', (course) => {
    expect(() => parseContentImageArgs('https://images.unsplash.com/photo-1', course, 'x')).toThrow()
  })
})

const jpeg = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#a33' } })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'secret-owner', Artist: 'someone' } })
    .toBuffer()

describe('toLessonWebp', () => {
  it('resizes a 3000x2000 landscape JPEG to a 1600x1067 WebP', async () => {
    const out = await toLessonWebp(await jpeg(3000, 2000))
    expect(out).toMatchObject({ width: 1600, height: 1067 })
    const meta = await sharp(out.data).metadata()
    expect(meta).toMatchObject({ format: 'webp', width: 1600, height: 1067 })
  })
  it('caps the long edge of a portrait JPEG at 1600', async () => {
    const out = await toLessonWebp(await jpeg(2000, 3000))
    expect(out).toMatchObject({ width: 1067, height: 1600 })
  })
  it('never upscales a small image', async () => {
    const out = await toLessonWebp(await jpeg(800, 600))
    expect(out).toMatchObject({ width: 800, height: 600 })
  })
  it('strips EXIF, XMP and ICC metadata (the input really carries EXIF)', async () => {
    const input = await jpeg(3000, 2000)
    expect((await sharp(input).metadata()).exif).toBeDefined()
    const meta = await sharp((await toLessonWebp(input)).data).metadata()
    expect(meta.exif).toBeUndefined()
    expect(meta.xmp).toBeUndefined()
    expect(meta.icc).toBeUndefined()
  })
  it('reports the width and height of the bytes it returns', async () => {
    const out = await toLessonWebp(await jpeg(2500, 1000))
    const meta = await sharp(out.data).metadata()
    expect([out.width, out.height]).toEqual([meta.width, meta.height])
  })
  it('rejects input that is not an image', async () => {
    await expect(toLessonWebp(Buffer.from('not an image'))).rejects.toThrow()
  })
})

describe('download (stub fetch, no network)', () => {
  const OK = 'https://images.unsplash.com/photo-1'
  const redirect = (location: string, status = 302) => new Response(null, { status, headers: { location } })
  const image = (bytes: Uint8Array<ArrayBuffer> | string = 'jpeg-bytes', type = 'image/jpeg') => new Response(bytes, { status: 200, headers: { 'content-type': type } })
  const stub = (...responses: (Response | (() => Response))[]) => {
    const calls: string[] = []
    let i = 0
    const fetchImpl = (async (input: Parameters<typeof fetch>[0]) => {
      calls.push(String(input instanceof Request ? input.url : input))
      const next = responses[Math.min(i++, responses.length - 1)]
      return typeof next === 'function' ? next() : next
    }) as typeof fetch
    return { fetchImpl, calls }
  }

  it('returns the bytes of a 200 image/jpeg response', async () => {
    const { fetchImpl, calls } = stub(image('hello-bytes'))
    const out = await download(OK, fetchImpl)
    expect(out.toString()).toBe('hello-bytes')
    expect(calls).toHaveLength(1)
  })
  it('follows a relative Location resolved against the allowed host', async () => {
    const { fetchImpl, calls } = stub(redirect('/photo-2?w=1600'), image())
    await download(OK, fetchImpl)
    expect(calls).toEqual([OK, 'https://images.unsplash.com/photo-2?w=1600'])
  })
  it('follows a redirect between allowed hosts', async () => {
    const { fetchImpl, calls } = stub(redirect('https://images.pexels.com/photos/1.jpeg'), image())
    await download(OK, fetchImpl)
    expect(calls).toHaveLength(2)
  })
  it('refuses a 302 to a non-allowlisted https host, requesting it never', async () => {
    const { fetchImpl, calls } = stub(redirect('https://evil.example/x.jpg'), image())
    await expect(download(OK, fetchImpl)).rejects.toThrow()
    expect(calls).toHaveLength(1)
  })
  it('refuses a 302 to http:// on an allowed host before a second request', async () => {
    const { fetchImpl, calls } = stub(redirect('http://images.unsplash.com/photo-2'), image())
    await expect(download(OK, fetchImpl)).rejects.toThrow()
    expect(calls).toHaveLength(1)
  })
  it('refuses a redirect to an internal address', async () => {
    const { fetchImpl, calls } = stub(redirect('https://127.0.0.1/x.jpg'), image())
    await expect(download(OK, fetchImpl)).rejects.toThrow()
    expect(calls).toHaveLength(1)
  })
  it('refuses more than 5 redirect hops', async () => {
    const { fetchImpl, calls } = stub(() => redirect('/loop'))
    await expect(download(OK, fetchImpl)).rejects.toThrow(/redirect/i)
    expect(calls.length).toBeLessThanOrEqual(6)
  })
  it('allows exactly 5 redirect hops', async () => {
    const { fetchImpl } = stub(...Array.from({ length: 5 }, () => () => redirect('/next')), image())
    await expect(download(OK, fetchImpl)).resolves.toBeInstanceOf(Buffer)
  })
  it.each([['text/html'], ['application/json'], ['']])('refuses the content-type %j', async (type) => {
    const { fetchImpl } = stub(new Response('x', { status: 200, headers: type ? { 'content-type': type } : {} }))
    await expect(download(OK, fetchImpl)).rejects.toThrow()
  })
  it('refuses a non-2xx response', async () => {
    const { fetchImpl } = stub(new Response('nope', { status: 404, headers: { 'content-type': 'image/jpeg' } }))
    await expect(download(OK, fetchImpl)).rejects.toThrow()
  })
  it('refuses a body over 25 MB and accepts one at exactly 25 MB', async () => {
    const MB = 1024 * 1024
    await expect(download(OK, stub(image(new Uint8Array(25 * MB + 1))).fetchImpl)).rejects.toThrow()
    await expect(download(OK, stub(image(new Uint8Array(25 * MB))).fetchImpl)).resolves.toHaveLength(25 * MB)
  })
  it('refuses a start URL outside the allowlist without calling fetch', async () => {
    const { fetchImpl, calls } = stub(image())
    await expect(download('https://evil.example/x.jpg', fetchImpl)).rejects.toThrow()
    expect(calls).toHaveLength(0)
  })
})
