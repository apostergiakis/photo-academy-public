import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N4): src/domains/identity/server/notifications.ts does not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.5, design spec N4 sections 3, 4, 7). All three read or write under the signed-in
// user's session (RLS applies); the admin client throws if touched; getUser() decides identity (getSession is primed with a
// forged user); logs carry an error code only. They may be split across files for 'use server'; the import path here is
// '@/domains/identity/server/notifications'.
//   myNotifications(): Promise<{ status: 'loaded'; rows: NotificationRowModel[] } | { status: 'error' }>
//     rpc('my_notifications') with no arguments; rows are mapped by notificationRows() (six keys, no target_path, no actor id).
//     Signed out, an rpc error or a throw is { status: 'error' } (the page turns that into its error boundary).
//   hasUnreadNotifications(): Promise<boolean>
//     N4 round 1 (CR-M1): exactly from('notifications').select('id').is('read_at', null).limit(1) under the user's session
//     (RLS: own rows; the column grant covers id and read_at), and the answer is data.length > 0. It never calls
//     rpc('my_notifications') (that returns every row, with names, on every navigation). false for none or signed out. A failed
//     read THROWS, so the layout's fail-soft wrapper turns it into null and the dot hides (spec 3.3).
//   markAllNotificationsReadAction(prev, formData): Promise<{ status: 'idle' } | { status: 'done' } | { status: 'error' }>
//     ('use server') rpc('mark_notifications_read') for ALL of the caller's rows: no p_id (a forged id or p_id field is
//     ignored); revalidatePath('/', 'layout') after success only; signed out or an rpc error is { status: 'error' }.
const USER = '00000000-0000-4000-8000-0000000000f1'
const NOW = Date.UTC(2026, 9, 19, 12)
const iso = (ms: number) => new Date(NOW - ms).toISOString()
type Err = { code: string; message: string }
type DbRow = { id: string; kind: string; actor_name: string | null; board_name: string | null; target_path: string | null; read_at: string | null; created_at: string }

const w = vi.hoisted(() => ({
  user: null as { id: string } | null,
  rows: [] as DbRow[],
  readError: null as null | Err,
  markError: null as null | Err,
  rpcs: [] as { fn: string; args: unknown }[],
  tables: [] as string[],
  chains: [] as [string, ...unknown[]][][],
  admin: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: w.user }, error: w.user ? null : { message: 'no session' } }),
      getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
    },
    rpc: async (fn: string, args?: unknown) => {
      w.rpcs.push({ fn, args })
      if (fn === 'my_notifications') return w.readError ? { data: null, error: w.readError } : { data: w.rows, error: null }
      if (fn === 'mark_notifications_read') return { data: null, error: w.markError }
      return { data: null, error: { code: 'PGRST202', message: 'unknown function' } }
    },
    from: (table: string) => {
      w.tables.push(table)
      const chain: [string, ...unknown[]][] = []
      w.chains.push(chain)
      let unreadOnly = false
      let limit = Infinity
      const b: Record<string, unknown> = {}
      b.select = (...a: unknown[]) => (chain.push(['select', ...a]), b)
      b.is = (col: string, val: unknown) => (chain.push(['is', col, val]), (unreadOnly = col === 'read_at' && val === null), b)
      b.limit = (n: number) => (chain.push(['limit', n]), (limit = n), b)
      for (const m of ['eq', 'neq', 'order', 'range', 'gte', 'gt']) b[m] = (...a: unknown[]) => (chain.push([m, ...a]), b)
      b.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => {
        if (table !== 'notifications') return Promise.resolve({ data: null, error: { code: '42P01', message: 'no table' } }).then(ok, ko)
        if (w.readError) return Promise.resolve({ data: null, error: w.readError }).then(ok, ko)
        const hit = w.rows.filter((r) => !unreadOnly || r.read_at === null).slice(0, limit)
        return Promise.resolve({ data: hit.map((r) => ({ id: r.id })), error: null }).then(ok, ko)
      }
      return b
    },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: w.admin }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { myNotifications, hasUnreadNotifications, markAllNotificationsReadAction } = await import('@/domains/identity/server/notifications')
const { revalidatePath } = await import('next/cache')

const ID1 = '5b0f0d54-8a53-4a53-9d0a-1f6f0c7f2a11'
const ID2 = '11111111-2222-4333-8444-555555555555'
const dbRow = (over: Partial<DbRow> = {}): DbRow => ({
  id: ID1, kind: 'friend_request', actor_name: 'apo', board_name: null, target_path: '/friends', read_at: null, created_at: iso(5 * 60_000), ...over,
})
const logged = () => JSON.stringify((['error', 'warn', 'log', 'info'] as const).flatMap((m) => vi.mocked(console[m]).mock.calls))
const form = (fields: Record<string, string> = {}) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

