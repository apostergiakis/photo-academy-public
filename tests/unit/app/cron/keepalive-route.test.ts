import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const createClient = vi.fn()
vi.mock('@supabase/supabase-js', () => ({ createClient }))

const URL_ = 'http://host.docker.internal:54321'
const PUBLISHABLE = 'publishable-fixture-not-real'
const SECRET_KEY = 'secret-key-fixture-not-real'
const INVITE = 'invite-fixture-not-real-0000'
const CRON = 'cron-fixture-not-real-0000'

const rpc = vi.fn()
const from = vi.fn()

const call = async (authorization?: string) => {
  const { GET } = await import('@/app/api/cron/keepalive/route')
  const headers: Record<string, string> = authorization === undefined ? {} : { authorization }
  return GET(new Request('http://localhost/api/cron/keepalive', { headers }))
}

beforeEach(() => {
  vi.resetModules()
  createClient.mockReset()
  rpc.mockReset()
  from.mockReset()
  createClient.mockReturnValue({ rpc, from })
  rpc.mockResolvedValue({ data: 1, error: null })
  vi.stubEnv('SUPABASE_URL', URL_)
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', PUBLISHABLE)
  vi.stubEnv('SUPABASE_SECRET_KEY', SECRET_KEY)
  vi.stubEnv('INVITE_CODE', INVITE)
  vi.stubEnv('CRON_SECRET', CRON)
})

afterEach(() => vi.unstubAllEnvs())

describe('GET /api/cron/keepalive', () => {
  describe('unauthorised', () => {
    it.each([
      ['no authorization header', undefined],
      ['a wrong secret', 'Bearer wrong-secret-not-real-000'],
      ['a non-Bearer scheme', `Basic ${CRON}`],
      ['the raw secret without a scheme', CRON],
    ])('returns 401 and makes no database call for %s', async (_label, header) => {
      const res = await call(header)
      expect(res.status).toBe(401)
      expect(createClient).not.toHaveBeenCalled()
      expect(rpc).not.toHaveBeenCalled()
      expect(from).not.toHaveBeenCalled()
    })

    it('returns 401 with no database call when CRON_SECRET is not configured, even for "Bearer "', async () => {
      vi.stubEnv('CRON_SECRET', '')
      for (const header of ['Bearer ', 'Bearer undefined']) {
        const res = await call(header)
        expect(res.status).toBe(401)
      }
      expect(createClient).not.toHaveBeenCalled()
    })

    it('reveals nothing in the 401 body: no secret, no keys, no database detail', async () => {
      const res = await call('Bearer wrong-secret-not-real-000')
      const body = await res.text()
      for (const leaked of [CRON, PUBLISHABLE, SECRET_KEY, INVITE, 'wrong-secret', 'supabase', 'profiles']) {
        expect(body).not.toContain(leaked)
      }
      expect(body.length).toBeLessThan(40)
    })
  })

  describe('authorised', () => {
    it('returns 200 when keepalive() returns 1 with no error', async () => {
      const res = await call(`Bearer ${CRON}`)
      expect(res.status).toBe(200)
    })

    it('creates a stateless client with the publishable key, never the secret key', async () => {
      await call(`Bearer ${CRON}`)
      expect(createClient).toHaveBeenCalledTimes(1)
      expect(createClient).toHaveBeenCalledWith(URL_, PUBLISHABLE, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
      expect(JSON.stringify(createClient.mock.calls)).not.toContain(SECRET_KEY)
    })

    it('calls rpc("keepalive") exactly once and reads no table', async () => {
      await call(`Bearer ${CRON}`)
      expect(rpc).toHaveBeenCalledTimes(1)
      expect(rpc).toHaveBeenCalledWith('keepalive')
      expect(from).not.toHaveBeenCalled()
    })

    it.each([
      ['permission denied (42501)', { data: null, error: { code: '42501', message: 'permission denied for function keepalive' } }],
      ['a network failure', { data: null, error: { code: '', message: 'fetch failed' } }],
      ['a paused project', { data: null, error: { code: 'PGRST301', message: 'project paused' } }],
      ['a missing function', { data: null, error: { code: 'PGRST202', message: 'function not found' } }],
      ['no data and no error', { data: null, error: null }],
      ['data that is not 1', { data: 2, error: null }],
      ['data 1 alongside an error', { data: 1, error: { code: 'XX000', message: 'boom' } }],
    ])('returns 502 for %s', async (_label, result) => {
      rpc.mockResolvedValue(result)
      const res = await call(`Bearer ${CRON}`)
      expect(res.status).toBe(502)
    })

    it('returns 502 when rpc rejects', async () => {
      rpc.mockRejectedValue(new Error('socket hang up'))
      const res = await call(`Bearer ${CRON}`)
      expect(res.status).toBe(502)
    })

    it('does not echo the database error or keys in the 502 body', async () => {
      rpc.mockResolvedValue({ data: null, error: { code: '42P01', message: 'relation "profiles" does not exist' } })
      const body = await (await call(`Bearer ${CRON}`)).text()
      for (const leaked of [CRON, PUBLISHABLE, SECRET_KEY, 'relation', '42P01']) expect(body).not.toContain(leaked)
    })

    it('does not echo a thrown error message in the 502 body', async () => {
      rpc.mockRejectedValue(new Error(`connect failed ${SECRET_KEY}`))
      const body = await (await call(`Bearer ${CRON}`)).text()
      for (const leaked of [SECRET_KEY, 'connect failed']) expect(body).not.toContain(leaked)
    })
  })
})
