import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// Characterisation (B3): `boardWall(boardId, scope)` in shots/server/walls.ts exists, so these pass on the current code
// by design. Same Supabase and R2 mocks as spin-wall-query.test.ts. The mock does not filter rows, so the filters are
// asserted on the recorded query chain. The app-side membership check sits on top of RLS because shared Shots are
// readable by everyone (E3): without it a non-member would get the Board's shared Shots.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { boardWall } = await import('@/domains/shots')

const BOARD = '00000000-0000-4000-8000-0000000000b1'
type Chain = { chain: [string, ...unknown[]][] }
const chainOf = (c: Chain, m: string) => c.chain.filter(([name]) => name === m)
const wallQueries = () => db.of('shots', 'select').filter((c) => chainOf(c, 'select').some(([, cols]) => String(cols).includes('shot_links')))
const row = (id: string, ownerId = USER_ID, createdAt = '2026-10-12T10:00:00Z') => ({
  id, owner_id: ownerId, created_at: createdAt, taken_at: null, is_shared: true, is_hidden: false, shot_links: [{ board_id: BOARD }],
})
const asMember = () => (db.results['board_members.select'] = { rows: [{ user_id: USER_ID }] })

beforeEach(() => {
  db.reset()
  resetR2()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('boardWall', () => {
  it.each([[undefined], [null], [42], [{}], [''], ['not-a-uuid'], [`${BOARD}/../x`]])(
    'returns [] for the non-uuid id %j without querying or signing',
    async (input) => {
      expect(await boardWall(input)).toEqual([])
      expect(db.calls).toHaveLength(0)
      expect(r2.signGet).not.toHaveBeenCalled()
    },
  )
  it('returns [] without any membership or shots query when nobody is signed in', async () => {
    db.reset(null)
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    expect(await boardWall(BOARD)).toEqual([])
    expect(db.calls).toHaveLength(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it.each(['members', 'mine'] as const)('returns [] and issues no shots query for a non-member (%s scope), even if shared rows would be readable', async (scope) => {
    db.results['board_members.select'] = { rows: [] }
    db.results['shots.select'] = { rows: [row(SHOT_A, OTHER_ID)] }
    expect(await boardWall(BOARD, scope)).toEqual([])
    expect(db.of('shots', 'select')).toHaveLength(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })
  it('checks membership for this Board and the signed-in user (the id getUser returns)', async () => {
    db.reset({ id: OTHER_ID })
    db.results['board_members.select'] = { rows: [{ user_id: OTHER_ID }] }
    db.results['shots.select'] = { rows: [] }
    await boardWall(BOARD)
    const m = db.of('board_members', 'select')
    expect(m).toHaveLength(1)
    expect(m[0]!.chain).toContainEqual(['eq', 'board_id', BOARD])
    expect(m[0]!.chain).toContainEqual(['eq', 'user_id', OTHER_ID])
  })
  it('throws, logging only the code, when the membership read errors, and reads no shots', async () => {
    db.results['board_members.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await boardWall(BOARD).catch((e: unknown) => e)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(db.of('shots', 'select')).toHaveLength(0)
  })

  it('members scope: a member gets every co-member’s Shots in the wall shape, filtered by this board_id and not by owner', async () => {
    asMember()
    db.results['shots.select'] = { rows: [row(SHOT_A, USER_ID), row(SHOT_B, OTHER_ID, '2026-10-13T10:00:00Z')] }
    const wall = await boardWall(BOARD, 'members')
    expect(wall).toEqual([
      { id: SHOT_A, createdAt: '2026-10-12T10:00:00Z', takenAt: null, isShared: true, isHidden: false, assignmentSlugs: [], thumbUrl: expect.stringContaining(shotKeys(USER_ID, SHOT_A).thumb) },
      { id: SHOT_B, createdAt: '2026-10-13T10:00:00Z', takenAt: null, isShared: true, isHidden: false, assignmentSlugs: [], thumbUrl: expect.stringContaining(shotKeys(OTHER_ID, SHOT_B).thumb) },
    ])
    const q = wallQueries()
    expect(q).toHaveLength(1)
    expect(String(chainOf(q[0]!, 'select')[0]?.[1])).toContain('shot_links!inner')
    expect(q[0]!.chain).toContainEqual(['eq', 'shot_links.board_id', BOARD])
    expect(chainOf(q[0]!, 'eq').some(([, col]) => col === 'owner_id')).toBe(false)
  })
  it('defaults to the members scope', async () => {
    asMember()
    db.results['shots.select'] = { rows: [] }
    await boardWall(BOARD)
    expect(chainOf(wallQueries()[0]!, 'eq').some(([, col]) => col === 'owner_id')).toBe(false)
  })
  it('mine scope: filters owner_id to the caller as well as board_id', async () => {
    asMember()
    db.results['shots.select'] = { rows: [row(SHOT_A, USER_ID)] }
    expect((await boardWall(BOARD, 'mine')).map((s) => s.id)).toEqual([SHOT_A])
    const q = wallQueries()[0]!
    expect(q.chain).toContainEqual(['eq', 'shot_links.board_id', BOARD])
    expect(chainOf(q, 'eq').filter(([, col]) => col === 'owner_id').map(([, , v]) => v)).toEqual([USER_ID])
  })
  it('orders oldest first: created_at ascending, then id', async () => {
    asMember()
    db.results['shots.select'] = { rows: [] }
    await boardWall(BOARD)
    const orders = chainOf(wallQueries()[0]!, 'order')
    expect(orders.map(([, col]) => col)).toEqual(['created_at', 'id'])
    for (const [, , opts] of orders) expect(opts).not.toMatchObject({ ascending: false })
  })
  it('returns [] and signs nothing for an empty member wall, and degrades to a null thumbUrl when signing fails', async () => {
    asMember()
    db.results['shots.select'] = { rows: [] }
    expect(await boardWall(BOARD)).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
    db.results['shots.select'] = { rows: [row(SHOT_A)] }
    r2.signGet.mockRejectedValue(new Error('R2 not configured'))
    expect((await boardWall(BOARD)).map((s) => s.thumbUrl)).toEqual([null])
  })
  it('throws, logging only the code, when the shots query errors', async () => {
    asMember()
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await boardWall(BOARD).catch((e: unknown) => e)
    expect((err as Error).message).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})
