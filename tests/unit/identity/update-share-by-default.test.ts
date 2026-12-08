import { beforeEach, describe, expect, it, vi } from 'vitest'

// Contract (E2 spec §4, §7):
//   src/domains/identity/server/update-share-by-default.ts, 'use server':
//     updateShareByDefault(prev: ShareDefaultState, formData: FormData): Promise<ShareDefaultState>
//     ShareDefaultState = { status: 'idle' } | { status: 'saved'; on: boolean } | { status: 'error' }
//   src/domains/identity/server/current-share-by-default.ts (server-only, cache):
//     currentShareByDefault(): Promise<{ status: 'loaded'; on: boolean } | { status: 'error' }>
// Public endpoint (secure-coding A2): getUser() itself; getSession() is primed with a forged user to catch a trust
// in the cookie session. The setting never derives shots.is_shared (Blueprint security note).
// Red first: both exports are stubs that throw 'not implemented'.
const USER_ID = '00000000-0000-4000-8000-000000000001'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  result: { data: [] as unknown, error: null as unknown },
  calls: [] as [string, ...unknown[]][],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    // Chainable query builder: records every call; awaiting it resolves to db.result.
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

const { updateShareByDefault, currentShareByDefault } = await import('@/domains/identity')
const { revalidatePath } = await import('next/cache')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
/** Runs the action; a thrown redirect counts as a refusal and is returned as { redirect }. */
const run = (fd: unknown) =>
  updateShareByDefault({ status: 'idle' }, fd as FormData).catch((e: unknown) => {
    if (e instanceof Error && 'redirectTo' in e) return { redirect: e.redirectTo }
    throw e
  })
const wrote = () => db.calls.some(([m]) => m === 'from' || m === 'update')
const updates = () => db.calls.filter(([m]) => m === 'update').map(([, patch]) => patch)

beforeEach(() => {
  db.user = { id: USER_ID }
  db.result = { data: [{ id: USER_ID }], error: null }
  db.calls = []
  vi.mocked(revalidatePath).mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('updateShareByDefault', () => {
  it.each([
    ['true', true],
    ['false', false],
  ])("saves share_by_default %s to the signed-in user's own row and returns saved with on = %s", async (value, on) => {
    expect(await run(form({ share_by_default: value }))).toEqual({ status: 'saved', on })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(updates()).toEqual([{ share_by_default: on }]) // exactly this one column
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it('round-trips on then off: each submit writes its own value', async () => {
    expect(await run(form({ share_by_default: 'true' }))).toEqual({ status: 'saved', on: true })
    expect(await run(form({ share_by_default: 'false' }))).toEqual({ status: 'saved', on: false })
    expect(updates()).toEqual([{ share_by_default: true }, { share_by_default: false }])
  })

  it('revalidates the root layout so /me and the (app) layout’s shareByDefault prop both refresh', async () => {
    await run(form({ share_by_default: 'true' }))
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('refuses without a verified user (getUser), even when a cookie session exists, and writes nothing', async () => {
    db.user = null
    const out = await run(form({ share_by_default: 'true' }))
    expect(out).not.toMatchObject({ status: 'saved' })
    expect([{ status: 'error' }, { redirect: '/login' }]).toContainEqual(out)
    expect(wrote()).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  // Non-boolean input: every spelling that is not exactly "true" or "false" is an error and never reaches the database.
  it.each(['on', 'off', '', '1', '0', 'TRUE', 'False', ' true', 'true ', 'yes', 'null', 'true,false'])(
    'rejects the non-boolean %j and writes nothing',
    async (value) => {
      expect(await run(form({ share_by_default: value }))).toEqual({ status: 'error' })
      expect(wrote()).toBe(false)
      expect(revalidatePath).not.toHaveBeenCalled()
    },
  )

  it('rejects an oversized value and writes nothing', async () => {
    expect(await run(form({ share_by_default: 'x'.repeat(10_000) }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a missing share_by_default field and writes nothing (never treated as false)', async () => {
    expect(await run(form({}))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a File in the field and writes nothing', async () => {
    const fd = new FormData()
    fd.set('share_by_default', new File(['true'], 'true.txt'))
    expect(await run(fd)).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it.each([null, undefined, 'true', { share_by_default: 'true' }, ['share_by_default', 'true']])(
    'rejects the non-FormData argument %j and writes nothing',
    async (value) => {
      expect(await run(value)).toEqual({ status: 'error' })
      expect(wrote()).toBe(false)
    },
  )

  // ASSUMPTION (spec contradiction, reported): spec §4 and §9 say an extra key is an error and nothing is written; the
  // Blueprint testing requirement says a forged is_admin field is "ignored". Both agree on the invariant pinned here:
  // is_admin / id are never written and the caller's row is the only one targeted. Whether the request is refused or
  // saved without the extra field is the implementer's call until the owner picks one.
  it('a forged is_admin, id or owner field never reaches the update: any write is exactly { share_by_default }, on the caller’s row', async () => {
    await run(form({ share_by_default: 'true', is_admin: 'true', id: 'someone-else', owner_id: 'someone-else', is_shared: 'true' }))
    for (const patch of updates()) expect(patch).toEqual({ share_by_default: true })
    expect(db.calls).not.toContainEqual(['eq', 'id', 'someone-else'])
    expect(JSON.stringify(db.calls)).not.toContain('is_admin')
    expect(JSON.stringify(db.calls)).not.toContain('is_shared')
  })

  it('never writes to shots: the setting does not touch existing Shots', async () => {
    await run(form({ share_by_default: 'true' }))
    expect(db.calls).not.toContainEqual(['from', 'shots'])
  })

  it('returns error and does not revalidate when the update matches no row (RLS no-op)', async () => {
    db.result = { data: [], error: null }
    expect(await run(form({ share_by_default: 'true' }))).toEqual({ status: 'error' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('returns error and does not revalidate when the database fails, logging only the code', async () => {
    db.result = { data: null, error: { code: 'XX000', message: 'secret-db-text' } }
    expect(await run(form({ share_by_default: 'false' }))).toEqual({ status: 'error' })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})

describe('currentShareByDefault', () => {
  it.each([true, false])("reads the signed-in user's own share_by_default (%s) under RLS", async (on) => {
    db.result = { data: { share_by_default: on }, error: null }
    expect(await currentShareByDefault()).toEqual({ status: 'loaded', on })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(db.calls).toContainEqual(['select', 'share_by_default'])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  // ASSUMPTION (spec §7 gives no signed-out state): like currentGearProfile it may redirect to /login, or like
  // currentAppearance return the error state; it must never report loaded and must not read.
  it('signed out (getUser, even with a cookie session) is never loaded and reads nothing', async () => {
    db.user = null
    const out = await currentShareByDefault().catch((e: unknown) => (e instanceof Error && 'redirectTo' in e ? { redirect: e.redirectTo } : Promise.reject(e)))
    expect(out).not.toMatchObject({ status: 'loaded' })
    expect([{ status: 'error' }, { redirect: '/login' }]).toContainEqual(out)
    expect(db.calls.some(([m]) => m === 'from')).toBe(false)
  })

  it('returns error when the profile row is missing', async () => {
    db.result = { data: null, error: { code: 'PGRST116', message: 'no rows' } }
    expect(await currentShareByDefault()).toEqual({ status: 'error' })
  })

  it('returns error when the database fails, so the layout falls back to private and Me disables the switch', async () => {
    db.result = { data: null, error: { code: 'XX000', message: 'secret-db-text' } }
    expect(await currentShareByDefault()).toEqual({ status: 'error' })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})
