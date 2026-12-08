import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, r2, resetR2, SHOT_A, USER_ID } from './support'

// Result codes: see the header of request-uploads.test.ts. Success is { ok: true, shotId }.
// create_shot params (supabase/migrations/20261016054504_shots.sql): p_id, p_device_type, p_taken_at, p_aperture,
// p_shutter, p_iso, p_focal_mm, p_lens, p_links [{ assignment_slug, techniques }]. Absent EXIF fields are sent as null.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { confirmUpload } = await import('@/domains/shots')

const keys = shotKeys(USER_ID, SHOT_A)
const exif = { deviceType: 'camera', takenAt: '2026-10-01T08:30:00Z', aperture: 1.8, shutter: '1/250', iso: 200, focalMm: 35, lens: 'Nikkor Z DX 16-50' }
const links = [{ assignmentSlug: 'c/light-and-shadow', techniques: ['c/side-light'] }, { assignmentSlug: 'c/framing', techniques: [] }]
// Mirrors the shot_links CHECKs (tests/db/shot-links-rls.test.ts): `course/stem`, at most 100 chars.
const MALFORMED = [
  'leading-lines', '/leading-lines', 'composition/', 'composition//leading-lines', 'a/b/c', 'Composition/leading-lines',
  'composition/leading_lines', 'composition/-a', 'a--b/c', 'composition/a--b', 'a-/b', 'composition/a-', 'composition/leading lines', '../x', '', `a/${'b'.repeat(98)}x`,
]
const valid = (over: Record<string, unknown> = {}) => ({ shotId: SHOT_A, exif, links, ...over })
const createShotRpcs = () => db.rpcs.filter((r) => r.fn === 'create_shot')

/** Caller owns the grant, no shot yet: the normal first confirm. */
const granted = () => {
  db.results['upload_grants.select'] = { rows: [{ shot_id: SHOT_A }] }
  db.results['shots.select'] = { rows: [] }
}
const touchedNothing = () => {
  expect(r2.head).not.toHaveBeenCalled()
  expect(r2.remove).not.toHaveBeenCalled()
  expect(createShotRpcs()).toHaveLength(0)
}

beforeEach(() => {
  db.reset()
  resetR2()
  granted()
})

describe('confirmUpload: authentication and input', () => {
  it('refuses without a verified user (getUser) and touches nothing', async () => {
    db.user = null
    expect(await confirmUpload(valid())).toEqual({ ok: false, error: 'unauthenticated' })
    touchedNothing()
  })

  it.each([
    ['shotId not a uuid', valid({ shotId: 'nope' })],
    ['shotId missing', { exif, links }],
    ['null body', null],
    ['exif missing', { shotId: SHOT_A, links }],
    ['exif with a GPS key', valid({ exif: { ...exif, GPSLatitude: 51.5 } })],
    ['exif with a lowercase gps key', valid({ exif: { ...exif, gps: { lat: 1 } } })],
    ['exif with a location key', valid({ exif: { ...exif, location: 'home' } })],
    ['aperture 0.001 (below numeric(5,2) precision)', valid({ exif: { ...exif, aperture: 0.001 } })],
    ['focalMm 0.001', valid({ exif: { ...exif, focalMm: 0.001 } })],
    ['unknown deviceType', valid({ exif: { ...exif, deviceType: 'hacker' } })],
    ['11 links', valid({ links: Array.from({ length: 11 }, (_, i) => ({ assignmentSlug: `c/a-${i}`, techniques: [] })) })],
    ['6 techniques on a link', valid({ links: [{ assignmentSlug: 'c/framing', techniques: ['c/a', 'c/b', 'c/c', 'c/d', 'c/e', 'c/f'] }] })],
    ...MALFORMED.map((slug): [string, unknown] => [`assignmentSlug ${JSON.stringify(slug)}`, valid({ links: [{ assignmentSlug: slug, techniques: [] }] })]),
    ...MALFORMED.map((slug): [string, unknown] => [`technique ${JSON.stringify(slug)}`, valid({ links: [{ assignmentSlug: 'c/framing', techniques: [slug] }] })]),
    ['links not an array', valid({ links: 'x' })],
  ])('rejects %s with invalid and touches neither the database nor R2', async (_name, input) => {
    expect(await confirmUpload(input)).toEqual({ ok: false, error: 'invalid' })
    touchedNothing()
    expect(db.calls).toHaveLength(0)
  })

  it.each(['composition/leading-lines', 'a/b', `a/${'b'.repeat(98)}`])('accepts the slug %j as an assignment and a technique', async (slug) => {
    expect(await confirmUpload(valid({ links: [{ assignmentSlug: slug, techniques: [slug] }] }))).toEqual({ ok: true, shotId: SHOT_A })
  })

  it('accepts 10 links and 5 techniques per link', async () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({ assignmentSlug: `c/a-${i}`, techniques: ['c/a', 'c/b', 'c/c', 'c/d', 'c/e'] }))
    expect(await confirmUpload(valid({ links: ten }))).toEqual({ ok: true, shotId: SHOT_A })
  })
})

