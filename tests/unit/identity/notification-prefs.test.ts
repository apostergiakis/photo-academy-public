import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N3): src/domains/identity/server/notification-prefs.ts does not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.4, design spec N3 sections 3.2, 4, 7; precedent update-share-by-default.test.ts).
//   updateNotificationPref(prev: NotificationPrefState, formData: FormData): Promise<NotificationPrefState>   ('use server')
//     NotificationPrefState = { status: 'idle' } | { status: 'saved'; kind: Kind; on: boolean } | { status: 'error' }
//     Kind = 'friends' | 'board_invites' | 'board_shots'. The form posts exactly one kind field with "true" or "false".
//     Saves the caller's own notification_prefs row as update-then-insert (the caller has UPDATE on the three switch columns only,
//     so an upsert, which also sets user_id, is refused): update({ [kind]: on }).eq('user_id', <getUser id>).select('user_id');
//     only when that matched no row, insert({ user_id: <getUser id>, [kind]: on }); when the insert fails with 23505 (a concurrent
//     first save made the row) the update is retried once. The update payload never contains user_id; the other two columns keep
//     their value (or default to true on a first write). Real-database proof: tests/db/notification-prefs-save.test.ts.
//   currentNotificationPrefs(): Promise<{ status: 'loaded'; friends: boolean; board_invites: boolean; board_shots: boolean }
//     | { status: 'error' }>
//     RLS-scoped read of the caller's row; NO ROW MEANS ALL THREE ON (G4). Signed out or a failed read is { status: 'error' }.
// Public endpoint (secure-coding S1/S2): getUser() itself (getSession is primed with a forged user); the user id never comes
// from the form; logs carry the error code only.
const USER_ID = '00000000-0000-4000-8000-0000000000e1'
type Err = { code: string; message: string }
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  /** Results for update() calls in order (the last is kept). Default: the row exists and is updated. */
  updates: [] as { data: unknown; error: Err | null }[],
  insert: { data: null as unknown, error: null as Err | null },
  read: { data: null as unknown, error: null as Err | null },
  calls: [] as [string, ...unknown[]][],
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    // One builder per from(): it resolves by the write operation it was given (update, insert) or as a read.
    const makeBuilder = () => {
      let op: string | null = null
      const builder: Record<string, unknown> = {}
      for (const m of ['upsert', 'insert', 'update', 'delete']) {
        builder[m] = (...a: unknown[]) => ((op = m), db.calls.push([m, ...a]), builder)
      }
      for (const m of ['select', 'eq', 'single', 'maybeSingle', 'match', 'limit']) {
        builder[m] = (...a: unknown[]) => (db.calls.push([m, ...a]), builder)
      }
      builder.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => {
        const result =
          op === 'update'
            ? ((db.updates.length > 1 ? db.updates.shift() : db.updates[0]) ?? { data: [{ user_id: db.user?.id }], error: null })
            : op === 'insert' || op === 'upsert' || op === 'delete'
              ? db.insert
              : db.read
        return Promise.resolve(result).then(ok, ko)
      }
      return builder
    }
    return {
      auth: {
        getUser: async () => ({ data: { user: db.user }, error: db.user ? null : { message: 'no session' } }),
        getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
      },
      from: (table: string) => (db.calls.push(['from', table]), makeBuilder()),
    }
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { updateNotificationPref, currentNotificationPrefs } = await import('@/domains/identity/server/notification-prefs')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const run = (fd: unknown) =>
  updateNotificationPref({ status: 'idle' }, fd as FormData).catch((e: unknown) => {
    if (e instanceof Error && 'redirectTo' in e) return { redirect: e.redirectTo }
    throw e
  })
const wrote = () => db.calls.some(([m]) => ['upsert', 'insert', 'update', 'delete'].includes(m))
const updates = () => db.calls.filter(([m]) => m === 'update').map(([, patch]) => patch)
const inserts = () => db.calls.filter(([m]) => m === 'insert').map(([, row]) => row)
const used = (m: string) => db.calls.filter(([c]) => c === m).length

