import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, USER_ID } from './support'

// P5 server read: the owner's linked Shots of the last 28 days, selecting only created_at, then the pure rhythm().
// The query shape is pinned against the recorder; its behaviour against real RLS is tests/db/rhythm-query.test.ts.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))

const { myRhythm } = await import('@/domains/shots')
const NOW = new Date('2026-10-17T12:00:00.000Z')
const DAY = 86_400_000
const ago = (d: number) => new Date(NOW.getTime() - d * DAY).toISOString()

beforeEach(() => {
  db.reset()
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

describe('myRhythm', () => {
  it("returns the weeks and count for the rows the user's client returned", async () => {
    db.results['shots.select'] = { rows: [{ created_at: ago(1) }, { created_at: ago(2) }, { created_at: ago(15) }] }
    expect(await myRhythm()).toEqual({ weeks: [false, true, false, true], count: 2 })
  })

  it('asks only the owner\'s Shots that have a link, from the last 28 days, selecting created_at only', async () => {
    db.results['shots.select'] = { rows: [] }
    await myRhythm()
    const q = db.of('shots', 'select')
    expect(q).toHaveLength(1)
    const chain = q[0]!.chain
    const select = String(chain.find(([m]) => m === 'select')?.[1])
    expect(select).toContain('created_at')
    expect(select).toContain('shot_links!inner')
    expect(select).not.toMatch(/taken_at|aperture|lens|iso|shutter|focal|device_type|is_shared/)
    expect(chain).toEqual(expect.arrayContaining([['eq', 'owner_id', USER_ID]]))
    expect(chain.some(([m, col, v]) => m === 'gte' && col === 'created_at' && v === ago(28))).toBe(true)
    expect(JSON.stringify(chain)).not.toContain(OTHER_ID)
  })

  it('rejects when the read fails, so the route can drop the line (.catch(() => null))', async () => {
    db.results['shots.select'] = { error: { message: 'boom' } }
    await expect(myRhythm()).rejects.toMatchObject({ message: expect.stringMatching(/boom/) })
  })

  it('throws without a signed-in user and never queries shots', async () => {
    db.user = null
    await expect(myRhythm()).rejects.toBeInstanceOf(Error)
    expect(db.of('shots', 'select')).toHaveLength(0)
  })
})