beforeEach(() => {
  w.user = { id: USER }
  w.rows = [dbRow()]
  w.readError = null
  w.markError = null
  w.rpcs = []
  w.tables = []
  w.chains = []
  w.admin.mockReset().mockImplementation(() => {
    throw new Error('the admin client must never be used here')
  })
  vi.mocked(revalidatePath).mockClear()
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('myNotifications', () => {
  it('reads my_notifications under the session and returns the mapped rows, newest first as the database gave them', async () => {
    w.rows = [
      dbRow({ id: ID1, kind: 'board_shot', board_name: 'Weekend Bingo', target_path: '/boards/abc', created_at: iso(60_000) }),
      dbRow({ id: ID2, kind: 'friend_accepted', actor_name: 'maria', read_at: iso(1000), created_at: iso(86_400_000) }),
    ]
    const out = await myNotifications()
    expect(out).toEqual({
      status: 'loaded',
      rows: [
        { id: ID1, kind: 'board_shot', sentence: 'apo posted a shot to Weekend Bingo', href: `/notifications/open/${ID1}`, unread: true, createdAt: w.rows[0]?.created_at },
        { id: ID2, kind: 'friend_accepted', sentence: 'maria accepted your friend request', href: `/notifications/open/${ID2}`, unread: false, createdAt: w.rows[1]?.created_at },
      ],
    })
    expect(w.rpcs.map((r) => r.fn)).toEqual(['my_notifications'])
  })

  it('no row means an empty loaded list, not an error', async () => {
    w.rows = []
    expect(await myNotifications()).toEqual({ status: 'loaded', rows: [] })
  })

  it('never lets target_path or another id reach the caller of the page', async () => {
    w.rows = [dbRow({ target_path: '/boards/secret-board-id' })]
    expect(JSON.stringify(await myNotifications())).not.toContain('secret-board-id')
  })

  it('signed out is an error and reads nothing (getUser decides, not the cookie session)', async () => {
    w.user = null
    expect(await myNotifications()).toEqual({ status: 'error' })
    expect(w.rpcs).toEqual([])
    expect(w.tables).toEqual([])
  })

  it('a database error is { status: "error" } and logs the code only', async () => {
    w.readError = { code: 'XX000', message: 'secret-db-text apo' }
    expect(await myNotifications()).toEqual({ status: 'error' })
    expect(logged()).not.toContain('secret-db-text')
  })

  it('never uses the admin client', async () => {
    await myNotifications()
    expect(w.admin).not.toHaveBeenCalled()
  })
})

describe('hasUnreadNotifications', () => {
  it('is true when at least one row is unread', async () => {
    w.rows = [dbRow({ read_at: iso(1000) }), dbRow({ id: ID2, read_at: null })]
    expect(await hasUnreadNotifications()).toBe(true)
  })

  it('is false when every row is read', async () => {
    w.rows = [dbRow({ read_at: iso(1000) }), dbRow({ id: ID2, read_at: iso(2000) })]
    expect(await hasUnreadNotifications()).toBe(false)
  })

  it('is false when there are no rows', async () => {
    w.rows = []
    expect(await hasUnreadNotifications()).toBe(false)
  })

  it('asks the database one narrow question: select id, read_at is null, limit 1, on notifications only', async () => {
    w.rows = [dbRow({ read_at: null }), dbRow({ id: ID2, read_at: null })]
    await hasUnreadNotifications()
    expect(w.tables).toEqual(['notifications'])
    expect(w.chains).toHaveLength(1)
    expect(w.chains[0]).toContainEqual(['select', 'id'])
    expect(w.chains[0]).toContainEqual(['is', 'read_at', null])
    expect(w.chains[0]).toContainEqual(['limit', 1])
  })

  it('selects no more than the id: never *, a name, or another user column', async () => {
    await hasUnreadNotifications()
    const select = w.chains[0]?.find(([m]) => m === 'select')
    expect(select?.slice(1)).toEqual(['id'])
  })

  it('never calls rpc my_notifications (it would fetch and join every row on every navigation)', async () => {
    await hasUnreadNotifications()
    expect(w.rpcs).toEqual([])
  })

  it('answers from the rows returned, not from a count', async () => {
    w.rows = [dbRow({ read_at: iso(1000) })]
    expect(await hasUnreadNotifications()).toBe(false)
    w.rows = [dbRow({ read_at: null })]
    expect(await hasUnreadNotifications()).toBe(true)
  })

  it('is false when signed out and reads nothing', async () => {
    w.user = null
    expect(await hasUnreadNotifications()).toBe(false)
    expect(w.rpcs).toEqual([])
    expect(w.tables).toEqual([])
  })

  it('throws on a failed read, so the layout can hide the dot (fail-soft), and logs no message', async () => {
    w.readError = { code: 'XX000', message: 'secret-db-text' }
    await expect(hasUnreadNotifications()).rejects.toBeDefined()
    expect(logged()).not.toContain('secret-db-text')
  })

  it('never uses the admin client', async () => {
    await hasUnreadNotifications()
    expect(w.admin).not.toHaveBeenCalled()
  })
})

describe('markAllNotificationsReadAction', () => {
  const run = (fd: unknown = form()) => markAllNotificationsReadAction({ status: 'idle' } as never, fd as FormData)

  it('marks every row read through mark_notifications_read with no p_id, and revalidates the layout', async () => {
    expect(await run()).toEqual({ status: 'done' })
    const calls = w.rpcs.filter((r) => r.fn === 'mark_notifications_read')
    expect(calls).toHaveLength(1)
    expect((calls[0]?.args as { p_id?: unknown } | undefined)?.p_id ?? null).toBeNull()
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('ignores a forged id or p_id field: it always marks all, never narrows or targets a row', async () => {
    await run(form({ id: ID2, p_id: ID2, user_id: 'someone-else' }))
    const call = w.rpcs.find((r) => r.fn === 'mark_notifications_read')
    expect((call?.args as { p_id?: unknown } | undefined)?.p_id ?? null).toBeNull()
    expect(JSON.stringify(w.rpcs)).not.toContain('someone-else')
  })

  it('signed out is an error: nothing is called or revalidated', async () => {
    w.user = null
    expect(await run()).toEqual({ status: 'error' })
    expect(w.rpcs).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('an rpc error is { status: "error" }, is not revalidated, and logs the code only', async () => {
    w.markError = { code: 'XX000', message: 'secret-db-text' }
    expect(await run()).toEqual({ status: 'error' })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(logged()).not.toContain('secret-db-text')
  })

  it('never uses the admin client', async () => {
    await run()
    expect(w.admin).not.toHaveBeenCalled()
  })
})
