import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// P4 seam 2: confirmUpload -> database. `pairWith` (the older shot of a reshoot) is untrusted client input: Zod uuid. The pair is written AFTER
// create_shot succeeds, under the user's client; a pair problem never fails the upload (Blueprint P4: "never fails the upload").
//
// Assumptions for the implementer (see the report):
// - The pair write is `.from('shot_pairs').insert(...)` or `.upsert(..., { onConflict: 'after_shot_id', ignoreDuplicates: true })`; both are accepted here.
// - The pair-time read of `shots` is ONE query that returns the old shot and the new shot (e.g. `.in('id', [old, new])`) with `.eq('owner_id', user.id)`.
//   The fake serves it as the 2nd `shots.select` call (db.sequences); the 1st is the existing "does the shot exist yet" check.
// - The older shot by shotDate (taken_at ?? created_at, via P3's orderPair) is the Before.
// - Result stays { ok: true, shotId } (a `paired` flag may be added; these tests do not pin it).
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)
// pairs.ts (P3) calls revalidatePath; harmless here, but keep Next's cache out of node.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { confirmUpload } = await import('@/domains/shots')

const OLD = SHOT_B
const exif = { deviceType: 'camera', takenAt: '2026-10-01T08:30:00Z', aperture: 1.8, shutter: '1/250', iso: 200, focalMm: 35, lens: 'Nikkor Z DX 16-50' }
const links = [{ assignmentSlug: 'c/light-and-shadow', techniques: [] }]
const valid = (over: Record<string, unknown> = {}) => ({ shotId: SHOT_A, exif, links, ...over })
const row = (id: string, createdAt: string, takenAt: string | null) => ({ id, owner_id: USER_ID, created_at: createdAt, taken_at: takenAt })
const NEW_ROW = row(SHOT_A, '2026-10-17T10:00:00Z', exif.takenAt)
const OLD_ROW = row(OLD, '2025-10-17T10:00:00Z', '2025-10-17T08:00:00Z')

const pairWrites = () => [...db.of('shot_pairs', 'insert'), ...db.of('shot_pairs', 'upsert')]
const pairPayload = () => pairWrites()[0]?.payload as { owner_id?: string; before_shot_id?: string; after_shot_id?: string }
const failPairWrite = (code: string, message = 'boom') => {
  db.results['shot_pairs.insert'] = { error: { code, message } }
  db.results['shot_pairs.upsert'] = { error: { code, message } }
}
/** The normal first confirm: grant, no shot yet; then the pair-time read finds these rows. */
const arrange = (pairRead: unknown[] = [OLD_ROW, NEW_ROW]) => {
  db.results['upload_grants.select'] = { rows: [{ shot_id: SHOT_A }] }
  db.sequences['shots.select'] = [{ rows: [] }, { rows: pairRead }]
}

beforeEach(() => {
  db.reset()
  resetR2()
  vi.restoreAllMocks()
  arrange()
})

describe('confirmSchema: pairWith', () => {
  it('accepts a body without pairWith and one with a uuid pairWith', async () => {
    expect(await confirmUpload(valid())).toMatchObject({ ok: true, shotId: SHOT_A })
    db.reset()
    arrange()
    expect(await confirmUpload(valid({ pairWith: OLD }))).toMatchObject({ ok: true, shotId: SHOT_A })
  })

  it.each([
    ['a word', 'nope'],
    ['an empty string', ''],
    ['a uuid with a trailing space', `${OLD} `],
    ['a uuid with a path appended', `${OLD}/../x`],
    ['a PostgREST filter fragment', `${OLD},owner_id.neq.${USER_ID}`],
    ['a number', 123],
    ['null', null],
    ['true', true],
    ['an array holding a uuid', [OLD]],
    ['an object', { id: OLD }],
    ['a 5000-character string', 'a'.repeat(5000)],
  ])('rejects pairWith as %s with invalid and touches neither the database nor R2', async (_name, pairWith) => {
    expect(await confirmUpload(valid({ pairWith }))).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toHaveLength(0)
    expect(db.rpcs).toHaveLength(0)
    expect(r2.head).not.toHaveBeenCalled()
  })

  it('refuses an unauthenticated caller with pairWith and writes nothing', async () => {
    db.user = null
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.calls).toHaveLength(0)
  })
})

