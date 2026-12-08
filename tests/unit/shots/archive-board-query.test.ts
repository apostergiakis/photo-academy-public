import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BOARD_ID } from '../../fixtures/board-page'
import { db, SHOT_A, USER_ID } from './support'

// B6: myShots with the Board filter, Supabase mocked as in archive.test.ts. The Board filter joins the Shot's links (inner)
// and keeps links to that Board, on top of the owner filter. Red first: myShots ignores `board`.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { myShots } = await import('@/domains/shots/server/archive')

const NONE = { course: null, assignment: null, device: null, shared: false } as const
type Chain = { chain: [string, ...unknown[]][] }
const chainOf = (c: Chain, m: string) => c.chain.filter(([name]) => name === m)
const archiveQueries = () => db.of('shots', 'select').filter((c) => chainOf(c, 'select').some(([, cols]) => String(cols).includes('shot_links')))

beforeEach(() => {
  db.reset()
  db.results['shots.select'] = {
    rows: [{ id: SHOT_A, owner_id: USER_ID, created_at: '2026-10-12T10:00:00Z', taken_at: null, device_type: 'camera', shot_links: [{ assignment_slug: null }] }],
  }
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('myShots: Board filter', () => {
  it('inner-joins the links and keeps links to that Board, still scoped to the owner', async () => {
    await myShots({ ...NONE, board: BOARD_ID })
    const q = archiveQueries()
    expect(q).toHaveLength(1)
    expect(String(chainOf(q[0]!, 'select')[0]?.[1])).toContain('shot_links!inner')
    expect(q[0]!.chain).toContainEqual(['eq', 'shot_links.board_id', BOARD_ID])
    expect(chainOf(q[0]!, 'eq').filter(([, col]) => col === 'owner_id')).toEqual([['eq', 'owner_id', USER_ID]])
  })

  it.each([[undefined], [null]])('with board %j adds no Board condition and does not inner-join the links', async (board) => {
    await myShots({ ...NONE, board })
    const q = archiveQueries()[0]!
    expect(chainOf(q, 'eq').some(([, col]) => String(col).includes('board_id'))).toBe(false)
    expect(String(chainOf(q, 'select')[0]?.[1])).not.toContain('!inner')
  })

  it('combines with the device and Shared filters', async () => {
    await myShots({ ...NONE, board: BOARD_ID, device: 'phone', shared: true })
    const q = archiveQueries()[0]!
    expect(q.chain).toContainEqual(['eq', 'shot_links.board_id', BOARD_ID])
    expect(q.chain).toContainEqual(['eq', 'device_type', 'phone'])
    expect(q.chain).toContainEqual(['eq', 'is_shared', true])
  })
})
