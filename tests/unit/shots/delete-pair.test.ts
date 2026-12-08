import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, SHOT_A, SHOT_B, USER_ID } from './support'

// P3: unpair. Assumed result shape: { ok: true } | { ok: false, error: 'invalid' | 'unauthenticated' | 'not_found' | 'failed' }.
// shot_pairs has no update grant, so unpair is a delete scoped by id AND owner_id; a delete that removes no row is not_found.
const PAIR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const mocks = vi.hoisted(() => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath, revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

const { deletePair } = await import('@/domains/shots/server/pairs')
const { deletePairAction } = await import('@/domains/shots/server/pairs-actions')

const T = 'shot_pairs'
const deletes = () => db.of(T, 'delete')
const row = { id: PAIR, before_shot_id: SHOT_A, after_shot_id: SHOT_B }

beforeEach(() => {
  db.reset()
  mocks.revalidatePath.mockReset()
})

describe('deletePair', () => {
  it('deletes by id AND owner_id = the session user, and reports ok', async () => {
    db.results[`${T}.delete`] = { rows: [row] }
    expect(await deletePair(PAIR)).toEqual({ ok: true })
    expect(deletes()).toHaveLength(1)
    expect(deletes()[0]!.chain).toEqual(expect.arrayContaining([['eq', 'id', PAIR], ['eq', 'owner_id', USER_ID]]))
    for (const op of ['insert', 'update', 'upsert']) expect(db.of(T, op)).toHaveLength(0)
    expect(db.calls.filter((c) => c.table !== T)).toHaveLength(0)
  })

  it('takes owner_id from getUser, not from a forged third argument or the session cookie', async () => {
    db.results[`${T}.delete`] = { rows: [row] }
    await (deletePair as (...a: unknown[]) => Promise<unknown>)(PAIR, OTHER_ID)
    expect(JSON.stringify(db.calls)).not.toContain(OTHER_ID)
    expect(JSON.stringify(db.calls)).not.toContain('forged-session-user')
  })

  it('revalidates My shots and both lightboxes of the removed pair', async () => {
    db.results[`${T}.delete`] = { rows: [row] }
    await deletePair(PAIR)
    expect(mocks.revalidatePath.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['/shots', `/shots/${SHOT_A}`, `/shots/${SHOT_B}`]))
  })

  it('a delete that removes no row (not yours, already gone) is not_found and revalidates nothing', async () => {
    db.results[`${T}.delete`] = { rows: [] }
    expect(await deletePair(PAIR)).toEqual({ ok: false, error: 'not_found' })
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it.each([['nope'], [''], [undefined], [null], [42], [`../${PAIR}`], [{ id: PAIR }]])('refuses the pairId %j as invalid with no database call', async (id) => {
    expect(await deletePair(id)).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toHaveLength(0)
  })

  it('refuses a signed-out caller before any database call', async () => {
    db.user = null
    expect(await deletePair(PAIR)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(await deletePair('nope')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.calls).toHaveLength(0)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it('a database error is a generic failure: no database text, no id, no revalidate', async () => {
    db.results[`${T}.delete`] = { error: { code: 'XX000', message: `secret-db-text ${PAIR}` } }
    const out = await deletePair(PAIR)
    expect(out).toEqual({ ok: false, error: 'failed' })
    expect(JSON.stringify(out)).not.toMatch(/secret-db-text|aaaaaaaa/)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('deletePairAction (Unpair form action)', () => {
  const form = (pairId?: string) => {
    const f = new FormData()
    if (pairId !== undefined) f.set('pairId', pairId)
    return f
  }
  const idle = { status: 'idle' } as const
  const UNPAIR_ERROR = "Couldn't unpair these shots. Try again."

  it('returns a done state on success', async () => {
    db.results[`${T}.delete`] = { rows: [row] }
    expect(await deletePairAction(idle, form(PAIR))).toEqual({ status: 'done' })
    expect(deletes()).toHaveLength(1)
  })

  it.each([
    ['not found', { rows: [] }],
    ['a database error', { error: { code: 'XX000', message: 'x' } }],
  ])('%s: an error state with the spec message', async (_n, res) => {
    db.results[`${T}.delete`] = res
    const out = await deletePairAction(idle, form(PAIR))
    expect(out).toMatchObject({ status: 'error', message: UNPAIR_ERROR })
  })

  it('signed out: an unauthenticated error state', async () => {
    db.user = null
    expect(await deletePairAction(idle, form(PAIR))).toMatchObject({ status: 'error', code: 'unauthenticated' })
    expect(db.calls).toHaveLength(0)
  })

  it.each([['a missing pairId', form()], ['a non-uuid pairId', form('nope')]])('%s: an invalid error state, no database call', async (_n, f) => {
    expect(await deletePairAction(idle, f)).toMatchObject({ status: 'error', code: 'invalid' })
    expect(db.calls).toHaveLength(0)
  })

  it('a non-FormData argument is an invalid error state', async () => {
    expect(await deletePairAction(idle, {} as FormData)).toMatchObject({ status: 'error', code: 'invalid' })
  })
})
