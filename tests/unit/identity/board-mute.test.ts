import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BOARD_MUTE_COPY as C } from '@/domains/identity/domain/board-mute'

// Red first (N4): src/domains/identity/domain/board-mute.ts and src/domains/identity/server/board-mute.ts do not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.5, design spec N4 sections 3.5, 4, 5, 7, ADR 0041). Both run under the signed-in
// user's session (RLS decides membership: insert needs private.is_board_member); the admin client throws if touched; getUser()
// decides identity; logs carry an error code only.
//   BOARD_MUTE_COPY (domain/board-mute.ts)   every section-5 mute string, keys pinned below
//   setBoardMuted(prev, formData): Promise<{ status: 'idle' } | { status: 'saved'; muted: boolean } | { status: 'error' }>
//     ('use server', useActionState signature like updateNotificationPref). The form posts `board_id` (uuid) and `muted`
//     ("true" or "false", nothing else).
//       muted "true":  from('notification_board_mutes').insert({ user_id: <getUser id>, board_id })    (never an upsert: there is
//                      no UPDATE grant); a duplicate (23505) means it is already muted and counts as saved
//       muted "false": from('notification_board_mutes').delete().eq('user_id', <getUser id>).eq('board_id', board_id); no row
//                      to delete is still saved (idempotent)
//     RLS refusal (42501, a non-member) and any other error are { status: 'error' }; revalidatePath(`/boards/${board_id}`) after
//     success only; user_id never comes from the form.
//   boardMuted(boardId: string): Promise<boolean>   RLS-scoped read of the caller's own mute row for that Board; a failed read
//     THROWS so the page can show the load-error state (page: boardMuted(id).catch(() => null)).
// Files: server/board-mute.ts may be split for 'use server'; the real-database proof is tests/db/board-mute-action.test.ts.
const USER = '00000000-0000-4000-8000-0000000000f3'
const BOARD = '33333333-3333-4333-8333-333333333333'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  insert: { data: null as unknown, error: null as null | { code: string; message: string } },
  del: { data: null as unknown, error: null as null | { code: string; message: string } },
  read: { data: null as unknown, error: null as null | { code: string; message: string } },
  calls: [] as [string, ...unknown[]][],
  admin: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const b: Record<string, unknown> = {}
    let op: string | null = null
    for (const m of ['insert', 'upsert', 'update', 'delete']) b[m] = (...a: unknown[]) => ((op = m), db.calls.push([m, ...a]), b)
    for (const m of ['select', 'eq', 'match', 'maybeSingle', 'single', 'limit']) b[m] = (...a: unknown[]) => (db.calls.push([m, ...a]), b)
    b.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) =>
      Promise.resolve(op === 'insert' || op === 'upsert' || op === 'update' ? db.insert : op === 'delete' ? db.del : db.read).then(ok, ko)
    return {
      auth: {
        getUser: async () => ({ data: { user: db.user }, error: db.user ? null : { message: 'no session' } }),
        getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
      },
      from: (table: string) => (db.calls.push(['from', table]), b),
    }
  },
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: db.admin }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { setBoardMuted, boardMuted } = await import('@/domains/identity/server/board-mute')
const { revalidatePath } = await import('next/cache')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const run = (fd: unknown) => setBoardMuted({ status: 'idle' } as never, fd as FormData)
const count = (m: string) => db.calls.filter(([c]) => c === m).length
const logged = () => JSON.stringify((['error', 'warn', 'log', 'info'] as const).flatMap((m) => vi.mocked(console[m]).mock.calls))
const wrote = () => ['insert', 'upsert', 'update', 'delete'].some((m) => count(m) > 0)

