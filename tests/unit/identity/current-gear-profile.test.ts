import { beforeEach, describe, expect, it, vi } from 'vitest'

// A2: the Me page's read verifies the user with getUser() itself; the proxy redirect masks a missing check in E2E.
// getSession() is primed with a forged user to catch a read that trusts the cookie session instead.
const USER_ID = '00000000-0000-4000-8000-000000000001'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  result: { data: null as unknown, error: null as unknown },
  calls: [] as [string, ...unknown[]][],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    // Chainable query builder: records every call; awaiting it resolves to db.result.
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'single', 'maybeSingle', 'match', 'limit']) {
      builder[m] = (...args: unknown[]) => (db.calls.push([m, ...args]), builder)
    }
    builder.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(db.result).then(ok, ko)
    return {
      auth: {
        getUser: async () => ({ data: { user: db.user }, error: db.user ? null : { message: 'no session' } }),
        getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
      },
      from: (table: string) => (db.calls.push(['from', table]), builder),
    }
  },
}))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { currentGearProfile } = await import('@/domains/identity')

beforeEach(() => {
  db.user = { id: USER_ID }
  db.result = { data: { gear_profile: 'nikon-z30' }, error: null }
  db.calls = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('currentGearProfile', () => {
  it("reads the signed-in user's own Gear profile under RLS", async () => {
    expect(await currentGearProfile()).toEqual({ status: 'loaded', slug: 'nikon-z30' })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it('returns a null slug when no Gear profile is chosen yet', async () => {
    db.result = { data: { gear_profile: null }, error: null }
    expect(await currentGearProfile()).toEqual({ status: 'loaded', slug: null })
  })

  it('redirects to /login without a verified user (getUser), even when a cookie session exists, and reads nothing', async () => {
    db.user = null
    await expect(currentGearProfile()).rejects.toMatchObject({ redirectTo: '/login' })
    expect(db.calls.some(([m]) => m === 'from')).toBe(false)
  })

  it('returns error when the profile row is missing', async () => {
    db.result = { data: null, error: { code: 'PGRST116', message: 'no rows' } }
    expect(await currentGearProfile()).toEqual({ status: 'error' })
  })

  it('returns error when the database fails', async () => {
    db.result = { data: null, error: { code: 'XX000', message: 'boom' } }
    expect(await currentGearProfile()).toEqual({ status: 'error' })
  })
})
