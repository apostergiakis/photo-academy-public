import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'

// Real r2.ts, fake env, fake fetch: nothing leaves the process. All credentials below are made up.
const SECRET = 'fake-secret-value-do-not-leak-0123456789'
const KEY_ID = 'AKFAKEKEYID0123'
const OWNER = '00000000-0000-4000-8000-000000000001'
const SHOT = '11111111-1111-4111-8111-111111111111'
const { full: FULL_KEY } = shotKeys(OWNER, SHOT)

const fetchMock = vi.fn()
const setEnv = () => {
  vi.stubEnv('R2_ACCOUNT_ID', 'acct')
  vi.stubEnv('R2_BUCKET', 'bucket')
  vi.stubEnv('R2_ACCESS_KEY_ID', KEY_ID)
  vi.stubEnv('R2_SECRET_ACCESS_KEY', SECRET)
  // serverEnv() requires these; stubbed so an implementation reading through it still boots.
  vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'fake-publishable-key')
  vi.stubEnv('INVITE_CODE', 'fake-invite-code-0123456789')
}

beforeEach(() => {
  setEnv()
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-16T10:05:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const r2 = () => import('@/domains/shots/server/r2')
const q = (url: string, name: string) => new URL(url).searchParams.get(name)
const calledWith = () => {
  const [input] = fetchMock.mock.calls.at(-1) as [Request | string, RequestInit?]
  return input instanceof Request ? { method: input.method, url: new URL(input.url) } : { method: 'GET', url: new URL(input) }
}

describe('r2Config', () => {
  it('does not throw when all four R2 variables are set', async () => {
    const m = await r2()
    expect(() => m.r2Config()).not.toThrow()
  })

  it('names every missing variable and none of the present values', async () => {
    delete process.env.R2_BUCKET
    delete process.env.R2_ACCESS_KEY_ID
    const m = await r2()
    let message = ''
    try {
      m.r2Config()
    } catch (e) {
      message = (e as Error).message
    }
    expect(message).toMatch(/R2 not configured/)
    expect(message).toContain('R2_BUCKET')
    expect(message).toContain('R2_ACCESS_KEY_ID')
    expect(message).not.toContain('R2_ACCOUNT_ID')
    expect(message).not.toContain('R2_SECRET_ACCESS_KEY')
    expect(message).not.toContain(SECRET)
    expect(message).not.toContain(KEY_ID)
    expect(message).not.toContain('acct')
  })

  it('treats an empty string as missing', async () => {
    vi.stubEnv('R2_SECRET_ACCESS_KEY', '')
    const m = await r2()
    expect(() => m.r2Config()).toThrow(/R2_SECRET_ACCESS_KEY/)
  })

  it('makes signPut, signGet, head and remove fail with the not-configured error when a variable is missing', async () => {
    delete process.env.R2_ACCOUNT_ID
    const m = await r2()
    await expect(m.signPut(FULL_KEY, 'image/webp', 10)).rejects.toThrow(/R2 not configured: .*R2_ACCOUNT_ID/)
    await expect(m.signGet(FULL_KEY)).rejects.toThrow(/R2 not configured/)
    await expect(m.head(FULL_KEY)).rejects.toThrow(/R2 not configured/)
    await expect(m.remove(FULL_KEY)).rejects.toThrow(/R2 not configured/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('signPut', () => {
  it('signs the bucket path for the key on the account endpoint, valid 600 s', async () => {
    const m = await r2()
    const url = await m.signPut(FULL_KEY, 'image/webp', 12345)
    const u = new URL(url)
    expect(u.protocol).toBe('https:')
    expect(u.host).toBe('acct.r2.cloudflarestorage.com')
    expect(u.pathname).toBe(`/bucket/u/${OWNER}/${SHOT}/full`)
    expect(u.searchParams.get('X-Amz-Expires')).toBe('600')
    expect(u.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256')
    expect(u.searchParams.get('X-Amz-Credential')).toBe(`${KEY_ID}/20261016/auto/s3/aws4_request`)
    expect(u.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/)
  })

  it('binds host, content-type and content-length into the signature', async () => {
    const m = await r2()
    const headers = (q(await m.signPut(FULL_KEY, 'image/webp', 12345), 'X-Amz-SignedHeaders') ?? '').split(';')
    expect(headers).toEqual(expect.arrayContaining(['host', 'content-type', 'content-length']))
  })

  it('changes the signature when the declared byte count or content type changes', async () => {
    const m = await r2()
    const sig = async (type: string, bytes: number) => q(await m.signPut(FULL_KEY, type, bytes), 'X-Amz-Signature')
    const base = await sig('image/webp', 100)
    expect(await sig('image/webp', 101)).not.toBe(base)
    expect(await sig('image/jpeg', 100)).not.toBe(base)
  })

  it('never puts the secret in the URL and makes no network call', async () => {
    const m = await r2()
    expect(await m.signPut(FULL_KEY, 'image/webp', 1)).not.toContain(SECRET)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('signGet', () => {
  it('signs a GET for the key, valid 3600 s, with a floored X-Amz-Date', async () => {
    vi.setSystemTime(new Date('2026-10-16T10:47:13Z'))
    const m = await r2()
    const url = await m.signGet(FULL_KEY)
    const u = new URL(url)
    expect(u.host).toBe('acct.r2.cloudflarestorage.com')
    expect(u.pathname).toBe(`/bucket/u/${OWNER}/${SHOT}/full`)
    expect(u.searchParams.get('X-Amz-Expires')).toBe('3600')
    expect(u.searchParams.get('X-Amz-Date')).toBe('20261016T103000Z')
    expect(url).not.toContain(SECRET)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns the identical URL for two calls inside one 30-minute window', async () => {
    const m = await r2()
    vi.setSystemTime(new Date('2026-10-16T10:00:00Z'))
    const first = await m.signGet(FULL_KEY)
    vi.setSystemTime(new Date('2026-10-16T10:29:59Z'))
    expect(await m.signGet(FULL_KEY)).toBe(first)
  })

  it('returns a different URL in the next window, and a different one per key', async () => {
    const m = await r2()
    vi.setSystemTime(new Date('2026-10-16T10:29:59Z'))
    const first = await m.signGet(FULL_KEY)
    expect(await m.signGet(shotKeys(OWNER, SHOT).thumb)).not.toBe(first)
    vi.setSystemTime(new Date('2026-10-16T10:30:00Z'))
    const next = await m.signGet(FULL_KEY)
    expect(next).not.toBe(first)
    expect(q(next, 'X-Amz-Date')).toBe('20261016T103000Z')
  })
})

describe('head', () => {
  it('returns content type and byte size on 200, using a HEAD request on the object URL', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200, headers: { 'content-type': 'image/webp', 'content-length': '1234' } }))
    const m = await r2()
    expect(await m.head(FULL_KEY)).toEqual({ contentType: 'image/webp', bytes: 1234 })
    const sent = calledWith()
    expect(sent.method).toBe('HEAD')
    expect(sent.url.host).toBe('acct.r2.cloudflarestorage.com')
    expect(sent.url.pathname).toBe(`/bucket/${FULL_KEY}`)
  })

  it('returns null on 404', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }))
    expect(await (await r2()).head(FULL_KEY)).toBeNull()
  })

  it('throws on 500 without leaking credentials in the message', async () => {
    fetchMock.mockResolvedValue(new Response('boom', { status: 500 }))
    const err = await (await r2()).head(FULL_KEY).catch((e: unknown) => e)
    expect(fetchMock).toHaveBeenCalledTimes(1) // it asked R2; the throw is the 500, not a missing implementation
    expect(err).toBeInstanceOf(Error)
    expect(String((err as Error).message)).not.toContain(SECRET)
    expect(String((err as Error).message)).not.toContain(KEY_ID)
  })

  it('throws (not null) on 403', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }))
    await expect((await r2()).head(FULL_KEY)).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  const headWith = async (headers: Record<string, string>) => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200, headers: { 'content-type': 'image/webp', ...headers } }))
    const err = await (await r2()).head(FULL_KEY).catch((e: unknown) => e)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(err).toBeInstanceOf(Error)
    expect(String((err as Error).message)).not.toContain(SECRET)
    expect(String((err as Error).message)).not.toContain(KEY_ID)
  }

  it('throws on a 200 with a non-numeric content-length, without leaking credentials', () => headWith({ 'content-length': 'abc' }))

  it('throws on a 200 without a content-length, without leaking credentials', () => headWith({}))

  it('propagates a network failure as a throw without leaking credentials', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    const err = await (await r2()).head(FULL_KEY).catch((e: unknown) => e)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(err).toBeInstanceOf(Error)
    expect(String((err as Error).message)).not.toContain(SECRET)
  })
})

describe('remove', () => {
  it.each([204, 404])('resolves on %i using a DELETE on the object URL', async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }))
    await expect((await r2()).remove(FULL_KEY)).resolves.toBeUndefined()
    expect(calledWith().method).toBe('DELETE')
    expect(calledWith().url.pathname).toBe(`/bucket/${FULL_KEY}`)
  })

  it('throws on 500 without leaking credentials in the message', async () => {
    fetchMock.mockResolvedValue(new Response('boom', { status: 500 }))
    const err = await (await r2()).remove(FULL_KEY).catch((e: unknown) => e)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(err).toBeInstanceOf(Error)
    expect(String((err as Error).message)).not.toContain(SECRET)
    expect(String((err as Error).message)).not.toContain(KEY_ID)
  })
})
