import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isPublicPath } from '@/domains/identity/domain/public-paths'

// Red first (N4): src/app/(app)/notifications/open/[id]/route.ts does not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.5, design spec N4 section 3.2, secure-coding S1). Authenticated GET only.
//   GET(request, { params: Promise<{ id: string }> })
//   1. id must be a uuid (Zod); anything else redirects to /notifications and touches nothing.
//   2. getUser() on the user-scoped client; signed out redirects to /login (a path starting /login) and touches nothing.
//   3. LOOK-UP: rpc('my_notifications') (the caller's rows only, RLS) and find that id. No row: redirect to /notifications and
//      mark nothing (another member's id, a deleted row, a stale push).
//   4. MARK + TARGET: rpc('mark_notifications_read', { p_id: <that id> }); then redirect to the target_path the DATABASE returned
//      for that row, allowed only when it is /friends, /boards or /boards/<uuid> (anything else falls back to /notifications).
//      A failed mark still redirects to the target (reading is what matters). revalidatePath('/', 'layout') after a good mark.
//   The query string is never read: no ?next=, no ?to=. The redirect is same-origin, status 307, and carries no query string.
//   Either a returned Response (NextResponse.redirect) or next/navigation's redirect() (which throws) satisfies the tests below;
//   the route may call my_notifications through an identity export (e.g. openNotification) because the Supabase client is
//   what is mocked here, not the export. Only GET is exported.
const USER = '00000000-0000-4000-8000-0000000000f2'
const BOARD = '33333333-3333-4333-8333-333333333333'
const OWN = '5b0f0d54-8a53-4a53-9d0a-1f6f0c7f2a11'
const OTHER_ID = '11111111-2222-4333-8444-555555555555'
type Err = { code: string; message: string }
type DbRow = { id: string; kind: string; actor_name: string; board_name: string | null; target_path: string; read_at: string | null; created_at: string }

const w = vi.hoisted(() => ({
  user: null as { id: string } | null,
  rows: [] as DbRow[],
  listError: null as null | Err,
  markError: null as null | Err,
  rpcs: [] as { fn: string; args: unknown }[],
  tables: [] as string[],
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: w.user }, error: w.user ? null : { message: 'no session' } }),
      getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
    },
    rpc: async (fn: string, args?: unknown) => {
      w.rpcs.push({ fn, args })
      if (fn === 'my_notifications') return w.listError ? { data: null, error: w.listError } : { data: w.rows, error: null }
      if (fn === 'mark_notifications_read') return { data: null, error: w.markError }
      return { data: null, error: { code: 'PGRST202', message: 'unknown' } }
    },
    from: (table: string) => {
      w.tables.push(table)
      throw new Error('the route must go through the my_notifications and mark_notifications_read functions')
    },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    throw new Error('the admin client must never be used here')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const route = await import('@/app/(app)/notifications/open/[id]/route')
const { revalidatePath } = await import('next/cache')

const ORIGIN = 'http://localhost:3000'
const row = (over: Partial<DbRow> = {}): DbRow => ({
  id: OWN, kind: 'friend_request', actor_name: 'apo', board_name: null, target_path: '/friends', read_at: null, created_at: '2026-10-19T11:55:00.000Z', ...over,
})

/** Runs GET and normalises a returned Response or a thrown next/navigation redirect to { status, location }. */
async function open(id: string, query = '') {
  const request = new Request(`${ORIGIN}/notifications/open/${encodeURIComponent(id)}${query}`, { headers: { host: 'localhost:3000' } })
  try {
    const res = await route.GET(request, { params: Promise.resolve({ id }) } as never)
    return { status: res.status, location: res.headers.get('location') ?? '' }
  } catch (e) {
    const digest = typeof e === 'object' && e !== null && 'digest' in e ? String((e as { digest: unknown }).digest) : ''
    const m = /^NEXT_REDIRECT;[a-z]+;([^;]*);(\d+);/.exec(digest)
    if (!m) throw e
    return { status: Number(m[2]), location: m[1] ?? '' }
  }
}
const target = (location: string) => new URL(location, ORIGIN)
const marked = () => w.rpcs.filter((r) => r.fn === 'mark_notifications_read')

