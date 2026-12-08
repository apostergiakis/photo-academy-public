import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// PRD 8 / ADR 0040 + 0042, subtask 4.4. Red first: src/app/(app)/admin/users/delete-action.ts does not exist.
// Contract: deleteAccountAction(prev, formData) in order: non-FormData -> invalid; getUser null or isAdmin() false -> not_admin (nothing else
// called); Zod { userId: uuid, confirm: string } -> invalid; isAdminTarget true -> admin_target; accountUsername not_found -> not_found,
// error -> server_error, null username -> invalid; confirm !== username (exact) -> mismatch; purgeOwnerObjects error -> its code and
// deleteAuthUser NOT called; deleteAuthUser error -> its code; success -> revalidatePath('/admin/users') and { status: 'done', username }.
// Every refusal before the purge makes no purge and no delete. boardsCreatedAction(userId) is admin-gated and returns adminBoardsCreated.
// Rework round 1: after the typed match the order is (1) identity disableAccount(IDLE, FormData{userId}) (error -> server_error, no purge),
// (2) shots adminLastGrantAt (error -> server_error; at within 600 s of now -> recent_upload, no purge, no delete), (3) purge, (4) delete.
// Window: recent while now - issued_at <= UPLOAD_URL_TTL_S (600) + RECENT_UPLOAD_MARGIN_S (60) = 660 s; 661 s proceeds.
// userId is lowercased after Zod. recent_upload copy: "This account is now disabled. It started an upload in the last 11 minutes, so try again in 11 minutes."
// ASSUMPTION (unpinned): isAdminTarget -> { status: 'loaded'; isAdmin } | { status: 'error' } (error -> server_error, no purge).
// NOT TESTED, open question for the owner: the spec trims the typed value (' maria ' matches); the pinned contract says exact.

const ID = '00000000-0000-4000-8000-0000000000d1'
const m = vi.hoisted(() => ({
  user: null as { id: string } | null,
  order: [] as string[],
  isAdmin: vi.fn(),
  accountUsername: vi.fn(),
  isAdminTarget: vi.fn(),
  deleteAuthUser: vi.fn(),
  disableAccount: vi.fn(),
  adminLastGrantAt: vi.fn(),
  purgeOwnerObjects: vi.fn(),
  adminBoardsCreated: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: m.user }, error: m.user ? null : { message: 'no session' } }) } }),
}))
vi.mock('next/cache', () => ({ revalidatePath: m.revalidatePath }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  isAdmin: m.isAdmin,
  accountUsername: m.accountUsername,
  isAdminTarget: m.isAdminTarget,
  deleteAuthUser: m.deleteAuthUser,
  disableAccount: m.disableAccount,
}))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), purgeOwnerObjects: m.purgeOwnerObjects, adminLastGrantAt: m.adminLastGrantAt }))
vi.mock('@/domains/challenges', async (orig) => ({ ...(await orig<typeof import('@/domains/challenges')>()), adminBoardsCreated: m.adminBoardsCreated }))

const { deleteAccountAction, boardsCreatedAction } = await import('@/app/(app)/admin/users/delete-action')