describe('confirmUpload: the pair after create_shot', () => {
  it('writes one pair after create_shot, the older shot (the reshoot source) as Before', async () => {
    expect(await confirmUpload(valid({ pairWith: OLD }))).toMatchObject({ ok: true, shotId: SHOT_A })
    expect(db.rpcs.filter((r) => r.fn === 'create_shot')).toHaveLength(1)
    expect(pairWrites()).toHaveLength(1)
    expect(pairPayload()).toMatchObject({ before_shot_id: OLD, after_shot_id: SHOT_A })
  })

  it('normalises an uppercase pairWith to the canonical lowercase uuid', async () => {
    await confirmUpload(valid({ pairWith: OLD.toUpperCase() }))
    expect(pairPayload()).toMatchObject({ before_shot_id: OLD })
  })

  it('never takes the owner from the client: owner_id, if sent in the row, is the session user', async () => {
    await confirmUpload(valid({ pairWith: OLD, ownerId: OTHER_ID, owner_id: OTHER_ID }))
    expect(pairWrites()).toHaveLength(1)
    expect(pairPayload().owner_id ?? USER_ID).toBe(USER_ID)
  })

  it('orders by shotDate (G8): when the old shot is dated AFTER the new one, the new shot is the Before', async () => {
    arrange([row(OLD, '2026-10-02T00:00:00Z', '2026-12-01T00:00:00Z'), NEW_ROW])
    expect(await confirmUpload(valid({ pairWith: OLD }))).toMatchObject({ ok: true })
    expect(pairPayload()).toMatchObject({ before_shot_id: SHOT_A, after_shot_id: OLD })
  })

  it('orders by taken_at ?? created_at: an old shot with no taken_at is dated by created_at', async () => {
    arrange([row(OLD, '2025-10-17T10:00:00Z', null), NEW_ROW])
    await confirmUpload(valid({ pairWith: OLD }))
    expect(pairPayload()).toMatchObject({ before_shot_id: OLD, after_shot_id: SHOT_A })
  })

  it('reads the shots it orders only for the caller: every shots read after the existence check has .eq(owner_id, session user)', async () => {
    await confirmUpload(valid({ pairWith: OLD }))
    const reads = db.of('shots', 'select').slice(1)
    expect(reads.length).toBeGreaterThan(0)
    for (const r of reads) expect(r.chain).toContainEqual(['eq', 'owner_id', USER_ID])
  })

  it('is idempotent on after_shot_id: an upsert says ignoreDuplicates, and a 23505 from a plain insert is a success', async () => {
    await confirmUpload(valid({ pairWith: OLD }))
    expect(pairWrites()).toHaveLength(1)
    for (const c of db.of('shot_pairs', 'upsert')) {
      const options = c.chain.find(([m]) => m === 'upsert')?.[2]
      expect(options).toMatchObject({ ignoreDuplicates: true })
    }
    db.reset()
    arrange()
    failPairWrite('23505', 'duplicate key value violates unique constraint "shot_pairs_after_shot_id_key"')
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: true, shotId: SHOT_A })
    expect(pairWrites()).toHaveLength(1)
  })

  it('a retried confirm (the shot already exists) succeeds without creating the shot or a second pair', async () => {
    db.sequences = {}
    db.results['shots.select'] = { rows: [{ id: SHOT_A }] }
    failPairWrite('23505') // if a pair write is attempted again, the unique index refuses the duplicate and that is fine
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: true, shotId: SHOT_A })
    expect(db.rpcs.filter((r) => r.fn === 'create_shot')).toHaveLength(0)
    expect(r2.head).not.toHaveBeenCalled()
    expect(pairWrites().length).toBeLessThanOrEqual(1)
  })

  it('DECISION: a retried confirm (the shot exists, no pair yet) still pairs, so a lost confirm response ends up paired', async () => {
    db.sequences['shots.select'] = [{ rows: [{ id: SHOT_A }] }, { rows: [OLD_ROW, NEW_ROW] }]
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: true, shotId: SHOT_A })
    expect(db.rpcs.filter((r) => r.fn === 'create_shot')).toHaveLength(0)
    expect(pairWrites()).toHaveLength(1)
    expect(pairPayload()).toMatchObject({ before_shot_id: OLD, after_shot_id: SHOT_A })
  })
})

