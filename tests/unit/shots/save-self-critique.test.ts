import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, SHOT_A, USER_ID } from './support'

// P2 contract seam 1: saveSelfCritique -> shot_notes. P1's grants: insert(shot_id, owner_id, self_critique), update(self_critique)
// only, so a full-row upsert is refused with 42501. P1's RLS test pins the DB side. Result shape (assumed, mirrors deleteShot):
// { ok: true } | { ok: false, error: 'invalid' | 'unauthenticated' | 'failed' }; never throws, never echoes the note or the id.
const mocks = vi.hoisted(() => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath, revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { saveSelfCritique } = await import('@/domains/shots/server/self-critique')

const T = 'shot_notes'
const ops = (op: string) => db.of(T, op)
const eqs = (op: string) => ops(op)[0]!.chain.filter(([m]) => m === 'eq').map(([, col, val]) => [col, val])
/** A canned update result that differs per call: [] (no row) first, then one row. */
const updateRowsPerCall = (...perCall: unknown[][]) => {
  let n = 0
  db.results[`${T}.update`] = { get rows() { return perCall[Math.min(n++, perCall.length - 1)] } }
}

beforeEach(() => {
  db.reset()
  mocks.revalidatePath.mockReset()
})

describe('saveSelfCritique: save, edit, clear', () => {
  it('first save: a zero-row update is followed by an insert whose owner_id is the session user', async () => {
    db.results[`${T}.update`] = { rows: [] }
    expect(await saveSelfCritique(SHOT_A, 'Soften the shadows')).toEqual({ ok: true })
    expect(ops('update')).toHaveLength(1)
    expect(ops('insert')).toHaveLength(1)
    expect(ops('insert')[0]!.payload).toEqual({ shot_id: SHOT_A, owner_id: USER_ID, self_critique: 'Soften the shadows' })
    expect(ops('upsert')).toHaveLength(0)
  })

  it('takes owner_id from getUser, not from the (forged) session or a third argument', async () => {
    db.results[`${T}.update`] = { rows: [] }
    await (saveSelfCritique as (...a: unknown[]) => Promise<unknown>)(SHOT_A, 'x', OTHER_ID)
    expect(ops('insert')[0]!.payload).toMatchObject({ owner_id: USER_ID })
    expect(JSON.stringify(db.calls)).not.toContain('forged-session-user')
  })

  it('edit: the update touches ONLY self_critique, filtered by shot_id and owner_id, and no insert follows', async () => {
    db.results[`${T}.update`] = { rows: [{ shot_id: SHOT_A }] }
    expect(await saveSelfCritique(SHOT_A, 'Crop tighter')).toEqual({ ok: true })
    expect(ops('update')).toHaveLength(1)
    expect(ops('update')[0]!.payload).toEqual({ self_critique: 'Crop tighter' })
    expect(eqs('update')).toEqual(expect.arrayContaining([['shot_id', SHOT_A], ['owner_id', USER_ID]]))
    expect(ops('insert')).toHaveLength(0)
    expect(ops('upsert')).toHaveLength(0)
  })

  it('stores the trimmed text and accepts exactly 280 characters', async () => {
    db.results[`${T}.update`] = { rows: [{ shot_id: SHOT_A }] }
    await saveSelfCritique(SHOT_A, '  padded \n')
    expect(ops('update')[0]!.payload).toEqual({ self_critique: 'padded' })
    db.calls = []
    expect(await saveSelfCritique(SHOT_A, 'a'.repeat(280))).toEqual({ ok: true })
    expect(ops('update')[0]!.payload).toEqual({ self_critique: 'a'.repeat(280) })
  })

  it.each([[''], ['   '], ['\n ']])('clearing with %j deletes the note by shot_id and owner_id, with no insert or update', async (text) => {
    expect(await saveSelfCritique(SHOT_A, text)).toEqual({ ok: true })
    expect(ops('delete')).toHaveLength(1)
    expect(eqs('delete')).toEqual(expect.arrayContaining([['shot_id', SHOT_A], ['owner_id', USER_ID]]))
    for (const op of ['insert', 'update', 'upsert']) expect(ops(op)).toHaveLength(0)
  })

  it('revalidates /shots/<id> after a save, an edit and a clear', async () => {
    db.results[`${T}.update`] = { rows: [] }
    await saveSelfCritique(SHOT_A, 'a')
    db.results[`${T}.update`] = { rows: [{ shot_id: SHOT_A }] }
    await saveSelfCritique(SHOT_A, 'b')
    await saveSelfCritique(SHOT_A, '')
    expect(mocks.revalidatePath.mock.calls.map((c) => c[0])).toEqual([`/shots/${SHOT_A}`, `/shots/${SHOT_A}`, `/shots/${SHOT_A}`])
  })
})

describe('saveSelfCritique: a concurrent first save (23505 on insert)', () => {
  it('retries the update once and succeeds when it now hits the row', async () => {
    updateRowsPerCall([], [{ shot_id: SHOT_A }])
    db.results[`${T}.insert`] = { error: { code: '23505', message: 'duplicate key' } }
    expect(await saveSelfCritique(SHOT_A, 'x')).toEqual({ ok: true })
    expect(ops('update')).toHaveLength(2)
    expect(ops('insert')).toHaveLength(1)
    expect(ops('update')[1]!.payload).toEqual({ self_critique: 'x' })
    expect(ops('upsert')).toHaveLength(0)
  })

  it('retries only once: a second zero-row update is a generic failure, not a loop', async () => {
    updateRowsPerCall([])
    db.results[`${T}.insert`] = { error: { code: '23505', message: 'duplicate key' } }
    expect(await saveSelfCritique(SHOT_A, 'x')).toEqual({ ok: false, error: 'failed' })
    expect(ops('update')).toHaveLength(2)
    expect(ops('insert')).toHaveLength(1)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('saveSelfCritique: input and caller it must refuse', () => {
  it.each([['281 characters', SHOT_A, 'a'.repeat(281)], ['281 after trim', SHOT_A, ` ${'a'.repeat(281)} `]])(
    'refuses %s as invalid and writes nothing',
    async (_n, id, text) => {
      expect(await saveSelfCritique(id, text)).toEqual({ ok: false, error: 'invalid' })
      expect(db.calls).toHaveLength(0)
      expect(mocks.revalidatePath).not.toHaveBeenCalled()
    },
  )

  it.each([['nope'], [''], [undefined], [null], [42], [`../${SHOT_A}`], [{ id: SHOT_A }]])('refuses the shotId %j as invalid with no database call', async (id) => {
    expect(await saveSelfCritique(id, 'ok')).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toHaveLength(0)
  })

  it.each([[undefined], [null], [42], [{}]])('refuses the non-string text %j as invalid with no database call', async (text) => {
    expect(await saveSelfCritique(SHOT_A, text)).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toHaveLength(0)
  })

  it('refuses a signed-out caller (getUser returns no user) before any database call, for save and for clear', async () => {
    db.user = null
    expect(await saveSelfCritique(SHOT_A, 'x')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(await saveSelfCritique(SHOT_A, '')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.calls).toHaveLength(0)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it("another user's shot: the update matches nothing, RLS refuses the insert (42501), and the result is generic", async () => {
    db.results[`${T}.update`] = { rows: [] }
    db.results[`${T}.insert`] = { error: { code: '42501', message: `new row violates row-level security policy for table "shot_notes" ${SHOT_A}` } }
    const out = await saveSelfCritique(SHOT_A, 'private words')
    expect(out).toEqual({ ok: false, error: 'failed' })
    expect(JSON.stringify(out)).not.toContain('private words')
    expect(JSON.stringify(out)).not.toContain(SHOT_A)
    expect(JSON.stringify(out)).not.toMatch(/row-level|42501|shot_notes/)
    expect(ops('upsert')).toHaveLength(0)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it.each([['update', 'x'], ['delete', '']])('a database error on %s is a generic failure with no revalidate and no insert', async (op, text) => {
    db.results[`${T}.${op}`] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const out = await saveSelfCritique(SHOT_A, text)
    expect(out).toEqual({ ok: false, error: 'failed' })
    expect(JSON.stringify(out)).not.toContain('secret-db-text')
    expect(ops('insert')).toHaveLength(0)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it('never calls upsert on any path', async () => {
    db.results[`${T}.update`] = { rows: [] }
    await saveSelfCritique(SHOT_A, 'a')
    await saveSelfCritique(SHOT_A, '')
    expect(ops('upsert')).toHaveLength(0)
  })
})
