import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, SHOT_A, SHOT_B, USER_ID } from './support'

// P4: reshootSource is a public server action (the upload sheet's one read of a reshoot's old shot). Written after the code.
// Owner-only by `.eq('owner_id', user.id)` on top of RLS; identity from getUser; every failure is a status, never a throw.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))

const { reshootSource } = await import('@/domains/shots/server/reshoot-source')

const row = (over: Record<string, unknown> = {}) => ({ created_at: '2026-10-01T00:00:00Z', taken_at: null, shot_links: [], ...over })

beforeEach(() => {
  db.reset()
  vi.restoreAllMocks()
})

describe('reshootSource: refuses before any read', () => {
  it('signed out: unavailable and no database read', async () => {
    db.reset(null)
    db.results['shots.select'] = { rows: [row()] }
    expect(await reshootSource(SHOT_A)).toEqual({ status: 'unavailable' })
    expect(db.calls).toHaveLength(0)
  })

  it.each([
    ['not a uuid', 'nope'],
    ['a path-like string', `../${SHOT_A}`],
    ['a uuid with trailing text', `${SHOT_A} `],
    ['an empty string', ''],
    ['a number', 42],
    ['null', null],
    ['undefined', undefined],
    ['an object', { id: SHOT_A }],
    ['an array holding a uuid', [SHOT_A]],
  ])('%s: unavailable and no database read', async (_name, input) => {
    db.results['shots.select'] = { rows: [row()] }
    expect(await reshootSource(input)).toEqual({ status: 'unavailable' })
    expect(db.calls).toHaveLength(0)
  })
})

describe('reshootSource: owner-only', () => {
  it('filters by id and by owner_id = the session user', async () => {
    db.results['shots.select'] = { rows: [row()] }
    await reshootSource(SHOT_A)
    const reads = db.of('shots', 'select')
    expect(reads).toHaveLength(1)
    expect(reads[0]!.chain).toContainEqual(['eq', 'id', SHOT_A])
    expect(reads[0]!.chain).toContainEqual(['eq', 'owner_id', USER_ID])
  })

  it('the owner filter follows the session, never the argument: another session user gets their own id', async () => {
    db.reset({ id: OTHER_ID })
    db.results['shots.select'] = { rows: [] }
    await reshootSource(SHOT_A)
    const chain = db.of('shots', 'select')[0]!.chain
    expect(chain).toContainEqual(['eq', 'owner_id', OTHER_ID])
    expect(chain).not.toContainEqual(['eq', 'owner_id', USER_ID])
  })

  it('a foreign shot (no row for this owner) is gone, not ready', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await reshootSource(SHOT_B)).toEqual({ status: 'gone' })
  })

  it('a deleted or unknown shot is gone', async () => {
    db.results['shots.select'] = {}
    expect(await reshootSource(SHOT_A)).toEqual({ status: 'gone' })
  })
})

describe('reshootSource: a failed read', () => {
  it('is unavailable, logs only the error code, and echoes no id or message', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    db.results['shots.select'] = { error: { code: '57014', message: `secret row data ${SHOT_A} ${USER_ID}` } }
    expect(await reshootSource(SHOT_A)).toEqual({ status: 'unavailable' })
    const logged = JSON.stringify(log.mock.calls)
    expect(log).toHaveBeenCalledTimes(1)
    expect(logged).toContain('57014')
    expect(logged).not.toContain('secret row data')
    expect(logged).not.toContain(SHOT_A)
    expect(logged).not.toContain(USER_ID)
  })
})

describe('reshootSource: ready', () => {
  it('date is taken_at when present, as the spec label', async () => {
    db.results['shots.select'] = { rows: [row({ taken_at: '2025-10-17T12:00:00Z' })] }
    expect(await reshootSource(SHOT_A)).toEqual({ status: 'ready', date: '17 October 2025', slug: null })
  })

  it('date falls back to created_at when taken_at is null', async () => {
    db.results['shots.select'] = { rows: [row({ created_at: '2026-03-05T12:00:00Z' })] }
    expect(await reshootSource(SHOT_A)).toMatchObject({ status: 'ready', date: '5 March 2026' })
  })

  it('slug is the first assignment link; null when the shot has none', async () => {
    db.results['shots.select'] = { rows: [row({ shot_links: [{ assignment_slug: 'c/framing' }, { assignment_slug: 'c/light' }] })] }
    expect(await reshootSource(SHOT_A)).toMatchObject({ status: 'ready', slug: 'c/framing' })
    db.results['shots.select'] = { rows: [row({ shot_links: [] })] }
    expect(await reshootSource(SHOT_A)).toMatchObject({ status: 'ready', slug: null })
  })

  it('asks the database for a stable link order, so "first" is deterministic', async () => {
    db.results['shots.select'] = { rows: [row()] }
    await reshootSource(SHOT_A)
    expect(db.of('shots', 'select')[0]!.chain).toContainEqual(['order', 'assignment_slug', { referencedTable: 'shot_links' }])
  })

  it('returns only status, date and slug: no owner id, key or raw timestamps', async () => {
    db.results['shots.select'] = { rows: [row({ owner_id: USER_ID, id: SHOT_A })] }
    const out = await reshootSource(SHOT_A)
    expect(Object.keys(out).sort()).toEqual(['date', 'slug', 'status'])
  })
})