describe('confirmUpload: pair writes never run before create_shot succeeds', () => {
  it.each([
    ['quota (53400)', '53400', 'quota_exceeded'],
    ['not the grant owner (42501)', '42501', 'not_found'],
    ['anything else', 'XX000', 'server_error'],
  ])('create_shot failing with %s returns %s and writes no pair and reads no pair data', async (_name, code, error) => {
    db.results['rpc.create_shot'] = { error: { code, message: 'x' } }
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: false, error })
    expect(pairWrites()).toHaveLength(0)
    expect(db.of('shots', 'select')).toHaveLength(1) // only the existence check
  })

  it('an object that fails verification (invalid_object) writes no pair', async () => {
    r2.head.mockResolvedValue({ contentType: 'text/html', bytes: 1000 })
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: false, error: 'invalid_object' })
    expect(db.rpcs).toHaveLength(0)
    expect(pairWrites()).toHaveLength(0)
  })

  it('no pairWith: no pair write and no extra shots read (Shots without a reshoot post as before)', async () => {
    expect(await confirmUpload(valid())).toEqual({ ok: true, shotId: SHOT_A })
    expect(db.calls.filter((c) => c.table === 'shot_pairs')).toHaveLength(0)
    expect(db.of('shots', 'select')).toHaveLength(1)
  })
})

describe('confirmUpload: saved but not paired (the upload never fails)', () => {
  it.each([
    ['42501: RLS refuses a shot the user does not own', '42501'],
    ['23503: the old shot was deleted (foreign key)', '23503'],
    ['23505: the pair already exists', '23505'],
  ])('%s -> success', async (_name, code) => {
    failPairWrite(code, `new row for relation "shot_pairs" violates (${OTHER_ID})`)
    const result = await confirmUpload(valid({ pairWith: OLD }))
    expect(result).toMatchObject({ ok: true, shotId: SHOT_A })
    expect(JSON.stringify(result)).not.toContain(OTHER_ID) // no database text in the result
    expect(pairWrites()).toHaveLength(1) // the write was really attempted, so this is not a vacuous pass
  })

  it.each([
    ['a connection failure', '08006'],
    ['a timeout', '57014'],
    ['an unknown error', 'XX000'],
    ['a check violation', '23514'],
  ])('DECISION (Blueprint "never fails the upload"): %s on the pair write -> still success; only the code is logged', async (_name, code) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    failPairWrite(code, 'secret row data 4f1c')
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: true, shotId: SHOT_A })
    expect(pairWrites()).toHaveLength(1)
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret row data')
  })

  it('an old shot that is missing or not the caller (the owner-filtered read does not return it): success, no pair write', async () => {
    arrange([NEW_ROW])
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: true, shotId: SHOT_A })
    expect(pairWrites()).toHaveLength(0)
  })

  it('a failed pair-time read: success, no pair write, only the code logged', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    db.sequences['shots.select'] = [{ rows: [] }, { error: { code: '57014', message: 'secret row data 9a' } }]
    expect(await confirmUpload(valid({ pairWith: OLD }))).toEqual({ ok: true, shotId: SHOT_A })
    expect(pairWrites()).toHaveLength(0)
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret row data')
  })

  it('pairWith equal to the new shot id: success, no pair write (a shot cannot pair with itself)', async () => {
    expect(await confirmUpload(valid({ pairWith: SHOT_A }))).toEqual({ ok: true, shotId: SHOT_A })
    expect(pairWrites()).toHaveLength(0)
  })
})
