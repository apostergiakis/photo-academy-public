import { beforeEach, describe, expect, it, vi } from 'vitest'

// Contract (E4): src/domains/identity/server/is-admin.ts, re-exported from the identity index:
//   isAdmin(): Promise<boolean> reads the caller's OWN profiles.is_admin under RLS (getUser, then
//   from('profiles').select('is_admin').eq('id', user.id)), the same column private.is_admin() reads in the database
//   (tests/db/admin-review-rls.test.ts pins that side). Fails closed: false when signed out (getUser, even with a cookie
//   session), on a database error, on a missing row, and for any value that is not exactly true. It never throws and
//   never logs database text. Only the answer decides what is shown; access is still RLS plus the RPC check.
const USER_ID = '00000000-0000-4000-8000-000000000001'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  result: { data: null as unknown, error: null as unknown },
  calls: [] as [string, ...unknown[]][],
  /** B6: thrown by createClient (where cookies() raises Next's dynamic-usage error during prerender). */
  clientThrows: null as unknown,
  /** B6: rejects the awaited query. */
  queryRejects: null as unknown,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    if (db.clientThrows) throw db.clientThrows
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'single', 'maybeSingle', 'limit', 'match']) {
      builder[m] = (...args: unknown[]) => (db.calls.push([m, ...args]), builder)
    }
    builder.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => (db.queryRejects ? Promise.reject(db.queryRejects) : Promise.resolve(db.result)).then(ok, ko)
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
// The real unstable_rethrow stays in place (B6): it is what recognises Next's control-flow errors by their digest.
vi.mock('next/navigation', async (orig) => ({
  ...(await orig<typeof import('next/navigation')>()),
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { isAdmin } = await import('@/domains/identity')

beforeEach(() => {
  db.user = { id: USER_ID }
  db.result = { data: { is_admin: false }, error: null }
  db.calls = []
  db.clientThrows = null
  db.queryRejects = null
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('isAdmin', () => {
  it('is true when the caller own profile says is_admin true, reading only is_admin of the caller own row', async () => {
    db.result = { data: { is_admin: true }, error: null }
    expect(await isAdmin()).toBe(true)
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(db.calls).toContainEqual(['select', 'is_admin'])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it('is false when the caller own profile says is_admin false', async () => {
    db.result = { data: { is_admin: false }, error: null }
    expect(await isAdmin()).toBe(false)
  })

  it('is false and reads nothing when signed out, even though a cookie session exists (getUser, not getSession)', async () => {
    db.user = null
    db.result = { data: { is_admin: true }, error: null }
    expect(await isAdmin()).toBe(false)
    expect(db.calls.some(([m]) => m === 'from')).toBe(false)
  })

  it('is false, without throwing and without database text in the log, when the database fails', async () => {
    db.result = { data: null, error: { code: 'XX000', message: 'secret-db-text' } }
    expect(await isAdmin()).toBe(false)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })

  it('is false when the column does not exist yet (42703) or the row is missing', async () => {
    db.result = { data: null, error: { code: '42703', message: 'column profiles.is_admin does not exist' } }
    expect(await isAdmin()).toBe(false)
    db.result = { data: null, error: null }
    expect(await isAdmin()).toBe(false)
  })

  it.each([['the string "true"', 'true'], ['the number 1', 1], ['null', null], ['an object', {}]])('is false for %s (only a real true counts)', async (_name, value) => {
    db.result = { data: { is_admin: value }, error: null }
    expect(await isAdmin()).toBe(false)
  })

  it('never writes: no update, insert or rpc is chained', async () => {
    db.result = { data: { is_admin: true }, error: null }
    await isAdmin()
    expect(db.calls.map(([m]) => m).filter((m) => ['update', 'insert', 'delete', 'upsert', 'rpc'].includes(m))).toEqual([])
  })
})

// B6 (spec §3, risk found in review): the Board page is the first page that renders isAdmin() inside a Suspense'd prerender
// path, where cookies() throws Next's dynamic-usage error. Swallowing it as "not admin" hides the signal Next uses to switch
// the route to dynamic rendering, so isAdmin rethrows Next's control-flow errors (unstable_rethrow, as app/(app)/layout.tsx does
// for its own reads) and keeps failing closed for every ordinary error. Red first: the catch swallows everything today.
describe('isAdmin: Next control-flow errors', () => {
  // The digests Next 16 puts on these errors; unstable_rethrow recognises them by digest, not by class.
  const nextErrors: [string, Error][] = [
    ['dynamic server usage', Object.assign(new Error('Dynamic server usage: Route /boards/[id] used cookies'), { digest: 'DYNAMIC_SERVER_USAGE' })],
    ['a redirect', Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/login;307;' })],
    ['notFound()', Object.assign(new Error('NEXT_HTTP_ERROR_FALLBACK;404'), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })],
  ]

  it.each(nextErrors)('rethrows %s raised while creating the client (cookies()), the very same error', async (_n, error) => {
    db.clientThrows = error
    await expect(isAdmin()).rejects.toBe(error)
  })

  it.each(nextErrors)('rethrows %s raised by the query itself', async (_n, error) => {
    db.queryRejects = error
    await expect(isAdmin()).rejects.toBe(error)
  })

  it('still fails closed (false, no throw, no message logged) for an ordinary error from the client', async () => {
    db.clientThrows = new Error('connect ECONNREFUSED secret-host:5432')
    expect(await isAdmin()).toBe(false)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-host')
  })

  it('still fails closed for an ordinary error from the query, and for a thrown non-Error', async () => {
    db.queryRejects = new TypeError('fetch failed')
    expect(await isAdmin()).toBe(false)
    db.queryRejects = 'a string'
    expect(await isAdmin()).toBe(false)
  })

  it('an error with a look-alike digest that Next does not own is still just an error: false', async () => {
    db.clientThrows = Object.assign(new Error('x'), { digest: 'SOMETHING_ELSE' })
    expect(await isAdmin()).toBe(false)
  })
})