const IDLE = { status: 'idle' } as const
const form = (fields: Record<string, string | Blob>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const err = (code: string, message: string) => ({ status: 'error', code, message })
const COPY = {
  not_admin: 'Only an admin can do that.',
  invalid: 'Check the details and try again.',
  mismatch: "That doesn't match the username. Type it exactly as shown.",
  admin_target: 'Admin accounts cannot be disabled or deleted.',
  not_found: 'That account no longer exists. Reload the list.',
  r2_error: "Couldn't delete all the photos. The account is still here and is now disabled; try again.",
  server_error: 'Something went wrong on our side. Try again in a minute.',
  server_error_disabled: 'Something went wrong. The account is still here and is now disabled; try again.',
  recent_upload: 'This account is now disabled. It started an upload in the last 11 minutes, so try again in 11 minutes.',
} as const
const nothingDone = () => {
  expect(m.disableAccount).not.toHaveBeenCalled()
  expect(m.adminLastGrantAt).not.toHaveBeenCalled()
  expect(m.purgeOwnerObjects).not.toHaveBeenCalled()
  expect(m.deleteAuthUser).not.toHaveBeenCalled()
  expect(m.revalidatePath).not.toHaveBeenCalled()
}

beforeEach(() => {
  m.user = { id: 'admin-user' }
  m.order = []
  m.isAdmin.mockReset().mockResolvedValue(true)
  m.accountUsername.mockReset().mockResolvedValue({ status: 'loaded', username: 'maria' })
  m.isAdminTarget.mockReset().mockResolvedValue({ status: 'loaded', isAdmin: false })
  m.disableAccount.mockReset().mockImplementation(async () => (m.order.push('disable'), { status: 'done', action: 'disabled' }))
  m.adminLastGrantAt.mockReset().mockImplementation(async () => (m.order.push('lastGrant'), { status: 'loaded', at: null }))
  m.purgeOwnerObjects.mockReset().mockImplementation(async () => (m.order.push('purge'), { status: 'done', removed: 4 }))
  m.deleteAuthUser.mockReset().mockImplementation(async () => (m.order.push('delete'), { status: 'done' }))
  m.adminBoardsCreated.mockReset().mockResolvedValue({ status: 'loaded', count: 2 })
  m.revalidatePath.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('deleteAccountAction: refusals make no purge and no delete', () => {
  it.each([[null], [undefined], ['userId=x'], [{ userId: ID, confirm: 'maria' }], [42]])('answers invalid for non-FormData input %j', async (input) => {
    expect(await deleteAccountAction(IDLE, input as never)).toEqual(err('invalid', COPY.invalid))
    nothingDone()
  })

  it('answers not_admin when signed out, calling nothing else (no read of the target either)', async () => {
    m.user = null
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))).toEqual(err('not_admin', COPY.not_admin))
    nothingDone()
    expect(m.accountUsername).not.toHaveBeenCalled()
    expect(m.isAdminTarget).not.toHaveBeenCalled()
  })

  it('answers not_admin when the caller is not an admin, calling nothing else', async () => {
    m.isAdmin.mockResolvedValue(false)
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))).toEqual(err('not_admin', COPY.not_admin))
    nothingDone()
    expect(m.accountUsername).not.toHaveBeenCalled()
    expect(m.isAdminTarget).not.toHaveBeenCalled()
  })

  it.each([
    ['a missing userId', { confirm: 'maria' }],
    ['a non-uuid userId', { userId: 'maria', confirm: 'maria' }],
    ['a SQL-ish userId', { userId: "' or 1=1 --", confirm: 'maria' }],
    ['a missing confirm', { userId: ID }],
    ['a file as confirm', { userId: ID, confirm: new Blob(['maria']) }],
  ])('answers invalid for %s', async (_n, fields) => {
    expect(await deleteAccountAction(IDLE, form(fields as Record<string, string>))).toEqual(err('invalid', COPY.invalid))
    nothingDone()
  })

  it('answers admin_target for an admin account even when the typed username matches, with no purge and no delete', async () => {
    m.isAdminTarget.mockResolvedValue({ status: 'loaded', isAdmin: true })
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))).toEqual(err('admin_target', COPY.admin_target))
    nothingDone()
  })

  it('answers server_error, with no purge, when the admin-target check fails', async () => {
    m.isAdminTarget.mockResolvedValue({ status: 'error' })
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))).toEqual(err('server_error', COPY.server_error))
    nothingDone()
  })

  it('answers not_found, with no purge, when the account is not in the list', async () => {
    m.accountUsername.mockResolvedValue({ status: 'not_found' })
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))).toEqual(err('not_found', COPY.not_found))
    nothingDone()
  })

  it('answers server_error, with no purge, when the username read fails', async () => {
    m.accountUsername.mockResolvedValue({ status: 'error' })
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))).toEqual(err('server_error', COPY.server_error))
    nothingDone()
  })

  it.each([[''], ['null'], ['maria']])('answers invalid for a username-less account whatever is typed (%j): nothing to match', async (typed) => {
    m.accountUsername.mockResolvedValue({ status: 'loaded', username: null })
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: typed }))).toEqual(err('invalid', COPY.invalid))
    nothingDone()
  })

  it.each([['Maria'], ['MARIA'], ['mari'], ['maria2'], ['']])('answers mismatch for the typed value %j, with no purge and no delete', async (typed) => {
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: typed }))).toEqual(err('mismatch', COPY.mismatch))
    nothingDone()
  })

  it('reads the username from the server, never from the form: a forged username field changes nothing', async () => {
    const fd = form({ userId: ID, confirm: 'mallory', username: 'mallory' })
    expect(await deleteAccountAction(IDLE, fd)).toEqual(err('mismatch', COPY.mismatch))
    nothingDone()
    expect(m.accountUsername).toHaveBeenCalledWith(ID)
  })
})