beforeEach(() => {
  db.user = { id: USER }
  db.insert = { data: null, error: null }
  db.del = { data: null, error: null }
  db.read = { data: null, error: null }
  db.calls = []
  db.admin.mockReset().mockImplementation(() => {
    throw new Error('the admin client must never be used here')
  })
  vi.mocked(revalidatePath).mockClear()
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('BOARD_MUTE_COPY (spec section 5, verbatim)', () => {
  const strings: Record<string, string> = {
    muteLabel: 'Mute notifications',
    muteOffSub: 'You get a notification when another member posts a shot here.',
    muteOnSub: 'Muted. New shots here still show in your notifications list.',
    muteUnknownSub: 'Stops notifications for new shots on this Board.',
    saving: 'Saving…',
    muted: 'Saved. This Board is muted.',
    unmuted: "Saved. You'll get notifications for this Board.",
    muteError: "Couldn't save your mute setting. Try again.",
    muteOffline: "You're offline, so your mute setting wasn't saved. Try again when you're connected.",
    muteLoadError: "Couldn't load your mute setting. Reload the page to try again.",
  }
  it.each(Object.entries(strings))('%s is exactly the spec string', (key, text) => {
    expect((C as Record<string, unknown>)[key]).toBe(text)
  })
})

describe('setBoardMuted: mute', () => {
  it("inserts the caller's own mute row for the Board and returns saved with muted true", async () => {
    expect(await run(form({ board_id: BOARD, muted: 'true' }))).toEqual({ status: 'saved', muted: true })
    expect(db.calls).toContainEqual(['from', 'notification_board_mutes'])
    expect(db.calls.filter(([m]) => m === 'insert').map(([, row]) => row)).toEqual([{ user_id: USER, board_id: BOARD }])
    expect(count('upsert')).toBe(0)
    expect(count('delete')).toBe(0)
  })

  it('revalidates the Board page after a successful mute', async () => {
    await run(form({ board_id: BOARD, muted: 'true' }))
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${BOARD}`)
  })

  it('muting again (the row exists, 23505) is still saved: it is already muted', async () => {
    db.insert = { data: null, error: { code: '23505', message: 'duplicate key' } }
    expect(await run(form({ board_id: BOARD, muted: 'true' }))).toEqual({ status: 'saved', muted: true })
  })

  it("a non-member is refused by RLS (42501): error, not saved, no revalidation, code only in the log", async () => {
    db.insert = { data: null, error: { code: '42501', message: 'new row violates row-level security policy secret-db-text' } }
    expect(await run(form({ board_id: BOARD, muted: 'true' }))).toEqual({ status: 'error' })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(logged()).not.toContain('secret-db-text')
  })

  it.each(['XX000', '23503', 'PGRST301'])('any other database error (%s) is an error', async (code) => {
    db.insert = { data: null, error: { code, message: 'db detail' } }
    expect(await run(form({ board_id: BOARD, muted: 'true' }))).toEqual({ status: 'error' })
  })
})

describe('setBoardMuted: unmute', () => {
  it("deletes only the caller's own row for that Board and returns saved with muted false", async () => {
    expect(await run(form({ board_id: BOARD, muted: 'false' }))).toEqual({ status: 'saved', muted: false })
    expect(db.calls).toContainEqual(['from', 'notification_board_mutes'])
    expect(count('delete')).toBe(1)
    expect(db.calls).toContainEqual(['eq', 'user_id', USER])
    expect(db.calls).toContainEqual(['eq', 'board_id', BOARD])
    expect(count('insert')).toBe(0)
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${BOARD}`)
  })

  it('unmuting a Board that is not muted is still saved (idempotent)', async () => {
    db.del = { data: [], error: null }
    expect(await run(form({ board_id: BOARD, muted: 'false' }))).toEqual({ status: 'saved', muted: false })
  })

  it('a delete error is an error and is not revalidated', async () => {
    db.del = { data: null, error: { code: 'XX000', message: 'secret-db-text' } }
    expect(await run(form({ board_id: BOARD, muted: 'false' }))).toEqual({ status: 'error' })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(logged()).not.toContain('secret-db-text')
  })
})

describe('setBoardMuted: input and identity', () => {
  it('takes the owner from getUser, never from a forged form field', async () => {
    await run(form({ board_id: BOARD, muted: 'true', user_id: 'someone-else', userId: 'someone-else' }))
    expect(db.calls.filter(([m]) => m === 'insert').map(([, row]) => row)).toEqual([{ user_id: USER, board_id: BOARD }])
    expect(JSON.stringify(db.calls)).not.toContain('someone-else')
    await run(form({ board_id: BOARD, muted: 'false', user_id: 'someone-else' }))
    expect(JSON.stringify(db.calls)).not.toContain('someone-else')
  })

  it('refuses without a verified user (getUser, even with a cookie session) and writes nothing', async () => {
    db.user = null
    expect(await run(form({ board_id: BOARD, muted: 'true' }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(JSON.stringify(db.calls)).not.toContain('forged-session-user')
  })

  it.each(['on', 'off', '', '1', '0', 'TRUE', 'False', ' true', 'true ', 'yes', 'null', 'true,false', 'x'.repeat(10_000)])('rejects the value %j and writes nothing', async (value) => {
    expect(await run(form({ board_id: BOARD, muted: value }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it.each(['', 'nope', '123', `${BOARD}x`, '../x', '<script>', 'x'.repeat(5000)])('rejects the board_id %j and writes nothing', async (board_id) => {
    expect(await run(form({ board_id, muted: 'true' }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a missing board_id or a missing muted field (never treated as false)', async () => {
    expect(await run(form({ muted: 'true' }))).toEqual({ status: 'error' })
    expect(await run(form({ board_id: BOARD }))).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('rejects a File in a field', async () => {
    const fd = form({ board_id: BOARD })
    fd.set('muted', new File(['true'], 'true.txt'))
    expect(await run(fd)).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it.each([null, undefined, 'board_id=x', { board_id: BOARD, muted: 'true' }, [BOARD, 'true']])('rejects the non-FormData argument %j', async (value) => {
    expect(await run(value)).toEqual({ status: 'error' })
    expect(wrote()).toBe(false)
  })

  it('touches no other table and never uses the admin client', async () => {
    await run(form({ board_id: BOARD, muted: 'true' }))
    await run(form({ board_id: BOARD, muted: 'false' }))
    expect(db.calls.filter(([m]) => m === 'from')).toEqual([['from', 'notification_board_mutes'], ['from', 'notification_board_mutes']])
    expect(db.admin).not.toHaveBeenCalled()
  })
})

describe('boardMuted', () => {
  it("is true when the caller's own mute row exists, reading under RLS filtered to that Board", async () => {
    db.read = { data: { board_id: BOARD }, error: null }
    expect(await boardMuted(BOARD)).toBe(true)
    expect(db.calls).toContainEqual(['from', 'notification_board_mutes'])
    expect(db.calls).toContainEqual(['eq', 'board_id', BOARD])
  })

  it.each([null, []])('is false when there is no row (%j)', async (data) => {
    db.read = { data, error: null }
    expect(await boardMuted(BOARD)).toBe(false)
  })

  it('throws on a failed read so the page can show the load-error state, and logs the code only', async () => {
    db.read = { data: null, error: { code: 'XX000', message: 'secret-db-text' } }
    await expect(boardMuted(BOARD)).rejects.toBeDefined()
    expect(logged()).not.toContain('secret-db-text')
  })

  it('never uses the admin client', async () => {
    await boardMuted(BOARD)
    expect(db.admin).not.toHaveBeenCalled()
  })
})
