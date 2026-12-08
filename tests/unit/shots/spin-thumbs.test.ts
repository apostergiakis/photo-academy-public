import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// S5 characterisation (passes on the existing code by design): `spinThumbs(spinIds)` feeds the past-spins list: per
// spin the first two thumbs in posting order plus the shot count. Same Supabase and R2 mocks as walls.test.ts.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { spinThumbs } = await import('@/domains/shots/server/walls')

const SPIN_1 = '00000000-0000-4000-8000-0000000000a1'
const SPIN_2 = '00000000-0000-4000-8000-0000000000a2'
const SHOT_C = '33333333-3333-4333-8333-333333333333'
type Chain = { chain: [string, ...unknown[]][] }
const chainOf = (c: Chain, m: string) => c.chain.filter(([name]) => name === m)
const thumbQueries = () => db.of('shots', 'select').filter((c) => chainOf(c, 'select').some(([, cols]) => String(cols).includes('shot_links')))
const row = (id: string, ...spins: (string | null)[]) => ({ id, owner_id: USER_ID, shot_links: spins.map((spin_id) => ({ spin_id })) })
// The signing re-select (shotImageUrls) is the shots select with `.in('id', …)`; the mock returns the same rows for it,
// so what spinThumbs chose to sign is read from the ids it asked for.
const signedIds = () => db.of('shots', 'select').flatMap((c) => chainOf(c, 'in').filter(([, col]) => col === 'id').map(([, , v]) => v as string[]))

beforeEach(() => {
  db.reset()
  resetR2()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('spinThumbs: input and caller', () => {
  it.each([[[]], [['not-a-uuid']], [[SPIN_1, 'x']], [[SPIN_1, "'; drop table shots;--"]], ['composition/follow-me'], [null], [undefined], [{ 0: SPIN_1 }]])(
    'returns {} without querying or signing for the input %j',
    async (input) => {
      expect(await spinThumbs(input as never)).toEqual({})
      expect(db.calls).toHaveLength(0)
      expect(r2.signGet).not.toHaveBeenCalled()
    },
  )
  it('returns {} without querying shots or signing when nobody is signed in', async () => {
    db.reset(null)
    db.results['shots.select'] = { rows: [row(SHOT_A, SPIN_1)] }
    expect(await spinThumbs([SPIN_1])).toEqual({})
    expect(db.of('shots', 'select')).toHaveLength(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('asks for the signed-in user’s own shots on the given spins, oldest first (owner filter on top of RLS)', async () => {
    db.results['shots.select'] = { rows: [] }
    await spinThumbs([SPIN_1, SPIN_2])
    const q = thumbQueries()
    expect(q).toHaveLength(1)
    expect(String(chainOf(q[0]!, 'select')[0]?.[1])).toContain('shot_links!inner')
    expect(q[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(q[0]!.chain).toContainEqual(['in', 'shot_links.spin_id', [SPIN_1, SPIN_2]])
    expect(chainOf(q[0]!, 'order').map(([, col]) => col)).toEqual(['created_at', 'id'])
  })
  it('filters owner_id to the id getUser returns, not the session’s', async () => {
    db.reset({ id: OTHER_ID })
    db.results['shots.select'] = { rows: [] }
    await spinThumbs([SPIN_1])
    const owners = chainOf(thumbQueries()[0]!, 'eq').filter(([, col]) => col === 'owner_id').map(([, , v]) => v)
    expect(owners).toEqual([OTHER_ID])
    expect(JSON.stringify(thumbQueries()[0]!.chain)).not.toContain('forged-session-user')
  })
})

describe('spinThumbs: result', () => {
  it('gives each spin at most its first two thumbs in row order, and the full count', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A, SPIN_1), row(SHOT_B, SPIN_1), row(SHOT_C, SPIN_1)] }
    const r = await spinThumbs([SPIN_1])
    expect(r).toEqual({
      [SPIN_1]: { urls: [expect.stringContaining(shotKeys(USER_ID, SHOT_A).thumb), expect.stringContaining(shotKeys(USER_ID, SHOT_B).thumb)], count: 3 },
    })
    expect(signedIds()).toEqual([[SHOT_A, SHOT_B]]) // the third frame is never signed
  })
  it('leaves a spin with no shots out of the result', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A, SPIN_1)] }
    const r = await spinThumbs([SPIN_1, SPIN_2])
    expect(Object.keys(r)).toEqual([SPIN_1])
  })
  it('counts a shot linked to two spins under both, signing it once, and ignores assignment links (null spin_id)', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A, SPIN_1, SPIN_2, null), row(SHOT_B, null)] }
    const r = await spinThumbs([SPIN_1, SPIN_2])
    expect(r[SPIN_1]?.count).toBe(1)
    expect(r[SPIN_2]?.count).toBe(1)
    expect(Object.keys(r).sort()).toEqual([SPIN_1, SPIN_2])
    expect(signedIds()).toEqual([[SHOT_A]]) // once, and the assignment-only shot is not signed
  })
  it('returns {} and signs nothing when the user has no shots on those spins', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await spinThumbs([SPIN_1])).toEqual({})
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('keeps the count but gives null urls when signing fails', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A, SPIN_1), row(SHOT_B, SPIN_1), row(SHOT_C, SPIN_1)] }
    r2.signGet.mockRejectedValue(new Error('R2 not configured'))
    expect(await spinThumbs([SPIN_1])).toEqual({ [SPIN_1]: { urls: [null, null], count: 3 } })
  })
  it('throws, logging only the error code, when the query errors', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await spinThumbs([SPIN_1]).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(vi.mocked(console.error).mock.calls.some((c) => c.some((a) => JSON.stringify(a) === JSON.stringify({ code: 'XX000' })))).toBe(true)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
})