describe('deleteAccountAction: the purge, then the delete', () => {
  it('disables, checks the last grant, purges, then deletes the target, strictly in that order, then revalidates and answers done with the username', async () => {
    m.revalidatePath.mockImplementation(() => void m.order.push('revalidate'))
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))).toEqual({ status: 'done', username: 'maria' })
    expect(m.order).toEqual(['disable', 'lastGrant', 'purge', 'delete', 'revalidate'])
    expect(m.purgeOwnerObjects).toHaveBeenCalledWith(ID)
    expect(m.deleteAuthUser).toHaveBeenCalledWith(ID)
    expect(m.revalidatePath).toHaveBeenCalledWith('/admin/users')
  })

  it.each([
    ['r2_error', COPY.r2_error],
    ['r2_unavailable', COPY.r2_error],
    ['not_admin', COPY.not_admin],
    ['server_error', COPY.server_error_disabled],
  ])('returns the purge failure %s and leaves the account: deleteUser is never called, nothing revalidated', async (code, message) => {
    m.purgeOwnerObjects.mockResolvedValue({ status: 'error', code })
    const r = (await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))) as { status: string; code: string; message: string }
    expect(r).toMatchObject({ status: 'error', code })
    if (message) expect(r.message).toBe(message)
    else expect(r.message.length).toBeGreaterThan(0)
    expect(m.deleteAuthUser).not.toHaveBeenCalled()
    expect(m.revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    ['not_admin', COPY.not_admin],
    ['admin_target', COPY.admin_target],
    ['not_found', COPY.not_found],
    ['server_error', COPY.server_error_disabled],
  ])('returns the delete failure %s with its copy and does not report done', async (code, message) => {
    m.deleteAuthUser.mockResolvedValue({ status: 'error', code })
    expect(await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))).toEqual(err(code, message))
  })

  it('does not echo the user id, R2 keys or any thrown text in an error message', async () => {
    m.purgeOwnerObjects.mockResolvedValue({ status: 'error', code: 'r2_error' })
    const r = await deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria' }))
    expect(JSON.stringify(r)).not.toContain(ID)
    expect(JSON.stringify(r)).not.toContain('u/')
  })
})

