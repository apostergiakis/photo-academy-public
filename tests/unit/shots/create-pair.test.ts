import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, SHOT_A, SHOT_B, USER_ID } from './support'

// P3 contract seam 1: createPair -> shot_pairs. P1's RLS test pins the DB codes (23505 duplicate after_shot_id, 42501 foreign shot).
// Assumed result shape (mirrors saveSelfCritique): { ok: true } | { ok: false, error: 'invalid' | 'unauthenticated' | 'not_found' |
// 'already_paired' | 'failed' }; never throws, never echoes an id or database text.
// Tie rule (documented decision): equal shot dates order by created_at, then id, ascending (see order-pair.test.ts).
const mocks = vi.hoisted(() => ({ revalidatePath: vi.fn(), redirect: vi.fn() }))
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath, revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))

const { createPair } = await import('@/domains/shots/server/pairs')
const { createPairAction } = await import('@/domains/shots/server/pairs-actions')

const OLD = { id: SHOT_A, created_at: '2026-10-01T00:00:00Z', taken_at: '2026-01-05T00:00:00Z' }
const NEW = { id: SHOT_B, created_at: '2026-02-01T00:00:00Z', taken_at: null }
const shotReads = () => db.of('shots', 'select')
const inserts = () => db.of('shot_pairs', 'insert')
const arrange = (rows: unknown[] = [OLD, NEW]) => {
  db.results['shots.select'] = { rows }
  db.results['shot_pairs.insert'] = {}
}

beforeEach(() => {
  db.reset()
  mocks.revalidatePath.mockReset()
  mocks.redirect.mockReset()
})