describe('confirmUpload: grant gate and idempotency', () => {
  it('answers not_found for a shotId with no grant of the caller (foreign or unknown) and does no HEAD, delete or rpc', async () => {
    db.results['upload_grants.select'] = { rows: [] }
    expect(await confirmUpload(valid())).toEqual({ ok: false, error: 'not_found' })
    touchedNothing()
  })

  it('returns ok for a shot that already exists without HEAD, delete or rpc (retry is idempotent)', async () => {
    db.results['shots.select'] = { rows: [{ id: SHOT_A }] }
    expect(await confirmUpload(valid())).toEqual({ ok: true, shotId: SHOT_A })
    touchedNothing()
  })
})

describe('confirmUpload: database failures', () => {
  it.each([
    ['upload_grants.select', 'upload_grants.select'],
    ['shots.select', 'shots.select'],
  ])('answers server_error when %s errors, with no HEAD, delete or rpc and no database text', async (_name, key) => {
    db.results[key] = { error: { code: 'XX000', message: 'secret-db-text' } }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await confirmUpload(valid())
    expect(r).toEqual({ ok: false, error: 'server_error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
    touchedNothing()
  })
})

describe('confirmUpload: object verification', () => {
  const expectCleanedUp = async () => {
    expect(await confirmUpload(valid())).toEqual({ ok: false, error: 'invalid_object' })
    expect(r2.remove).toHaveBeenCalledTimes(2)
    expect(r2.remove).toHaveBeenCalledWith(keys.full)
    expect(r2.remove).toHaveBeenCalledWith(keys.thumb)
    expect(createShotRpcs()).toHaveLength(0)
  }
  const headBy = (full: unknown, thumb: unknown) =>
    r2.head.mockImplementation(async (k: string) => (k === keys.full ? full : thumb))
  const ok = { contentType: 'image/jpeg', bytes: 1000 }

  it('HEADs both keys derived from shotKeys(user.id, shotId)', async () => {
    await confirmUpload(valid())
    expect(r2.head).toHaveBeenCalledWith(keys.full)
    expect(r2.head).toHaveBeenCalledWith(keys.thumb)
  })

  it('a missing full object (HEAD null) removes both objects, answers invalid_object and creates no shot', async () => {
    headBy(null, ok)
    await expectCleanedUp()
  })

  it('a missing thumb object removes both objects', async () => {
    headBy(ok, null)
    await expectCleanedUp()
  })

  it('a wrong content type removes both objects', async () => {
    headBy({ contentType: 'image/png', bytes: 1000 }, ok)
    await expectCleanedUp()
  })

  it('an image/webp object (ADR 0021: JPEG only) removes both objects', async () => {
    headBy({ contentType: 'image/webp', bytes: 1000 }, ok)
    await expectCleanedUp()
  })

  it('a text/html object (a script uploaded as the thumb) removes both objects', async () => {
    headBy(ok, { contentType: 'text/html', bytes: 100 })
    await expectCleanedUp()
  })

  it('an oversize full (> 2 MB) removes both objects', async () => {
    headBy({ contentType: 'image/jpeg', bytes: 2 * 1024 * 1024 + 1 }, ok)
    await expectCleanedUp()
  })

  it('an oversize thumb (> 200 KB) removes both objects', async () => {
    headBy(ok, { contentType: 'image/jpeg', bytes: 200 * 1024 + 1 })
    await expectCleanedUp()
  })

  it('accepts objects exactly at the caps', async () => {
    headBy({ contentType: 'image/jpeg', bytes: 2 * 1024 * 1024 }, { contentType: 'image/jpeg', bytes: 200 * 1024 })
    expect(await confirmUpload(valid())).toEqual({ ok: true, shotId: SHOT_A })
  })

  it('an empty object (0 bytes) removes both objects', async () => {
    headBy({ contentType: 'image/jpeg', bytes: 0 }, ok)
    await expectCleanedUp()
  })

  it('when removing the invalid objects itself fails, answers r2_error (the client retries) and creates no shot', async () => {
    headBy(null, ok)
    r2.remove.mockRejectedValue(new Error('R2 DELETE failed: 500'))
    expect(await confirmUpload(valid())).toEqual({ ok: false, error: 'r2_error' })
    expect(createShotRpcs()).toHaveLength(0)
  })

  it('a transient HEAD failure answers r2_error, deletes nothing and creates no shot (the client may retry)', async () => {
    r2.head.mockRejectedValue(new Error('R2 HEAD failed: 500'))
    expect(await confirmUpload(valid())).toEqual({ ok: false, error: 'r2_error' })
    expect(r2.remove).not.toHaveBeenCalled()
    expect(createShotRpcs()).toHaveLength(0)
  })

  it('R2 not configured answers r2_unavailable and deletes nothing', async () => {
    r2.head.mockRejectedValue(new Error('R2 not configured: R2_BUCKET'))
    expect(await confirmUpload(valid())).toEqual({ ok: false, error: 'r2_unavailable' })
    expect(r2.remove).not.toHaveBeenCalled()
  })
})

describe('confirmUpload: create_shot', () => {
  it('calls create_shot through the user’s client with the mapped arguments and returns the shotId', async () => {
    expect(await confirmUpload(valid())).toEqual({ ok: true, shotId: SHOT_A })
    expect(createShotRpcs()).toEqual([
      {
        fn: 'create_shot',
        args: {
          p_id: SHOT_A,
          p_device_type: 'camera',
          p_taken_at: '2026-10-01T08:30:00Z',
          p_aperture: 1.8,
          p_shutter: '1/250',
          p_iso: 200,
          p_focal_mm: 35,
          p_lens: 'Nikkor Z DX 16-50',
          p_is_shared: false,
          p_links: [
            { assignment_slug: 'c/light-and-shadow', techniques: ['c/side-light'] },
            { assignment_slug: 'c/framing', techniques: [] },
          ],
        },
      },
    ])
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('sends null for absent EXIF fields and an empty p_links for no links', async () => {
    expect(await confirmUpload({ shotId: SHOT_A, exif: { deviceType: 'phone' }, links: [] })).toEqual({ ok: true, shotId: SHOT_A })
    expect(createShotRpcs()[0]?.args).toEqual({
      p_id: SHOT_A,
      p_device_type: 'phone',
      p_taken_at: null,
      p_aperture: null,
      p_shutter: null,
      p_iso: null,
      p_focal_mm: null,
      p_lens: null,
      p_is_shared: false,
      p_links: [],
    })
  })

  it('strips unknown EXIF keys before the rpc (only the whitelist reaches the database)', async () => {
    await confirmUpload(valid({ exif: { ...exif, Make: 'Nikon', Software: 'x' } }))
    expect(JSON.stringify(createShotRpcs()[0]?.args)).not.toMatch(/Nikon|Software/)
  })

  it('maps 42501 (grant gate) to not_found', async () => {
    db.results['rpc.create_shot'] = { error: { code: '42501', message: 'shot is not owned by the caller' } }
    expect(await confirmUpload(valid())).toEqual({ ok: false, error: 'not_found' })
  })

  it('maps 53400 (shot quota) to quota_exceeded', async () => {
    db.results['rpc.create_shot'] = { error: { code: '53400', message: 'shot quota exceeded' } }
    expect(await confirmUpload(valid())).toEqual({ ok: false, error: 'quota_exceeded' })
  })

  it('maps any other database error to a failure that carries no database message', async () => {
    db.results['rpc.create_shot'] = { error: { code: 'XX000', message: 'secret-internal-detail' } }
    const r = await confirmUpload(valid())
    expect(r).toMatchObject({ ok: false })
    expect(JSON.stringify(r)).not.toContain('secret-internal-detail')
    expect(r).not.toMatchObject({ error: expect.stringMatching(/^(not_found|quota_exceeded|invalid_object|unauthenticated)$/) })
  })
})
