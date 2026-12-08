import { beforeEach, describe, expect, it, vi } from 'vitest'
import { INVALID_ZONE_NAMES } from '../../fixtures/zones/invalid-zone-names'

// Contract (S8 §5): src/domains/identity/server/home-zone.ts, 'use server':
//   saveHomeZone(zone: unknown): Promise<HomeZoneState>, clearHomeZone(): Promise<HomeZoneState>
//   HomeZoneState = { status: 'saved'; zone: string } | { status: 'cleared' } | { status: 'error' }
// and server/current-home-zone.ts (server-only, cache): homeZone(): Promise<string | null>.
// Public endpoints: getUser() itself; getSession() is primed with a forged user to catch a trust in the cookie session.
// Red first: the exports do not exist.
const USER_ID = '00000000-0000-4000-8000-000000000001'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  result: { data: [] as unknown, error: null as unknown },
  calls: [] as [string, ...unknown[]][],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const builder: Record<string, unknown> = {}
    for (const m of ['update', 'eq', 'select', 'single', 'maybeSingle', 'match', 'limit']) {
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
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { saveHomeZone, clearHomeZone, homeZone, ZONE_NAME_PATTERN, ZONE_NAME_MAX } = await import('@/domains/identity')

const wrote = () => db.calls.some(([m]) => m === 'from' || m === 'update')
const updates = () => db.calls.filter(([m]) => m === 'update').map(([, patch]) => patch)

beforeEach(() => {
  db.user = { id: USER_ID }
  db.result = { data: [{ id: USER_ID }], error: null }
  db.calls = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('saveHomeZone', () => {
  it("saves a listed zone to the signed-in user's own profile row", async () => {
    expect(await saveHomeZone('Europe/Athens')).toEqual({ status: 'saved', zone: 'Europe/Athens' })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(updates()).toEqual([{ home_timezone: 'Europe/Athens' }])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it.each([
    ['Asia/Calcutta', 'Asia/Kolkata'],
    ['Europe/Kiev', 'Europe/Kyiv'],
  ])('stores the canonical zone: %s saves %s', async (legacy, canonical) => {
    expect(await saveHomeZone(legacy)).toEqual({ status: 'saved', zone: canonical })
    expect(updates()).toEqual([{ home_timezone: canonical }])
  })

  it('rejects a well-formed zone that is not in the list and writes nothing', async () => {
    expect(await saveHomeZone('Mars/Olympus')).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it.each(['UTC', 'Etc/UTC', '__proto__', 'constructor', 'toString'])('rejects %j and writes nothing', async (name) => {
    expect(await saveHomeZone(name)).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it.each([null, undefined, 42, {}, [], ['Europe/Athens'], true, { zone: 'Europe/Athens' }])(
    'rejects the non-string %j and writes nothing',
    async (v) => {
      expect(await saveHomeZone(v)).toEqual({ status: 'error' })
      expect(wrote()).toBe(false)
    },
  )

  it.each(INVALID_ZONE_NAMES.map((n) => [n]))('rejects the invalid name %j and writes nothing', async (name) => {
    expect(await saveHomeZone(name)).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('agrees with the database CHECK: every shared invalid name fails the pattern or the length cap', () => {
    for (const name of INVALID_ZONE_NAMES) {
      expect(!ZONE_NAME_PATTERN.test(name) || name.length > ZONE_NAME_MAX, JSON.stringify(name)).toBe(true)
    }
  })

  it('refuses without a verified user (getUser), even when a cookie session exists, and writes nothing', async () => {
    db.user = null
    const out = await saveHomeZone('Europe/Athens').catch((e: unknown) =>
      e instanceof Error && 'redirectTo' in e ? { redirect: e.redirectTo } : Promise.reject(e),
    )
    expect(out).not.toMatchObject({ status: 'saved' })
    expect([{ status: 'error' }, { redirect: '/login' }]).toContainEqual(out)
    expect(wrote()).toBe(false)
  })

  it('ignores extra arguments: only home_timezone is written, to the caller’s row', async () => {
    const loose = saveHomeZone as unknown as (...args: unknown[]) => ReturnType<typeof saveHomeZone>
    await loose('Europe/Athens', { id: 'someone-else', is_admin: true }, 'x')
    expect(updates()).toEqual([{ home_timezone: 'Europe/Athens' }])
    expect(db.calls).not.toContainEqual(['eq', 'id', 'someone-else'])
  })

  it('returns error when the update matches no row (RLS no-op)', async () => {
    db.result = { data: [], error: null }
    expect(await saveHomeZone('Europe/Athens')).toEqual({ status: 'error' })
  })

  it('returns error when the database fails, without leaking its details', async () => {
    db.result = { data: null, error: { code: '23514', message: 'check violation on secret_constraint' } }
    const out = await saveHomeZone('Europe/Athens')
    expect(out).toEqual({ status: 'error' })
    expect(JSON.stringify(out)).not.toContain('secret_constraint')
  })
})

describe('clearHomeZone', () => {
  it("writes null to the signed-in user's own profile row", async () => {
    expect(await clearHomeZone()).toEqual({ status: 'cleared' })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(updates()).toEqual([{ home_timezone: null }])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it('ignores extra arguments', async () => {
    const loose = clearHomeZone as unknown as (...args: unknown[]) => ReturnType<typeof clearHomeZone>
    await loose({ id: 'someone-else' })
    expect(updates()).toEqual([{ home_timezone: null }])
    expect(db.calls).not.toContainEqual(['eq', 'id', 'someone-else'])
  })

  it('refuses without a verified user (getUser) and writes nothing', async () => {
    db.user = null
    const out = await clearHomeZone().catch((e: unknown) =>
      e instanceof Error && 'redirectTo' in e ? { redirect: e.redirectTo } : Promise.reject(e),
    )
    expect(out).not.toMatchObject({ status: 'cleared' })
    expect([{ status: 'error' }, { redirect: '/login' }]).toContainEqual(out)
    expect(wrote()).toBe(false)
  })

  it('returns error when the update matches no row (RLS no-op)', async () => {
    db.result = { data: [], error: null }
    expect(await clearHomeZone()).toEqual({ status: 'error' })
  })

  it('returns error when the database fails', async () => {
    db.result = { data: null, error: { code: '42501', message: 'permission denied' } }
    expect(await clearHomeZone()).toEqual({ status: 'error' })
  })
})

describe('homeZone', () => {
  it("reads only home_timezone of the verified user's own row", async () => {
    db.result = { data: { home_timezone: 'Europe/Athens' }, error: null }
    expect(await homeZone()).toBe('Europe/Athens')
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(db.calls).toContainEqual(['select', 'home_timezone'])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
    expect(db.calls).not.toContainEqual(['eq', 'id', 'forged-session-user'])
  })

  it('returns null for a stored well-formed name that is not a listed zone (the CHECK accepts it, PostgREST can write it)', async () => {
    db.result = { data: { home_timezone: 'Mars/Olympus' }, error: null }
    expect(await homeZone()).toBeNull()
  })

  it('returns the canonical zone for a stored legacy alias', async () => {
    db.result = { data: { home_timezone: 'Asia/Calcutta' }, error: null }
    expect(await homeZone()).toBe('Asia/Kolkata')
  })

  it('returns null when no zone is set', async () => {
    db.result = { data: { home_timezone: null }, error: null }
    expect(await homeZone()).toBeNull()
  })

  it('returns null when signed out, without reading the database', async () => {
    db.user = null
    expect(await homeZone()).toBeNull()
    expect(db.calls).toEqual([])
  })

  it('returns null on a database error and logs the code only', async () => {
    db.result = { data: null, error: { code: 'XX000', message: 'leaky internal detail' } }
    expect(await homeZone()).toBeNull()
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(logged).toContain('XX000')
    expect(logged).not.toContain('leaky internal detail')
  })
})
