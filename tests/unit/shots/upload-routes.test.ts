import { beforeEach, describe, expect, it, vi } from 'vitest'

// Routes are thin: isSameOrigin first (403, no work), JSON parse (400), call the shots server function, map the
// result code to a status. Error bodies are only { error: code }. Codes: see request-uploads.test.ts.
const shots = vi.hoisted(() => ({ requestUploads: vi.fn(), confirmUpload: vi.fn(), ownLinkCounts: vi.fn().mockResolvedValue([]) }))
vi.mock('@/domains/shots', () => shots)
// The confirm route also records progress (L7); with no links there is nothing to record.
vi.mock('@/domains/learning', () => ({ recordAssignmentProgress: vi.fn().mockResolvedValue({ ok: true }) }))

const routes = {
  '/api/uploads': { fn: shots.requestUploads, mod: await import('@/app/api/uploads/route') },
  '/api/uploads/confirm': { fn: shots.confirmUpload, mod: await import('@/app/api/uploads/confirm/route') },
}

const post = (path: string, opts: { origin?: string | null; body?: string } = {}) => {
  const origin = opts.origin === undefined ? 'http://localhost:3000' : opts.origin
  return new Request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...(origin ? { origin } : {}) },
    body: opts.body ?? JSON.stringify({ any: 'thing' }),
  })
}

const STATUS = {
  unauthenticated: 401,
  invalid: 400,
  not_found: 404,
  quota_exceeded: 409,
  rate_limited: 429,
  r2_unavailable: 503,
  r2_error: 502,
  invalid_object: 400,
  // S5: create_shot's SP001 (spin not synced yet) is retryable; the client queue backs off on any 5xx confirm.
  spin_pending: 503,
  // B3: create_shot's PB001 (Board closed, or the poster is no longer a member) is a permanent 4xx that is not 401/403/409,
  // so the client flush can tell it from sign-in and quota stops and re-post the Shot without the Board link (G9).
  board_closed: 422,
  // B3 rework: create_shot's 23503 for a cellId that is not a cell of that Board. Permanent 422, so the flush can drop only the cell.
  cell_invalid: 422,
} as const

describe.each(Object.entries(routes))('POST %s', (path, { fn, mod }) => {
  beforeEach(() => fn.mockReset().mockResolvedValue({ ok: true, shotId: 'x' }))

  it.each(['https://evil.example', 'http://localhost:3001', 'null', 'not a url', null])(
    'a request with Origin %j is refused with 403 and the function is not called',
    async (origin) => {
      const res = await mod.POST(post(path, { origin }))
      expect(res.status).toBe(403)
      expect(fn).not.toHaveBeenCalled()
    },
  )

  it('answers 403 before parsing a malformed body when the origin is foreign', async () => {
    const res = await mod.POST(post(path, { origin: 'https://evil.example', body: '{not json' }))
    expect(res.status).toBe(403)
    expect(fn).not.toHaveBeenCalled()
  })

  it.each(['{not json', '', 'undefined'])('bad JSON %j answers 400 {error:"invalid"} and the function is not called', async (body) => {
    const res = await mod.POST(post(path, { body }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid' })
    expect(fn).not.toHaveBeenCalled()
  })

  it('passes the parsed JSON body to the function untouched and answers 200 with its data on success', async () => {
    fn.mockResolvedValue({ ok: true, shotId: 'abc', uploads: [], quota: { used: 1, limit: 2000, warn: false } })
    const res = await mod.POST(post(path, { body: JSON.stringify({ hello: 'world' }) }))
    expect(fn).toHaveBeenCalledWith({ hello: 'world' })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json).toMatchObject({ shotId: 'abc', quota: { limit: 2000 } })
    expect(json).not.toHaveProperty('ok')
  })

  it.each(Object.entries(STATUS))('maps %s to %i with a generic { error } body only', async (code, status) => {
    fn.mockResolvedValue({ ok: false, error: code })
    const res = await mod.POST(post(path))
    expect(res.status).toBe(status)
    expect(await res.json()).toEqual({ error: code })
  })

  it('never forwards extra fields from a failed result (messages, keys, secrets) to the client', async () => {
    fn.mockResolvedValue({ ok: false, error: 'r2_error', message: 'R2 not configured: R2_SECRET_ACCESS_KEY', key: 'u/a/b/full' })
    const res = await mod.POST(post(path))
    expect(await res.json()).toEqual({ error: 'r2_error' })
  })
})
