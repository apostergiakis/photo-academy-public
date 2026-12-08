import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// P4: the server read behind the card. Owner-only by `.eq('owner_id', user.id)` on top of RLS; thumbnails only through shotImageUrls;
// every failure is silent ([]), because the card is optional and usually absent. The fake does not filter, so the rows it returns include
// shots the pure filter must drop (outside the window, already a "before").
// Assumed shapes: `shots` rows embed `shot_links(assignment_slug)`; a `shot_pairs` read with `.eq('owner_id', user.id)` returns { before_shot_id }.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { myYearAgo } = await import('@/domains/shots')

const NOW = new Date('2026-10-17T15:30:00Z')
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const shotRow = (n: number, takenAt: string | null, createdAt = '2026-10-01T00:00:00Z', slugs: string[] = []) => ({
  id: id(n), owner_id: USER_ID, created_at: createdAt, taken_at: takenAt, shot_links: slugs.map((assignment_slug) => ({ assignment_slug })),
})
const arrange = (rows: unknown[], beforeIds: string[] = []) => {
  db.results['shots.select'] = { rows }
  db.results['shot_pairs.select'] = { rows: beforeIds.map((before_shot_id) => ({ before_shot_id })) }
}

beforeEach(() => {
  db.reset()
  resetR2()
  vi.restoreAllMocks()
})

describe('myYearAgo', () => {
  it('returns the shots in the window nearest-first with their link slugs, dates and signed thumbnails', async () => {
    arrange([shotRow(1, '2025-10-24T12:00:00Z'), shotRow(2, '2025-10-17T12:00:00Z', undefined, ['c/light-and-shadow', 'c/framing']), shotRow(3, null, '2025-10-15T12:00:00Z')])
    const out = await myYearAgo(NOW)
    expect(out.map((s) => s.id)).toEqual([id(2), id(3), id(1)])
    expect(out[0]).toMatchObject({ id: id(2), takenAt: '2025-10-17T12:00:00Z', createdAt: '2026-10-01T00:00:00Z', assignmentSlugs: ['c/light-and-shadow', 'c/framing'] })
    expect(out[1]).toMatchObject({ takenAt: null, createdAt: '2025-10-15T12:00:00Z', assignmentSlugs: [] })
    expect(out[0]!.thumbUrl).toContain(shotKeys(USER_ID, id(2)).thumb)
  })

  it('applies the pure filter to what the database returned: day -8 and +8 are dropped, and so is a shot that is already a "before" (G6)', async () => {
    arrange(
      [shotRow(1, '2025-10-09T12:00:00Z'), shotRow(2, '2025-10-25T00:00:00Z'), shotRow(3, '2025-10-17T12:00:00Z'), shotRow(4, '2025-10-18T12:00:00Z')],
      [id(3)],
    )
    expect((await myYearAgo(NOW)).map((s) => s.id)).toEqual([id(4)])
  })

  it('keeps at most 3 of many', async () => {
    arrange([1, 2, 3, 4, 5].map((n) => shotRow(n, `2025-10-${String(10 + n)}T12:00:00Z`)))
    expect(await myYearAgo(NOW)).toHaveLength(3)
  })

  it('filters shots and shot_pairs by owner_id = the session user, and bounds the shots read to a date range', async () => {
    arrange([shotRow(1, '2025-10-17T12:00:00Z')])
    await myYearAgo(NOW)
    const shotRead = db.of('shots', 'select')[0]!
    expect(shotRead.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(shotRead.chain.some(([m]) => ['gte', 'gt', 'lte', 'lt', 'or'].includes(m))).toBe(true)
    const pairRead = db.of('shot_pairs', 'select')
    expect(pairRead).toHaveLength(1)
    expect(pairRead[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
  })

  it("signs thumbnails only through shotImageUrls: only keys of the caller's own shots", async () => {
    // ids 11 and 12 on purpose: id(1) and id(2) equal USER_ID and OTHER_ID, which would make the not.toContain check collide.
    arrange([shotRow(11, '2025-10-17T12:00:00Z'), shotRow(12, '2025-10-16T12:00:00Z')])
    await myYearAgo(NOW)
    const signed = r2.signGet.mock.calls.map((c) => c[0] as string)
    expect(signed.length).toBeGreaterThan(0)
    for (const key of signed) expect(key).toContain(`${USER_ID}/`)
    for (const key of signed) expect(key).not.toContain(OTHER_ID)
    expect(signed).toContain(shotKeys(USER_ID, id(11)).thumb)
  })

  it.each([
    ['no shots at all', [], []],
    ['no shot in the window', [shotRow(1, '2025-10-09T12:00:00Z'), shotRow(2, '2026-10-01T12:00:00Z')], []],
    ['every shot in the window already a before', [shotRow(1, '2025-10-17T12:00:00Z')], [id(1)]],
  ])('returns [] for %s and signs nothing', async (_name, rows, before) => {
    arrange(rows, before)
    expect(await myYearAgo(NOW)).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('signed out: [] and no read at all', async () => {
    db.reset(null)
    arrange([shotRow(1, '2025-10-17T12:00:00Z')])
    expect(await myYearAgo(NOW)).toEqual([])
    expect(db.calls).toHaveLength(0)
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('does not return another learner\'s shot: with a different session user the owner filter follows the session, never a parameter', async () => {
    db.reset({ id: OTHER_ID })
    arrange([])
    await myYearAgo(NOW)
    expect(db.of('shots', 'select')[0]!.chain).toContainEqual(['eq', 'owner_id', OTHER_ID])
    expect(db.of('shots', 'select')[0]!.chain).not.toContainEqual(['eq', 'owner_id', USER_ID])
  })

  describe('a failed read is silent: [] (the card renders nothing), never a throw, and only the code is logged', () => {
    it('shots read fails', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      db.results['shots.select'] = { error: { code: '57014', message: `secret row data ${SHOT_A}` } }
      db.results['shot_pairs.select'] = { rows: [] }
      await expect(myYearAgo(NOW)).resolves.toEqual([])
      expect(JSON.stringify(log.mock.calls)).not.toContain('secret row data')
    })

    it('pairs read fails (G6 cannot be applied, so nothing is shown rather than a possibly-wrong card)', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      db.results['shots.select'] = { rows: [shotRow(1, '2025-10-17T12:00:00Z')] }
      db.results['shot_pairs.select'] = { error: { code: '57014', message: `secret row data ${SHOT_B}` } }
      await expect(myYearAgo(NOW)).resolves.toEqual([])
      expect(JSON.stringify(log.mock.calls)).not.toContain('secret row data')
    })

    it('signing throws', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      arrange([shotRow(1, '2025-10-17T12:00:00Z')])
      r2.signGet.mockRejectedValue(new Error('r2 down'))
      await expect(myYearAgo(NOW)).resolves.toEqual([])
    })
  })
})
