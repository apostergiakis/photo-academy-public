import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// P3: the reads behind the Pairs section and the lightbox. Owner-only by `.eq('owner_id', user.id)` on top of RLS; thumbnails are signed only
// through shotImageUrls (its own RLS re-select, pinned in shot-urls.test.ts). The fixtures work for a joined read (before/after embedded in the
// shot_pairs row) and for a second read of `shots`, so the implementer may choose either query shape.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { myPairs, pairFor, pairSource, shotDetail } = await import('@/domains/shots')

const P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
const P2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'
const SHOT_C = '33333333-3333-4333-8333-333333333333'
const shotRow = (id: string, createdAt: string, takenAt: string | null = null) => ({ id, owner_id: USER_ID, created_at: createdAt, taken_at: takenAt })
const A = shotRow(SHOT_A, '2026-01-10T00:00:00Z', '2026-01-05T00:00:00Z')
const B = shotRow(SHOT_B, '2026-03-10T00:00:00Z')
const C = shotRow(SHOT_C, '2026-05-10T00:00:00Z')
const strip = ({ id, created_at, taken_at }: ReturnType<typeof shotRow>) => ({ id, created_at, taken_at })
const pairRow = (id: string, createdAt: string, before: ReturnType<typeof shotRow>, after: ReturnType<typeof shotRow>) => ({
  id, owner_id: USER_ID, created_at: createdAt, before_shot_id: before.id, after_shot_id: after.id, before: strip(before), after: strip(after),
})
const pairReads = () => db.of('shot_pairs', 'select')

beforeEach(() => {
  db.reset()
  resetR2()
})

