import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, r2, resetR2, SHOT_A, USER_ID } from './support'

// Red first (N2): confirmUpload does not call after() yet.
//
// PINNED CONTRACT (Blueprint 261019b §4.3, ADR 0041, DL-0059). After create_shot succeeds for a Shot linked to a Board,
// confirmUpload schedules
//   after(() => dispatchNotifications(user.id))
// imported from the identity context's public API ('@/domains/identity', ADR 0014), user.id from getUser(), scheduled and not
// awaited. Nothing is scheduled for an unauthenticated caller, invalid input, a missing grant, bad objects, R2 trouble or any
// create_shot error. Not asserted either way: a Shot with only Spin or assignment links, and the idempotent retry of a Shot
// that already exists. Round 1 (CR-M1, CR-M2) pins both: only a Board link raises a row, a retry raises none, and a failing
// after() never changes the saved result.
const BOARD = '33333333-3333-4333-8333-333333333333'
const h = vi.hoisted(() => ({ dispatchNotifications: vi.fn(), scheduled: [] as (() => unknown)[], afterThrows: false }))

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)
vi.mock('@/domains/identity', () => ({ dispatchNotifications: h.dispatchNotifications }))
vi.mock('next/server', async (orig) => ({ ...(await orig<object>()), after: (cb: () => unknown) => {
    if (h.afterThrows) throw new Error('after was called outside a request scope')
    h.scheduled.push(cb)
  },
}))

const { confirmUpload } = await import('@/domains/shots')

const exif = { deviceType: 'camera', takenAt: '2026-10-01T08:30:00Z', aperture: 1.8, shutter: '1/250', iso: 200, focalMm: 35, lens: 'Nikkor Z DX 16-50' }
const boardLinks = [{ boardId: BOARD }]
const body = (over: Record<string, unknown> = {}) => ({ shotId: SHOT_A, exif, links: boardLinks, ...over })
const runScheduled = async () => {
  for (const cb of h.scheduled.splice(0)) await cb()
}

beforeEach(() => {
  db.reset()
  resetR2()
  db.results['upload_grants.select'] = { rows: [{ shot_id: SHOT_A }] }
  db.results['shots.select'] = { rows: [] }
  h.scheduled = []
  h.afterThrows = false
  h.dispatchNotifications.mockReset().mockResolvedValue(undefined)
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('confirmUpload dispatch', () => {
  it('schedules one dispatch for the caller after create_shot succeeds with a Board link, and does not run it inline', async () => {
    expect(await confirmUpload(body())).toEqual({ ok: true, shotId: SHOT_A })
    expect(db.rpcs.filter((r) => r.fn === 'create_shot')).toHaveLength(1)
    expect(h.scheduled).toHaveLength(1)
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
    await runScheduled()
    expect(h.dispatchNotifications).toHaveBeenCalledTimes(1)
    expect(h.dispatchNotifications).toHaveBeenCalledWith(USER_ID)
  })

  it('takes the actor id from getUser, not from the body', async () => {
    await confirmUpload({ ...body(), userId: 'forged', ownerId: 'forged' })
    await runScheduled()
    expect(h.dispatchNotifications).toHaveBeenCalledWith(USER_ID)
    expect(h.dispatchNotifications).not.toHaveBeenCalledWith('forged')
  })

  it('schedules nothing without a verified user', async () => {
    db.user = null
    expect(await confirmUpload(body())).toEqual({ ok: false, error: 'unauthenticated' })
    expect(h.scheduled).toHaveLength(0)
  })

  it.each([
    ['shotId not a uuid', body({ shotId: 'nope' })],
    ['null body', null],
    ['exif with a GPS key', body({ exif: { ...exif, GPSLatitude: 51.5 } })],
    ['a boardId that is not a uuid', body({ links: [{ boardId: 'nope' }] })],
  ])('schedules nothing for invalid input: %s', async (_n, input) => {
    expect(await confirmUpload(input)).toEqual({ ok: false, error: 'invalid' })
    expect(h.scheduled).toHaveLength(0)
  })

  it('schedules nothing when the caller has no grant for the shotId', async () => {
    db.results['upload_grants.select'] = { rows: [] }
    expect(await confirmUpload(body())).toEqual({ ok: false, error: 'not_found' })
    expect(h.scheduled).toHaveLength(0)
  })

  it('schedules nothing when an uploaded object is missing', async () => {
    r2.head.mockResolvedValue(null)
    expect(await confirmUpload(body())).toEqual({ ok: false, error: 'invalid_object' })
    expect(h.scheduled).toHaveLength(0)
  })

  it.each([
    ['42501', 'not_found'],
    ['53400', 'quota_exceeded'],
    ['SP001', 'spin_pending'],
    ['PB001', 'board_closed'],
    ['XX000', 'server_error'],
  ])('schedules nothing when create_shot fails with %s', async (code, error) => {
    db.results['rpc.create_shot'] = { error: { code, message: 'db detail' } }
    expect(await confirmUpload(body())).toEqual({ ok: false, error })
    expect(h.scheduled).toHaveLength(0)
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
  })
})

describe('only a new Board Shot schedules (CR-M1)', () => {
  const SPIN = '55555555-5555-4555-8555-555555555555'
  it.each([
    ['a Spin link', [{ spinId: SPIN }]],
    ['an assignment link', [{ assignmentSlug: 'c/framing', techniques: [] }]],
    ['a Spin and an assignment link', [{ spinId: SPIN }, { assignmentSlug: 'c/framing', techniques: ['c/a'] }]],
    ['no links', []],
  ])('a Shot with only %s raises no row, so it schedules nothing', async (_n, links) => {
    expect(await confirmUpload(body({ links }))).toEqual({ ok: true, shotId: SHOT_A })
    expect(db.rpcs.filter((r) => r.fn === 'create_shot')).toHaveLength(1)
    expect(h.scheduled).toHaveLength(0)
  })

  it('a Shot with a Board link among other links schedules exactly one dispatch', async () => {
    await confirmUpload(body({ links: [{ spinId: SPIN }, { boardId: BOARD }, { assignmentSlug: 'c/framing', techniques: [] }] }))
    expect(h.scheduled).toHaveLength(1)
  })

  it('the idempotent retry of a Shot that already exists, even with a Board link, schedules nothing and calls no create_shot', async () => {
    db.results['shots.select'] = { rows: [{ id: SHOT_A }] }
    expect(await confirmUpload(body())).toEqual({ ok: true, shotId: SHOT_A })
    expect(db.rpcs.filter((r) => r.fn === 'create_shot')).toHaveLength(0)
    expect(h.scheduled).toHaveLength(0)
  })
})

describe('a failed scheduling never changes the confirm result (CR-M2)', () => {
  it('returns ok when after throws, and the Shot was still created', async () => {
    h.afterThrows = true
    expect(await confirmUpload(body())).toEqual({ ok: true, shotId: SHOT_A })
    expect(db.rpcs.filter((r) => r.fn === 'create_shot')).toHaveLength(1)
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
  })

  it('still pairs a reshoot when after throws', async () => {
    h.afterThrows = true
    const PAIR = '66666666-6666-4666-8666-666666666666'
    expect(await confirmUpload(body({ pairWith: PAIR }))).toEqual({ ok: true, shotId: SHOT_A })
  })
})