beforeEach(() => {
  w.user = { id: USER }
  w.rows = [row()]
  w.listError = null
  w.markError = null
  w.rpcs = []
  w.tables = []
  vi.mocked(revalidatePath).mockClear()
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('GET /notifications/open/<id>: own row', () => {
  it.each([
    ['friend_request', '/friends'],
    ['friend_accepted', '/friends'],
    ['board_invite', '/boards'],
    ['board_shot', `/boards/${BOARD}`],
  ])('marks a %s row read with exactly its id and redirects to the database target %s', async (kind, path) => {
    w.rows = [row({ kind, target_path: path })]
    const res = await open(OWN)
    expect(res.status).toBe(307)
    expect(target(res.location).origin).toBe(ORIGIN)
    expect(target(res.location).pathname).toBe(path)
    expect(target(res.location).search).toBe('')
    expect(marked()).toHaveLength(1)
    expect(marked()[0]?.args).toEqual({ p_id: OWN })
  })

  it('looks the row up before marking it, and never marks all (no null p_id)', async () => {
    await open(OWN)
    expect(w.rpcs.map((r) => r.fn)).toEqual(['my_notifications', 'mark_notifications_read'])
    expect((marked()[0]?.args as { p_id?: unknown }).p_id).toBe(OWN)
  })

  it('finds the row among several and marks only that one', async () => {
    w.rows = [row({ id: OTHER_ID, kind: 'board_invite', target_path: '/boards' }), row({ id: OWN, target_path: '/friends' })]
    const res = await open(OWN)
    expect(target(res.location).pathname).toBe('/friends')
    expect(marked().map((m) => (m.args as { p_id: string }).p_id)).toEqual([OWN])
  })

  it('an upper-case uuid in the URL finds the same row', async () => {
    const res = await open(OWN.toUpperCase())
    expect(target(res.location).pathname).toBe('/friends')
    expect(marked()).toHaveLength(1)
  })

  it('an already read row still redirects to its target (the database keeps the first read time)', async () => {
    w.rows = [row({ read_at: '2026-10-19T11:56:00.000Z' })]
    expect(target((await open(OWN)).location).pathname).toBe('/friends')
  })

  it('revalidates the layout after a good mark, so the nav dot can clear', async () => {
    await open(OWN)
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('a failed mark still redirects to the target, logs the code only, and does not claim a revalidation', async () => {
    w.markError = { code: 'XX000', message: 'secret-db-text' }
    const res = await open(OWN)
    expect(res.status).toBe(307)
    expect(target(res.location).pathname).toBe('/friends')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})

describe('GET /notifications/open/<id>: never a query-string path', () => {
  it.each(['?next=https://evil.example', '?next=//evil.example', '?to=/boards', '?redirect=/me', '?next=%2Fadmin'])('ignores %s', async (query) => {
    const res = await open(OWN, query)
    expect(target(res.location).origin).toBe(ORIGIN)
    expect(target(res.location).pathname).toBe('/friends')
    expect(target(res.location).search).toBe('')
    expect(res.location).not.toContain('evil')
  })
})

describe('GET /notifications/open/<id>: an id that is not the caller\'s', () => {
  it('another member\'s id (the database returned none of their rows) goes to /notifications and marks nothing', async () => {
    w.rows = [row({ id: OTHER_ID })]
    const res = await open(OWN)
    expect(res.status).toBe(307)
    expect(target(res.location).pathname).toBe('/notifications')
    expect(marked()).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('an unknown or deleted row goes to /notifications and marks nothing', async () => {
    w.rows = []
    expect(target((await open(OWN)).location).pathname).toBe('/notifications')
    expect(marked()).toEqual([])
  })

  it.each(['not-a-uuid', '123', '', 'x'.repeat(5000), '5b0f0d54-8a53-4a53-9d0a-1f6f0c7f2a1', '../../etc/passwd', '%00', '<script>', `${OWN}x`])(
    'the non-uuid %j goes to /notifications without calling the database at all',
    async (id) => {
      const res = await open(id)
      expect(res.status).toBe(307)
      expect(target(res.location).pathname).toBe('/notifications')
      expect(w.rpcs).toEqual([])
    },
  )

  it('a failed look-up goes to /notifications and marks nothing', async () => {
    w.listError = { code: 'XX000', message: 'secret-db-text' }
    const res = await open(OWN)
    expect(target(res.location).pathname).toBe('/notifications')
    expect(marked()).toEqual([])
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})

describe('GET /notifications/open/<id>: only a same-origin app path ever comes back out', () => {
  it.each([
    ['an absolute URL', 'https://evil.example/x'],
    ['a scheme-relative URL', '//evil.example/x'],
    ['a javascript URL', 'javascript:alert(1)'],
    ['a path outside the notification targets', '/admin'],
    ['a Board path with a non-uuid id', '/boards/not-a-uuid'],
    ['a nested Board path', `/boards/${BOARD}/members`],
    ['a path with a query', '/friends?next=https://evil.example'],
    ['a backslash trick', '/\\evil.example'],
    ['an empty path', ''],
  ])('falls back to /notifications when the database returns %s (defence in depth)', async (_n, path) => {
    w.rows = [row({ target_path: path })]
    const res = await open(OWN)
    expect(target(res.location).origin).toBe(ORIGIN)
    expect(target(res.location).pathname).toBe('/notifications')
    expect(target(res.location).search).toBe('')
  })
})

describe('GET /notifications/open/<id>: signed out', () => {
  it('redirects to /login and calls nothing (the proxy also redirects first; this is the real check)', async () => {
    w.user = null
    const res = await open(OWN)
    expect(res.status).toBe(307)
    expect(target(res.location).pathname).toBe('/login')
    expect(w.rpcs).toEqual([])
    expect(w.tables).toEqual([])
  })

  it('a cookie session alone is not enough: the decision rests on getUser()', async () => {
    w.user = null
    await open(OWN)
    expect(JSON.stringify(w.rpcs)).not.toContain('forged-session-user')
    expect(marked()).toEqual([])
  })
})

describe('the route surface', () => {
  it('exports only GET', () => {
    expect(Object.keys(route).filter((k) => /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(k))).toEqual(['GET'])
  })

  it('is not a public path: the proxy sends a signed-out visitor to /login (characterisation, passes today)', () => {
    expect(isPublicPath(`/notifications/open/${OWN}`)).toBe(false)
    expect(isPublicPath('/notifications')).toBe(false)
  })
})
