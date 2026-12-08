import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, SHOT_A, SHOT_B, USER_ID } from './support'

// E1: setShotShared(prev, formData) is a public endpoint ('use server'). Contract the implementer must match:
//   FormData fields: shotId (uuid) and shared, encoded as the exact strings "true" or "false" (anything else is invalid).
//   Result: { status: 'ok', shotId, shared } | { status: 'not_found' | 'unauthenticated' | 'invalid' | 'server_error' }
//   (failures may carry extra fields such as a message; the UI switches on `status`, never on text).
//   Flow: instanceof FormData -> Zod -> getUser() -> update({ is_shared }) keyed on id AND owner_id = user.id (RLS is the
//   gate, this is belt and braces) -> 0 rows is not_found -> revalidatePath only on success.
// Supabase is the chainable recorder from ./support; getSession is primed with a forged user to catch a trusting action.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { setShotShared } = await import('@/domains/shots/server/sharing')
const { revalidatePath } = await import('next/cache')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const run = (fd: unknown) => setShotShared({ status: 'idle' }, fd as FormData)
const updates = () => db.of('shots', 'update')
const wrote = () => db.calls.length > 0

beforeEach(() => {
  db.reset()
  db.results['shots.update'] = { rows: [{ id: SHOT_A }] }
  vi.mocked(revalidatePath).mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('setShotShared: success', () => {
  it.each([['true', true], ['false', false]])('shared=%s updates only is_shared on that Shot and answers ok with the new state', async (raw, shared) => {
    expect(await run(form({ shotId: SHOT_A, shared: raw }))).toMatchObject({ status: 'ok', shotId: SHOT_A, shared })
    expect(updates()).toHaveLength(1)
    expect(updates()[0]!.table).toBe('shots')
    expect(updates()[0]!.payload).toEqual({ is_shared: shared }) // exactly one column: never is_hidden, owner_id or EXIF
    expect(updates()[0]!.chain).toContainEqual(['eq', 'id', SHOT_A])
    expect(revalidatePath).toHaveBeenCalled()
  })

  it('keys the update on the verified session user (getUser), on top of RLS', async () => {
    await run(form({ shotId: SHOT_A, shared: 'true' }))
    expect(updates()[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(updates()[0]!.chain).not.toContainEqual(['eq', 'owner_id', 'forged-session-user'])
  })

  it('ignores a forged owner_id and any extra field in the form: the payload and filters do not change', async () => {
    const out = await run(form({ shotId: SHOT_A, shared: 'true', owner_id: OTHER_ID, ownerId: OTHER_ID, is_hidden: 'false', isHidden: 'false', aperture: '1.2', redirectTo: 'https://evil.example' }))
    expect(out).toMatchObject({ status: 'ok', shotId: SHOT_A, shared: true })
    expect(updates()).toHaveLength(1)
    expect(updates()[0]!.payload).toEqual({ is_shared: true })
    expect(updates()[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(JSON.stringify(updates()[0]!.chain)).not.toContain(OTHER_ID)
  })
})

describe('setShotShared: input it must refuse before touching the database', () => {
  it.each([
    ['a missing shotId', form({ shared: 'true' })],
    ['a non-uuid shotId', form({ shotId: 'nope', shared: 'true' })],
    ['a path-like shotId', form({ shotId: `../${SHOT_A}`, shared: 'true' })],
    ['a uuid with trailing text', form({ shotId: `${SHOT_A} `, shared: 'true' })],
    ['a missing shared', form({ shotId: SHOT_A })],
    ['an empty shared', form({ shotId: SHOT_A, shared: '' })],
    ['shared "yes"', form({ shotId: SHOT_A, shared: 'yes' })],
    ['shared "1"', form({ shotId: SHOT_A, shared: '1' })],
    ['shared "on"', form({ shotId: SHOT_A, shared: 'on' })],
    ['shared "TRUE"', form({ shotId: SHOT_A, shared: 'TRUE' })],
    ['shared "true " with trailing space', form({ shotId: SHOT_A, shared: 'true ' })],
    ['shared as JSON', form({ shotId: SHOT_A, shared: '{"a":1}' })],
    ['shared under another field name', form({ shotId: SHOT_A, is_shared: 'true', share: 'true' })],
  ])('answers invalid for %s and runs no query and no revalidate', async (_name, fd) => {
    expect(await run(fd)).toMatchObject({ status: 'invalid' })
    expect(wrote()).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    ['a plain object', { shotId: SHOT_A, shared: 'true' }],
    ['a string', SHOT_A],
    ['null', null],
    ['undefined', undefined],
  ])('answers invalid (never throws) when the form is %s rather than FormData', async (_name, fd) => {
    expect(await run(fd)).toMatchObject({ status: 'invalid' })
    expect(wrote()).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('setShotShared: authentication and failures', () => {
  it('answers unauthenticated without a verified user (getSession is not trusted) and writes nothing', async () => {
    db.reset(null)
    expect(await run(form({ shotId: SHOT_A, shared: 'true' }))).toMatchObject({ status: 'unauthenticated' })
    expect(wrote()).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('answers not_found when no row changed (a foreign or unknown Shot id) and does not revalidate', async () => {
    db.results['shots.update'] = { rows: [] }
    expect(await run(form({ shotId: SHOT_B, shared: 'true' }))).toMatchObject({ status: 'not_found' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('answers server_error for a database error, with no database text in the result, and does not revalidate', async () => {
    db.results['shots.update'] = { rows: [], error: { code: 'XX000', message: 'secret-internal-detail' } }
    const out = await run(form({ shotId: SHOT_A, shared: 'true' }))
    expect(out).toMatchObject({ status: 'server_error' })
    expect(JSON.stringify(out)).not.toContain('secret-internal-detail')
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