describe('createPair: saves the pair, older shot first', () => {
  it('inserts owner_id from getUser with the older shot (taken_at 5 Jan beats created_at) as before, whichever order it is called in', async () => {
    arrange()
    expect(await createPair(SHOT_B, SHOT_A)).toEqual({ ok: true })
    expect(await createPair(SHOT_A, SHOT_B)).toEqual({ ok: true })
    expect(inserts()).toHaveLength(2)
    for (const call of inserts()) expect(call.payload).toEqual({ owner_id: USER_ID, before_shot_id: SHOT_A, after_shot_id: SHOT_B })
  })

  it('orders by created_at when neither shot has taken_at', async () => {
    arrange([{ id: SHOT_A, created_at: '2026-05-01T00:00:00Z', taken_at: null }, { id: SHOT_B, created_at: '2026-03-01T00:00:00Z', taken_at: null }])
    await createPair(SHOT_A, SHOT_B)
    expect(inserts()[0]!.payload).toEqual({ owner_id: USER_ID, before_shot_id: SHOT_B, after_shot_id: SHOT_A })
  })

  it('breaks an equal shot date by created_at, then by id (deterministic, whichever order it is called in)', async () => {
    arrange([{ id: SHOT_B, created_at: '2026-03-01T08:00:00Z', taken_at: '2026-03-03T10:00:00Z' }, { id: SHOT_A, created_at: '2026-03-01T09:00:00Z', taken_at: '2026-03-03T10:00:00Z' }])
    await createPair(SHOT_A, SHOT_B)
    expect(inserts()[0]!.payload).toMatchObject({ before_shot_id: SHOT_B, after_shot_id: SHOT_A })
    db.calls = []
    arrange([{ id: SHOT_B, created_at: '2026-03-01T08:00:00Z', taken_at: null }, { id: SHOT_A, created_at: '2026-03-01T08:00:00Z', taken_at: null }])
    await createPair(SHOT_B, SHOT_A)
    expect(inserts()[0]!.payload).toMatchObject({ before_shot_id: SHOT_A, after_shot_id: SHOT_B })
  })

  it('re-reads both shots through the user client filtered by owner_id before inserting, and inserts only the three granted columns', async () => {
    arrange()
    await createPair(SHOT_A, SHOT_B)
    expect(shotReads()).toHaveLength(1)
    const chain = shotReads()[0]!.chain
    expect(chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(JSON.stringify(chain)).toContain(SHOT_A)
    expect(JSON.stringify(chain)).toContain(SHOT_B)
    expect(Object.keys(inserts()[0]!.payload as object).sort()).toEqual(['after_shot_id', 'before_shot_id', 'owner_id'])
    expect(db.calls.findIndex((c) => c.table === 'shot_pairs')).toBeGreaterThan(db.calls.findIndex((c) => c.table === 'shots'))
  })

  it('takes owner_id from getUser, not from a forged third argument or the session cookie', async () => {
    arrange()
    await (createPair as (...a: unknown[]) => Promise<unknown>)(SHOT_A, SHOT_B, OTHER_ID)
    expect(inserts()[0]!.payload).toMatchObject({ owner_id: USER_ID })
    expect(JSON.stringify(db.calls)).not.toContain('forged-session-user')
    expect(JSON.stringify(db.calls)).not.toContain(OTHER_ID)
  })

  it('revalidates /shots and both lightboxes after a save', async () => {
    arrange()
    await createPair(SHOT_A, SHOT_B)
    const paths = mocks.revalidatePath.mock.calls.map((c) => c[0])
    expect(paths).toEqual(expect.arrayContaining(['/shots', `/shots/${SHOT_A}`, `/shots/${SHOT_B}`]))
  })

  it('accepts uppercase uuids', async () => {
    arrange()
    expect(await createPair(SHOT_A.toUpperCase(), SHOT_B.toUpperCase())).toEqual({ ok: true })
  })
})

describe('createPair: input it must refuse', () => {
  it.each([
    ['the same id twice', SHOT_A, SHOT_A],
    ['the same id in different case', SHOT_A, SHOT_A.toUpperCase()],
    ['a non-uuid', SHOT_A, 'nope'],
    ['a path-like id', SHOT_A, `../${SHOT_B}`],
    ['an empty string', '', SHOT_B],
    ['undefined', SHOT_A, undefined],
    ['null', null, SHOT_B],
    ['a number', SHOT_A, 42],
    ['an object', { id: SHOT_A }, SHOT_B],
  ])('refuses %s as invalid with no shot read, no insert, no revalidate', async (_n, a, b) => {
    expect(await createPair(a, b)).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toHaveLength(0)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it('refuses a signed-out caller, checked before validation and before any database call', async () => {
    db.user = null
    arrange()
    expect(await createPair(SHOT_A, SHOT_B)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(await createPair('nope', 'nope')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.calls).toHaveLength(0)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('createPair: a shot that is foreign or missing', () => {
  it.each([
    ['one of the two is not returned (foreign, hidden by owner_id and RLS)', [OLD]],
    ['neither is returned', []],
  ])('%s: generic not_found, nothing written, no id in the result', async (_n, rows) => {
    arrange(rows)
    const out = await createPair(SHOT_A, SHOT_B)
    expect(out).toEqual({ ok: false, error: 'not_found' })
    expect(JSON.stringify(out)).not.toContain(SHOT_A)
    expect(inserts()).toHaveLength(0)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it('an RLS refusal at insert (42501) is a generic failure that echoes nothing', async () => {
    arrange()
    db.results['shot_pairs.insert'] = { error: { code: '42501', message: `new row violates row-level security policy for table "shot_pairs" ${SHOT_A}` } }
    const out = await createPair(SHOT_A, SHOT_B)
    expect(out).toEqual({ ok: false, error: 'failed' })
    expect(JSON.stringify(out)).not.toMatch(/row-level|42501|shot_pairs|1111/)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it('a database error reading the shots is a generic failure with no insert', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const out = await createPair(SHOT_A, SHOT_B)
    expect(out).toEqual({ ok: false, error: 'failed' })
    expect(JSON.stringify(out)).not.toContain('secret-db-text')
    expect(inserts()).toHaveLength(0)
  })
})

describe('createPair: G1 duplicate after_shot_id', () => {
  it('maps 23505 to already_paired, writes nothing more, does not revalidate and does not retry', async () => {
    arrange()
    db.results['shot_pairs.insert'] = { error: { code: '23505', message: 'duplicate key value violates unique constraint "shot_pairs_after_shot_id_key"' } }
    const out = await createPair(SHOT_A, SHOT_B)
    expect(out).toEqual({ ok: false, error: 'already_paired' })
    expect(JSON.stringify(out)).not.toMatch(/duplicate|constraint|shot_pairs/)
    expect(inserts()).toHaveLength(1)
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it('maps only 23505 to already_paired; any other insert error is failed', async () => {
    arrange()
    db.results['shot_pairs.insert'] = { error: { code: '23514', message: 'check violation' } }
    expect(await createPair(SHOT_A, SHOT_B)).toEqual({ ok: false, error: 'failed' })
  })
})

describe('createPairAction (pick-mode form action)', () => {
  const form = (source: unknown, target: unknown) => {
    const f = new FormData()
    if (source !== undefined) f.set('source', String(source))
    if (target !== undefined) f.set('target', String(target))
    return f
  }
  const idle = { status: 'idle' } as const

  it('on success revalidates and redirects to the source lightbox with #pairs, returning no state', async () => {
    arrange()
    mocks.redirect.mockImplementation(() => {
      throw new Error('NEXT_REDIRECT')
    })
    await expect(createPairAction(idle, form(SHOT_B, SHOT_A))).rejects.toThrow('NEXT_REDIRECT')
    expect(mocks.redirect).toHaveBeenCalledWith(`/shots/${SHOT_B}#pairs`)
    expect(inserts()[0]!.payload).toMatchObject({ before_shot_id: SHOT_A, after_shot_id: SHOT_B })
  })

  it.each([
    ['already_paired', { rows: [OLD, NEW], err: { code: '23505', message: 'dup' } }, 'The newer of these shots already has a Before. Unpair it in its lightbox first, or choose another shot.'],
    ['failed', { rows: [OLD, NEW], err: { code: '42501', message: 'rls' } }, "Couldn't pair these shots. Try again."],
    ['not_found', { rows: [OLD], err: null }, "One of these shots couldn't be found. It may have been deleted."],
  ])('returns an error state coded %s with the spec message, and no redirect', async (code, { rows, err }, message) => {
    arrange(rows)
    db.results['shot_pairs.insert'] = { error: err }
    expect(await createPairAction(idle, form(SHOT_A, SHOT_B))).toEqual({ status: 'error', code, message })
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it('signed out: an unauthenticated error state with the sign-in message', async () => {
    db.user = null
    expect(await createPairAction(idle, form(SHOT_A, SHOT_B))).toEqual({ status: 'error', code: 'unauthenticated', message: "You're signed out. Sign in and try again." })
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it.each([
    ['a missing target', form(SHOT_A, undefined)],
    ['a non-uuid source', form('nope', SHOT_B)],
    ['the same shot twice', form(SHOT_A, SHOT_A)],
  ])('%s: an invalid error state, no database call', async (_n, f) => {
    const out = await createPairAction(idle, f)
    expect(out).toMatchObject({ status: 'error', code: 'invalid' })
    expect(db.calls).toHaveLength(0)
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it('a non-FormData argument is an invalid error state', async () => {
    expect(await createPairAction(idle, {} as FormData)).toMatchObject({ status: 'error', code: 'invalid' })
  })
})