describe('deleteAccountAction: disable first, then the recent-upload guard', () => {
  const run = (over: Record<string, string> = {}) => deleteAccountAction(IDLE, form({ userId: ID, confirm: 'maria', ...over }))
  const NOW = Date.parse('2026-10-19T12:00:00Z')
  const ago = (s: number) => new Date(NOW - s * 1000).toISOString()
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: NOW }))
  afterEach(() => void vi.useRealTimers())

  it('disables the target with a FormData holding userId, once, before anything else', async () => {
    await run()
    expect(m.disableAccount).toHaveBeenCalledTimes(1)
    const fd = m.disableAccount.mock.calls[0]?.[1] as FormData
    expect(fd).toBeInstanceOf(FormData)
    expect(fd.get('userId')).toBe(ID)
    expect(m.order[0]).toBe('disable')
  })

  it.each([
    ['not_admin'],
    ['admin_target'],
    ['server_error'],
  ])('stops with server_error and no last-grant read, purge or delete when disable fails with %s', async (code) => {
    m.disableAccount.mockResolvedValue({ status: 'error', code, message: 'x' })
    expect(await run()).toEqual(err('server_error', COPY.server_error))
    expect(m.adminLastGrantAt).not.toHaveBeenCalled()
    expect(m.purgeOwnerObjects).not.toHaveBeenCalled()
    expect(m.deleteAuthUser).not.toHaveBeenCalled()
    expect(m.revalidatePath).not.toHaveBeenCalled()
  })

  it('stops with server_error (the disabled copy: the account is already banned), no purge and no delete, when the last-grant read fails', async () => {
    m.adminLastGrantAt.mockResolvedValue({ status: 'error' })
    expect(await run()).toEqual(err('server_error', COPY.server_error_disabled))
    expect(m.purgeOwnerObjects).not.toHaveBeenCalled()
    expect(m.deleteAuthUser).not.toHaveBeenCalled()
  })

  it.each([[0], [1], [300], [599], [600], [601], [660]])('stops with recent_upload when the last grant was %i s ago: the account is disabled, nothing purged or deleted', async (secs) => {
    m.adminLastGrantAt.mockResolvedValue({ status: 'loaded', at: ago(secs) })
    expect(await run()).toEqual(err('recent_upload', COPY.recent_upload))
    expect(m.disableAccount).toHaveBeenCalledTimes(1)
    expect(m.purgeOwnerObjects).not.toHaveBeenCalled()
    expect(m.deleteAuthUser).not.toHaveBeenCalled()
    expect(m.revalidatePath).not.toHaveBeenCalled()
  })

  it.each([[661], [662], [3600], [86_400 * 30]])('proceeds to the purge and the delete when the last grant was %i s ago', async (secs) => {
    m.adminLastGrantAt.mockImplementation(async () => (m.order.push('lastGrant'), { status: 'loaded', at: ago(secs) }))
    expect(await run()).toEqual({ status: 'done', username: 'maria' })
    expect(m.order).toEqual(['disable', 'lastGrant', 'purge', 'delete'])
  })

  it('proceeds when the account never asked for an upload (at null)', async () => {
    expect(await run()).toEqual({ status: 'done', username: 'maria' })
  })

  it('reads the last grant for the target id', async () => {
    await run()
    expect(m.adminLastGrantAt).toHaveBeenCalledWith(ID)
  })

  it('lowercases an uppercase uuid after validation: every downstream call gets the canonical id', async () => {
    expect(await run({ userId: ID.toUpperCase() })).toEqual({ status: 'done', username: 'maria' })
    for (const fn of [m.accountUsername, m.isAdminTarget, m.adminLastGrantAt, m.purgeOwnerObjects, m.deleteAuthUser]) expect(fn).toHaveBeenCalledWith(ID)
    expect((m.disableAccount.mock.calls[0]?.[1] as FormData).get('userId')).toBe(ID)
  })

  it('lowercases the uuid for the count action too', async () => {
    await boardsCreatedAction(ID.toUpperCase())
    expect(m.adminBoardsCreated).toHaveBeenCalledWith(ID)
  })
})

describe('boardsCreatedAction', () => {
  it('returns the Boards count for an admin', async () => {
    expect(await boardsCreatedAction(ID)).toEqual({ status: 'loaded', count: 2 })
    expect(m.adminBoardsCreated).toHaveBeenCalledWith(ID)
  })

  it('answers { status: error } and reads nothing when signed out', async () => {
    m.user = null
    expect(await boardsCreatedAction(ID)).toEqual({ status: 'error' })
    expect(m.adminBoardsCreated).not.toHaveBeenCalled()
  })

  it('answers { status: error } and reads nothing when the caller is not an admin', async () => {
    m.isAdmin.mockResolvedValue(false)
    expect(await boardsCreatedAction(ID)).toEqual({ status: 'error' })
    expect(m.adminBoardsCreated).not.toHaveBeenCalled()
  })

  it.each([['nope'], [''], [undefined], [null], [42], [{ id: ID }]])('answers { status: error } for the userId %j and reads nothing', async (bad) => {
    expect(await boardsCreatedAction(bad as never)).toEqual({ status: 'error' })
    expect(m.adminBoardsCreated).not.toHaveBeenCalled()
  })

  it('passes a failed read through as { status: error }', async () => {
    m.adminBoardsCreated.mockResolvedValue({ status: 'error' })
    expect(await boardsCreatedAction(ID)).toEqual({ status: 'error' })
  })
})
