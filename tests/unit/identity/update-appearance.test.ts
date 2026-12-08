import { beforeEach, describe, expect, it, vi } from 'vitest'

// Contract (spec 4.5 §3, §4): src/domains/identity/server/update-appearance.ts, 'use server', exported from the index:
//   updateAppearance(prev: AppearanceState, formData: FormData): Promise<AppearanceState>
//   AppearanceState = { status: 'idle' } | { status: 'saved'; field: 'accent' | 'scheme'; value: string } | { status: 'error' }
// One field per submit (theme_accent XOR theme_scheme); writes only that column, only to the caller's row; then
// revalidatePath('/', 'layout') so <html> re-renders with the new attribute.
// The action is a public endpoint (secure-coding A2/S1): getUser() itself; getSession() is primed with a forged
// user to catch an action that trusts the cookie session. Red first: the export does not exist.
const USER_ID = '00000000-0000-4000-8000-000000000001'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  result: { data: [] as unknown[], error: null as unknown, count: 0 as number | null },
  calls: [] as [string, ...unknown[]][],
}))
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }))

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
vi.mock('next/cache', () => ({ revalidatePath: cache.revalidatePath, revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { updateAppearance } = await import('@/domains/identity')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
/** Runs the action; a thrown redirect counts as a refusal and is returned as { redirect }. */
const run = (fd: FormData) =>
  updateAppearance({ status: 'idle' }, fd).catch((e: unknown) => {
    if (e instanceof Error && 'redirectTo' in e) return { redirect: e.redirectTo }
    throw e
  })
const wrote = () => db.calls.some(([m]) => m === 'from' || m === 'update')
const updates = () => db.calls.filter(([m]) => m === 'update').map(([, patch]) => patch)

beforeEach(() => {
  db.user = { id: USER_ID }
  db.result = { data: [{ id: USER_ID }], error: null, count: 1 }
  db.calls = []
  cache.revalidatePath.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('updateAppearance', () => {
  it.each(['system', 'light', 'dark'])("saves the scheme %j to the signed-in user's own row", async (value) => {
    expect(await run(form({ theme_scheme: value }))).toEqual({ status: 'saved', field: 'scheme', value })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(updates()).toEqual([{ theme_scheme: value }])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it.each(['ink', 'vermilion', 'cobalt'])("saves the accent %j to the signed-in user's own row", async (value) => {
    expect(await run(form({ theme_accent: value }))).toEqual({ status: 'saved', field: 'accent', value })
    expect(updates()).toEqual([{ theme_accent: value }])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it('revalidates the root layout after a save, so <html> carries the new attribute on every page', async () => {
    await run(form({ theme_scheme: 'dark' }))
    expect(cache.revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('refuses without a verified user (getUser), even when a cookie session exists, and writes nothing', async () => {
    db.user = null
    const out = await run(form({ theme_scheme: 'dark' }))
    expect(out).not.toMatchObject({ status: 'saved' })
    expect([{ status: 'error' }, { redirect: '/login' }]).toContainEqual(out)
    expect(wrote()).toBe(false)
    expect(cache.revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    { theme_scheme: 'auto' },
    { theme_scheme: 'Dark' },
    { theme_scheme: '' },
    { theme_scheme: 'ink' },
    { theme_accent: 'red' },
    { theme_accent: 'Ink' },
    { theme_accent: '' },
    { theme_accent: 'dark' },
    { theme_accent: '__proto__' },
  ] as Record<string, string>[])('rejects the value %j and writes nothing', async (fields) => {
    expect(await run(form(fields))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects an oversized value and writes nothing', async () => {
    expect(await run(form({ theme_accent: 'x'.repeat(10_000) }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a submit with neither field and writes nothing', async () => {
    expect(await run(form({}))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a submit with both fields (one field per submit) and writes nothing', async () => {
    expect(await run(form({ theme_scheme: 'dark', theme_accent: 'cobalt' }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('ignores extra fields: only the chosen theme column is written, to the caller’s row', async () => {
    await run(form({ theme_accent: 'cobalt', id: 'someone-else', gear_profile: 'phone', is_admin: 'true' }))
    expect(updates()).toEqual([{ theme_accent: 'cobalt' }])
    expect(db.calls).not.toContainEqual(['eq', 'id', 'someone-else'])
  })

  it('returns error when the update matches no row (RLS no-op)', async () => {
    db.result = { data: [], error: null, count: 0 }
    expect(await run(form({ theme_scheme: 'dark' }))).toEqual({ status: 'error' })
    expect(cache.revalidatePath).not.toHaveBeenCalled()
  })

  it('returns error when the database fails, without leaking its details', async () => {
    db.result = { data: null as unknown as unknown[], error: { code: '23514', message: 'check violation' }, count: null }
    expect(await run(form({ theme_scheme: 'dark' }))).toEqual({ status: 'error' })
  })
})