beforeEach(() => {
  db.user = { id: USER_ID }
  db.updates = []
  db.insert = { data: null, error: null }
  db.read = { data: null, error: null }
  db.calls = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('updateNotificationPref', () => {
  it.each([
    ['friends', 'true', true],
    ['friends', 'false', false],
    ['board_invites', 'true', true],
    ['board_invites', 'false', false],
    ['board_shots', 'true', true],
    ['board_shots', 'false', false],
  ] as const)("updates %s=%s on the caller's own row and returns saved with the kind and value", async (kind, value, on) => {
    expect(await run(form({ [kind]: value }))).toEqual({ status: 'saved', kind, on })
    expect(db.calls).toContainEqual(['from', 'notification_prefs'])
    expect(updates()).toEqual([{ [kind]: on }]) // exactly this one column: no user_id in the update payload
    expect(db.calls).toContainEqual(['eq', 'user_id', USER_ID])
    expect(db.calls).toContainEqual(['select', 'user_id']) // so a zero-row update is visible
    expect(inserts()).toEqual([]) // the row existed, so nothing is inserted
    expect(used('upsert')).toBe(0)
  })

  it('round-trips on then off: each submit updates with its own value and never inserts', async () => {
    await run(form({ board_shots: 'false' }))
    await run(form({ board_shots: 'true' }))
    expect(updates()).toEqual([{ board_shots: false }, { board_shots: true }])
    expect(inserts()).toEqual([])
  })

  it.each([
    ['friends', 'false', false],
    ['board_invites', 'true', true],
    ['board_shots', 'false', false],
  ] as const)('first save of %s=%s: the update matches no row, so exactly one insert follows with user_id from getUser', async (kind, value, on) => {
    db.updates = [{ data: [], error: null }]
    expect(await run(form({ [kind]: value }))).toEqual({ status: 'saved', kind, on })
    expect(updates()).toEqual([{ [kind]: on }])
    expect(inserts()).toEqual([{ user_id: USER_ID, [kind]: on }]) // only the chosen column; the others default to on
    expect(used('upsert')).toBe(0)
    // the update ran before the insert
    expect(db.calls.findIndex(([m]) => m === 'update')).toBeLessThan(db.calls.findIndex(([m]) => m === 'insert'))
  })

  it('a null update result (no rows returned) also counts as no row matched', async () => {
    db.updates = [{ data: null, error: null }]
    expect(await run(form({ friends: 'false' }))).toEqual({ status: 'saved', kind: 'friends', on: false })
    expect(inserts()).toEqual([{ user_id: USER_ID, friends: false }])
  })

  it('a concurrent first save (insert fails with 23505) retries the update once and saves', async () => {
    db.updates = [{ data: [], error: null }, { data: [{ user_id: USER_ID }], error: null }]
    db.insert = { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } }
    expect(await run(form({ board_shots: 'false' }))).toEqual({ status: 'saved', kind: 'board_shots', on: false })
    expect(updates()).toEqual([{ board_shots: false }, { board_shots: false }])
    expect(inserts()).toHaveLength(1)
    expect(db.calls.filter(([m, col]) => m === 'eq' && col === 'user_id')).toHaveLength(2)
  })

  it('the 23505 retry happens once only: a second empty update does not insert again or loop', async () => {
    db.updates = [{ data: [], error: null }]
    db.insert = { data: null, error: { code: '23505', message: 'duplicate' } }
    await run(form({ friends: 'true' }))
    expect(updates()).toHaveLength(2)
    expect(inserts()).toHaveLength(1)
  })

  it('does not insert when the update itself fails: the error is returned, the code is logged and no row is created', async () => {
    db.updates = [{ data: null, error: { code: 'XX000', message: 'secret-db-text' } }]
    expect(await run(form({ friends: 'false' }))).toEqual({ status: 'error' })
    expect(inserts()).toEqual([])
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })

  it('an insert that fails with any other code is an error with the code only in the log', async () => {
    db.updates = [{ data: [], error: null }]
    db.insert = { data: null, error: { code: '42501', message: 'secret-db-text' } }
    expect(await run(form({ friends: 'false' }))).toEqual({ status: 'error' })
    expect(updates()).toHaveLength(1) // no retry for other codes
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })

  it('takes the row owner from getUser, never from a forged form field', async () => {
    await run(form({ friends: 'false', user_id: 'someone-else', userId: 'someone-else', is_admin: 'true' }))
    expect(updates()).toEqual([{ friends: false }])
    for (const row of inserts()) expect(row).toEqual({ user_id: USER_ID, friends: false })
    expect(db.calls).toContainEqual(['eq', 'user_id', USER_ID])
    expect(JSON.stringify(db.calls)).not.toContain('someone-else')
    expect(JSON.stringify(db.calls)).not.toContain('is_admin')
  })

  it('refuses without a verified user, even when a cookie session exists, and writes nothing', async () => {
    db.user = null
    const out = await run(form({ friends: 'false' }))
    expect(out).not.toMatchObject({ status: 'saved' })
    expect([{ status: 'error' }, { redirect: '/login' }]).toContainEqual(out)
    expect(wrote()).toBe(false)
    expect(JSON.stringify(db.calls)).not.toContain('forged-session-user')
  })

  it('on a first save too the inserted row belongs to the getUser id, never to a forged field', async () => {
    db.updates = [{ data: [], error: null }]
    await run(form({ friends: 'false', user_id: 'someone-else', id: 'someone-else' }))
    expect(inserts()).toEqual([{ user_id: USER_ID, friends: false }])
    expect(JSON.stringify(db.calls)).not.toContain('someone-else')
  })

  it.each(['on', 'off', '', '1', '0', 'TRUE', 'False', ' true', 'true ', 'yes', 'null', 'true,false', 'x'.repeat(10_000)])('rejects the value %j and writes nothing', async (value) => {
    expect(await run(form({ friends: value }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it.each(['is_admin', 'user_id', 'shots', 'friend', 'Friends', 'board_shot', 'push', ''])('rejects the unknown kind %j and writes nothing', async (name) => {
    expect(await run(form({ [name]: 'true' }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a missing kind field (never treated as false) and two kinds at once', async () => {
    expect(await run(form({}))).toEqual({ status: 'error' })
    expect(await run(form({ friends: 'true', board_invites: 'false' }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a File in the field', async () => {
    const fd = new FormData()
    fd.set('friends', new File(['true'], 'true.txt'))
    expect(await run(fd)).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it.each([null, undefined, 'friends=true', { friends: 'true' }, ['friends', 'true']])('rejects the non-FormData argument %j and writes nothing', async (value) => {
    expect(await run(value)).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('returns error when the database fails, logging only the code', async () => {
    db.updates = [{ data: null, error: { code: 'XX000', message: 'secret-db-text' } }]
    expect(await run(form({ friends: 'false' }))).toEqual({ status: 'error' })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })

  it('never writes to any other table', async () => {
    await run(form({ friends: 'false' }))
    expect(db.calls.filter(([m]) => m === 'from')).toEqual([['from', 'notification_prefs']])
  })
})

describe('currentNotificationPrefs', () => {
  it("reads the caller's own row under RLS", async () => {
    db.read = { data: { user_id: USER_ID, friends: false, board_invites: true, board_shots: false }, error: null }
    expect(await currentNotificationPrefs()).toEqual({ status: 'loaded', friends: false, board_invites: true, board_shots: false })
    expect(db.calls).toContainEqual(['from', 'notification_prefs'])
    expect(db.calls).toContainEqual(['eq', 'user_id', USER_ID])
  })

  it('NO ROW means all three kinds are on (G4)', async () => {
    db.read = { data: null, error: null }
    expect(await currentNotificationPrefs()).toEqual({ status: 'loaded', friends: true, board_invites: true, board_shots: true })
  })

  it('an empty result list also means all on', async () => {
    db.read = { data: [], error: null }
    expect(await currentNotificationPrefs()).toEqual({ status: 'loaded', friends: true, board_invites: true, board_shots: true })
  })

  it('signed out is never loaded and reads nothing', async () => {
    db.user = null
    const out = await currentNotificationPrefs().catch((e: unknown) => (e instanceof Error && 'redirectTo' in e ? { redirect: e.redirectTo } : Promise.reject(e)))
    expect(out).not.toMatchObject({ status: 'loaded' })
    expect([{ status: 'error' }, { redirect: '/login' }]).toContainEqual(out)
    expect(db.calls.some(([m]) => m === 'from')).toBe(false)
  })

  it('a failed read is error (the switches render disabled) and logs the code only', async () => {
    db.read = { data: null, error: { code: 'XX000', message: 'secret-db-text' } }
    expect(await currentNotificationPrefs()).toEqual({ status: 'error' })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})
