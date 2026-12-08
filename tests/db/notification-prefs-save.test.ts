import { beforeAll, describe, expect, it, vi } from 'vitest'
import { admin, makeUser, type TestUser } from './helpers'
import { SLOW } from './notifications-fixtures'

// N3 round 1 (SA-M1). I call the REAL updateNotificationPref (src/domains/identity/server/notification-prefs.ts) with a
// real FormData, against the real local stack. Only the request plumbing is mocked: createClient returns the test
// user's anon-key client (signed in, RLS applies), and next/cache is stubbed. So the DB shape under test is exactly
// what the server function sends today: from('notification_prefs').upsert({ user_id, [kind]: on }).
// Expected red today: the upsert's ON CONFLICT DO UPDATE sets user_id, which needs UPDATE on user_id, and authenticated
// has update on the three switches only -> 42501 -> { status: 'error' }, nothing stored. It turns green when the function
// does update-then-insert; the "target shape" describe pins that shape on the table directly and is green today.
// admin() reads state back only.

const session = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session.client }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

import { updateNotificationPref } from '@/domains/identity/server/notification-prefs'

type Prefs = { friends: boolean; board_invites: boolean; board_shots: boolean }
const prefsOf = async (u: TestUser) => {
  const { data, error } = await admin().from('notification_prefs').select('friends, board_invites, board_shots').eq('user_id', u.id)
  expect(error).toBeNull()
  return ((data ?? []) as Prefs[])[0]
}
const save = (u: TestUser, kind: string, on: boolean) => {
  session.client = u.client
  const fd = new FormData()
  fd.set(kind, String(on))
  return updateNotificationPref({ status: 'idle' }, fd)
}

describe('updateNotificationPref against the real table', () => {
  let u: TestUser
  beforeAll(async () => {
    u = await makeUser()
  }, SLOW)

  it('the first save, with no row yet, stores the row: the chosen switch off and the other two on', async () => {
    expect(await prefsOf(u)).toBeUndefined()
    expect(await save(u, 'board_shots', false)).toEqual({ status: 'saved', kind: 'board_shots', on: false })
    expect(await prefsOf(u)).toEqual({ friends: true, board_invites: true, board_shots: false })
  })

  it('a save with a row present changes that one switch and leaves the other two unchanged', async () => {
    expect(await save(u, 'friends', false)).toEqual({ status: 'saved', kind: 'friends', on: false })
    expect(await prefsOf(u)).toEqual({ friends: false, board_invites: true, board_shots: false })
    expect(await save(u, 'board_shots', true)).toEqual({ status: 'saved', kind: 'board_shots', on: true })
    expect(await prefsOf(u)).toEqual({ friends: false, board_invites: true, board_shots: true })
  })

  it('saving the same value twice is idempotent', async () => {
    expect((await save(u, 'board_invites', false)).status).toBe('saved')
    expect((await save(u, 'board_invites', false)).status).toBe('saved')
    expect(await prefsOf(u)).toEqual({ friends: false, board_invites: false, board_shots: true })
  })

  it('it only ever writes the caller\'s own row', async () => {
    const other = await makeUser()
    expect((await save(other, 'friends', false)).status).toBe('saved')
    expect(await prefsOf(other)).toEqual({ friends: false, board_invites: true, board_shots: true })
    expect(await prefsOf(u)).toEqual({ friends: false, board_invites: false, board_shots: true })
  }, SLOW)
})

describe('target shape: update, then insert when no row matched (pins, green today)', () => {
  const write = async (u: TestUser, patch: Partial<Prefs>) => {
    const upd = await u.client.from('notification_prefs').update(patch).eq('user_id', u.id).select('user_id')
    expect(upd.error).toBeNull()
    if ((upd.data ?? []).length > 0) return 'updated'
    const ins = await u.client.from('notification_prefs').insert({ user_id: u.id, ...patch })
    expect(ins.error).toBeNull()
    return 'inserted'
  }

  it('with no row the update matches nothing and the insert creates it; the other two default to on', async () => {
    const u = await makeUser()
    expect(await write(u, { board_shots: false })).toBe('inserted')
    expect(await prefsOf(u)).toEqual({ friends: true, board_invites: true, board_shots: false })
  }, SLOW)

  it('with a row the update changes one column and the other two stay', async () => {
    const u = await makeUser()
    await write(u, { board_shots: false })
    expect(await write(u, { friends: false })).toBe('updated')
    expect(await prefsOf(u)).toEqual({ friends: false, board_invites: true, board_shots: false })
  }, SLOW)

  it('the current upsert shape is refused with 42501 (why the function must change)', async () => {
    const u = await makeUser()
    const res = await u.client.from('notification_prefs').upsert({ user_id: u.id, board_shots: false })
    expect(res.error?.code).toBe('42501')
    expect(await prefsOf(u)).toBeUndefined()
  }, SLOW)
})
