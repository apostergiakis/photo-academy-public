import { describe, expect, it } from 'vitest'

// ADR 0019: GoTrue's public sign-up is off, so the publishable key (public by design) cannot create accounts without the
// invite code. Publishable key only; the secret key is neither needed nor loaded.
const url = process.env.SUPABASE_URL
const anon = process.env.SUPABASE_PUBLISHABLE_KEY
if (!url || !anon) throw new Error('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set for DB tests')

const headers = { apikey: anon, 'content-type': 'application/json' }
const post = (path: string, body: unknown) =>
  fetch(`${url}/auth/v1${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
const fresh = () => ({
  email: `db_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@users.invalid`,
  password: `pw-${crypto.randomUUID()}`,
})

describe('GoTrue public sign-up (publishable key)', () => {
  it('refuses a direct sign-up with a derived .invalid address and returns no session', async () => {
    const res = await post('/signup', fresh())
    const body = (await res.json()) as Record<string, unknown>
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(body.error_code).toBe('signup_disabled')
    expect(body).not.toHaveProperty('access_token')
  })

  it('creates no user: the same credentials cannot sign in afterwards', async () => {
    const creds = fresh()
    await post('/signup', creds)
    const res = await post('/token?grant_type=password', creds)
    const body = (await res.json()) as Record<string, unknown>
    expect(res.status).toBe(400)
    expect(body.error_code).toBe('invalid_credentials')
    expect(body).not.toHaveProperty('access_token')
  })

  it('refuses a direct sign-up that sets user metadata too', async () => {
    const res = await post('/signup', { ...fresh(), data: { is_admin: true } })
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})