describe('myPairs', () => {
  const arrange = () => {
    db.results['shot_pairs.select'] = { rows: [pairRow(P2, '2026-08-01T00:00:00Z', A, C), pairRow(P1, '2026-07-01T00:00:00Z', A, B)] }
    db.results['shots.select'] = { rows: [A, B, C] }
  }

  it("maps the caller's pairs to before/after sides with shot dates and signed thumbnails", async () => {
    arrange()
    const pairs = await myPairs()
    expect(pairs.map((p) => p.id)).toEqual([P2, P1])
    expect(pairs[0]).toMatchObject({
      id: P2,
      createdAt: '2026-08-01T00:00:00Z',
      before: { id: SHOT_A, takenAt: '2026-01-05T00:00:00Z', createdAt: '2026-01-10T00:00:00Z' },
      after: { id: SHOT_C, takenAt: null, createdAt: '2026-05-10T00:00:00Z' },
    })
    expect(pairs[0]!.before.thumbUrl).toContain(shotKeys(USER_ID, SHOT_A).thumb)
    expect(pairs[0]!.after.thumbUrl).toContain(shotKeys(USER_ID, SHOT_C).thumb)
  })

  it('filters shot_pairs by owner_id = the session user and orders newest pair first', async () => {
    arrange()
    await myPairs()
    expect(pairReads()).toHaveLength(1)
    expect(pairReads()[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(pairReads()[0]!.chain).toContainEqual(['order', 'created_at', { ascending: false }])
  })

  it('signs thumbnails only through shotImageUrls: only keys of the caller, only for the shots in the pairs', async () => {
    arrange()
    await myPairs()
    const signed = r2.signGet.mock.calls.map((c) => c[0] as string)
    expect(signed.length).toBeGreaterThan(0)
    const allowed = new Set([SHOT_A, SHOT_B, SHOT_C].flatMap((id) => [shotKeys(USER_ID, id).full, shotKeys(USER_ID, id).thumb]))
    for (const key of signed) expect(allowed).toContain(key)
    expect(signed).toContain(shotKeys(USER_ID, SHOT_A).thumb)
  })

  it('returns [] for a learner with no pairs without signing anything', async () => {
    db.results['shot_pairs.select'] = { rows: [] }
    expect(await myPairs()).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })

  it('returns [] for a signed-out caller with no database call', async () => {
    db.user = null
    expect(await myPairs()).toEqual([])
    expect(db.calls).toHaveLength(0)
  })

  it('throws a generic error (no database text) when the read fails, so the page can show the failed line', async () => {
    db.results['shot_pairs.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    // Same convention as the wall reads (failed('myShots', error)): the message names the read, never the database text.
    await expect(myPairs()).rejects.toThrow('myPairs failed')
  })
})

describe('pairFor', () => {
  const arrange = () => {
    db.results['shot_pairs.select'] = { rows: [pairRow(P1, '2026-07-01T00:00:00Z', A, B)] }
    db.results['shots.select'] = { rows: [A, B] }
  }

  it('returns the pairs the shot is in, each once, filtered by owner_id and the shot id', async () => {
    arrange()
    const pairs = await pairFor(SHOT_B)
    expect(pairs.map((p) => p.id)).toEqual([P1])
    expect(pairs[0]).toMatchObject({ before: { id: SHOT_A }, after: { id: SHOT_B } })
    expect(pairReads().length).toBeGreaterThan(0)
    for (const q of pairReads()) {
      expect(q.chain).toContainEqual(['eq', 'owner_id', USER_ID])
      expect(JSON.stringify(q.chain)).toContain(SHOT_B)
    }
  })

  it('signs thumbnails through shotImageUrls', async () => {
    arrange()
    const [p] = await pairFor(SHOT_B)
    expect(p!.before.thumbUrl).toContain(shotKeys(USER_ID, SHOT_A).thumb)
  })

  it.each([['nope'], [''], [undefined], [null], [`../${SHOT_A}`], [{ id: SHOT_A }]])('returns [] for the id %j with no database call', async (id) => {
    expect(await pairFor(id)).toEqual([])
    expect(db.calls).toHaveLength(0)
  })

  it('returns [] for a signed-out caller with no database call', async () => {
    db.user = null
    expect(await pairFor(SHOT_A)).toEqual([])
    expect(db.calls).toHaveLength(0)
  })

  it('returns [] and signs nothing for a shot in no pair', async () => {
    db.results['shot_pairs.select'] = { rows: [] }
    expect(await pairFor(SHOT_A)).toEqual([])
    expect(r2.signGet).not.toHaveBeenCalled()
  })
})

describe('shotDetail stays pair-free (guard: passes before and after P3)', () => {
  it('never queries shot_pairs, for the owner or anyone else', async () => {
    for (const owner of [USER_ID, OTHER_ID]) {
      db.calls = []
      db.results['shots.select'] = { rows: [{ ...A, owner_id: owner, device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, shot_links: [] }] }
      await shotDetail(SHOT_A)
      expect(db.calls.filter((c) => c.table === 'shot_pairs')).toHaveLength(0)
    }
  })
})

describe('pairSource (pick mode: crafted pairWith)', () => {
  it("returns the caller's own shot, read by id AND owner_id", async () => {
    db.results['shots.select'] = { rows: [A] }
    expect(await pairSource(SHOT_A)).toMatchObject({ id: SHOT_A, takenAt: '2026-01-05T00:00:00Z', createdAt: '2026-01-10T00:00:00Z' })
    const chain = db.of('shots', 'select')[0]!.chain
    expect(chain).toContainEqual(['eq', 'id', SHOT_A])
    expect(chain).toContainEqual(['eq', 'owner_id', USER_ID])
  })

  it('returns null when no row comes back (a foreign shot, or deleted) and exposes nothing about it', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await pairSource(SHOT_A)).toBeNull()
  })

  it.each([['nope'], [''], [undefined], [null], [`../${SHOT_A}`]])('returns null for %j with no database call', async (id) => {
    expect(await pairSource(id)).toBeNull()
    expect(db.calls).toHaveLength(0)
  })

  it('returns null for a signed-out caller with no database call', async () => {
    db.user = null
    expect(await pairSource(SHOT_A)).toBeNull()
    expect(db.calls).toHaveLength(0)
  })
})
