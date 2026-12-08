import { beforeEach, describe, expect, it, vi } from 'vitest'

// The action is a public endpoint (secure-coding A2): it must verify the caller with getUser() itself, since the
// proxy redirect masks a missing check in E2E. getSession() is primed with a forged user to catch an action that
// trusts the cookie session instead of verifying it.
const USER_ID = '00000000-0000-4000-8000-000000000001'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  result: { data: [] as unknown[], error: null as unknown, count: 0 as number | null },
  calls: [] as [string, ...unknown[]][],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    // Chainable query builder: records every call; awaiting it resolves to db.result.
    const builder: Record<string, unknown> = {}
    for (const m of ['update', 'eq', 'select', 'single', 'maybeSingle', 'match']) {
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

const { updateGearProfile } = await import('@/domains/identity')
const { revalidatePath } = await import('next/cache')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
/** Runs the action; a thrown redirect counts as a refusal and is returned as { redirect }. */
const run = (fd: FormData) =>
  updateGearProfile({ status: 'idle' }, fd).catch((e: unknown) => {
    if (e instanceof Error && 'redirectTo' in e) return { redirect: e.redirectTo }
    throw e
  })
const wrote = () => db.calls.some(([m]) => m === 'from' || m === 'update')

beforeEach(() => {
  db.user = { id: USER_ID }
  db.result = { data: [{ id: USER_ID, gear_profile: 'nikon-z30' }], error: null, count: 1 }
  db.calls = []
  vi.mocked(revalidatePath).mockClear()
})

describe('updateGearProfile', () => {
  it("saves a known Gear profile to the signed-in user's own row", async () => {
    expect(await run(form({ gear_profile: 'nikon-z30' }))).toEqual({ status: 'saved', slug: 'nikon-z30' })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(db.calls).toContainEqual(['update', { gear_profile: 'nikon-z30' }])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it('refuses without a verified user (getUser), even when a cookie session exists, and writes nothing', async () => {
    db.user = null
    const out = await run(form({ gear_profile: 'nikon-z30' }))
    expect(out).not.toMatchObject({ status: 'saved' })
    expect([{ status: 'error' }, { redirect: '/login' }]).toContainEqual(out)
    expect(wrote()).toBe(false)
  })

  it('rejects a well-formed but unknown Gear profile slug and writes nothing', async () => {
    expect(await run(form({ gear_profile: 'canon-r50' }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it.each(['Nikon Z30', '../x', '', 'PHONE'])('rejects the malformed slug %j and writes nothing', async (slug) => {
    expect(await run(form({ gear_profile: slug }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a missing gear_profile field and writes nothing', async () => {
    expect(await run(form({}))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('ignores extra fields: only gear_profile is written, to the caller’s row', async () => {
    await run(form({ gear_profile: 'phone', id: 'someone-else', is_admin: 'true' }))
    expect(db.calls).toContainEqual(['update', { gear_profile: 'phone' }])
    expect(db.calls).not.toContainEqual(['eq', 'id', 'someone-else'])
  })

  it('returns error when the update matches no row (RLS no-op)', async () => {
    db.result = { data: [], error: null, count: 0 }
    expect(await run(form({ gear_profile: 'phone' }))).toEqual({ status: 'error' })
  })

  it('returns error when the database fails', async () => {
    db.result = { data: null as unknown as unknown[], error: { code: 'XX000', message: 'boom' }, count: null }
    expect(await run(form({ gear_profile: 'phone' }))).toEqual({ status: 'error' })
  })
})

describe('updateGearProfile: Show all lessons (none)', () => {
  it("writes gear_profile null to the caller's own row through the user's client and returns saved with slug null", async () => {
    db.result = { data: [{ id: USER_ID, gear_profile: null }], error: null, count: 1 }
    expect(await run(form({ gear_profile: 'none' }))).toEqual({ status: 'saved', slug: null })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(db.calls).toContainEqual(['update', { gear_profile: null }])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it('revalidates /me and the /learn layout so Learn shows all lessons without a manual refresh', async () => {
    await run(form({ gear_profile: 'none' }))
    expect(revalidatePath).toHaveBeenCalledWith('/me')
    expect(revalidatePath).toHaveBeenCalledWith('/learn', 'layout')
  })

  it('refuses none without a verified user and writes nothing', async () => {
    db.user = null
    const out = await run(form({ gear_profile: 'none' }))
    expect(out).not.toMatchObject({ status: 'saved' })
    expect(wrote()).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each(['', 'NONE', 'none ', 'null', 'unknown-gear'])('rejects %j and writes nothing (never treated as null)', async (value) => {
    expect(await run(form({ gear_profile: value }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects a missing gear_profile field and writes nothing (never treated as null)', async () => {
    expect(await run(form({}))).toEqual({ status: 'error' })
    expect(db.calls).not.toContainEqual(['update', { gear_profile: null }])
    expect(wrote()).toBe(false)
  })

  it('returns error and does not revalidate when the none update matches no row (RLS no-op)', async () => {
    db.result = { data: [], error: null, count: 0 }
    expect(await run(form({ gear_profile: 'none' }))).toEqual({ status: 'error' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('updateGearProfile: picking a gear also refreshes Learn', () => {
  it('revalidates /me and the /learn layout after saving a known Gear profile', async () => {
    await run(form({ gear_profile: 'phone' }))
    expect(revalidatePath).toHaveBeenCalledWith('/me')
    expect(revalidatePath).toHaveBeenCalledWith('/learn', 'layout')
  })

  it('does not revalidate when the save is rejected', async () => {
    await run(form({ gear_profile: 'canon-r50' }))
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
