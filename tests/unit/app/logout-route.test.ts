import { beforeEach, describe, expect, it, vi } from 'vitest'

// Moved from the retired auth.spec.ts (4.9): the logout route is a public endpoint with no built-in CSRF check
// (secure-coding S3). POST only, same origin only, ends this device's session.
const auth = vi.hoisted(() => ({ signOut: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signOut: auth.signOut } }) }))

const route = await import('@/app/auth/logout/route')

const post = (origin: string | null) =>
  new Request('http://localhost:3000/auth/logout', {
    method: 'POST',
    headers: { host: 'localhost:3000', ...(origin ? { origin } : {}) },
  })

beforeEach(() => auth.signOut.mockReset().mockResolvedValue({ error: null }))

describe('/auth/logout', () => {
  it('a same-origin POST ends the session on this device and redirects to /login with a relative Location', async () => {
    const res = await route.POST(post('http://localhost:3000'))
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('/login')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it.each(['https://evil.example', 'http://localhost:3001', 'null', 'not a url', null])(
    'a POST with the Origin %j is refused with 403 and the session stays',
    async (origin) => {
      const res = await route.POST(post(origin))
      expect(res.status).toBe(403)
      expect(auth.signOut).not.toHaveBeenCalled()
    },
  )

  it('exports only POST, so a GET is not allowed and cannot end a session', () => {
    expect(Object.keys(route).filter((k) => /^(GET|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(k))).toEqual([])
    expect(typeof route.POST).toBe('function')
  })
})
