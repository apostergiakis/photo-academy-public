import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, UUID_RE, USER_ID } from './support'

// L4 result contract (the implementer follows these names; routes map them to HTTP in upload-routes.test.ts):
//   every server function returns { ok: true, ...data } | { ok: false, error: <code> }, error is exactly one of
//   unauthenticated (401) · invalid (400) · not_found (404) · quota_exceeded (409) · rate_limited (429)
//   r2_unavailable (503, R2 env missing: the "R2 not configured" error from r2.ts) · r2_error (502, R2 network/5xx)
//   invalid_object (400, confirm only). Results never carry DB messages, SQL, keys or secrets.
//   requestUploads success: { ok: true, uploads: [{ shotId, fullUrl, thumbUrl }], quota: { used, limit: 2000, warn } }

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { requestUploads } = await import('@/domains/shots')

const item = (over: Record<string, unknown> = {}) => ({ contentType: 'image/jpeg', fullBytes: 1_500_000, thumbBytes: 50_000, ...over })
// L5 rework: the sign request names its owner (the verified user id the queue was filled under), see the owner tests.
const req = (items: unknown[]) => ({ owner: USER_ID, items })
const body = (n = 1) => req(Array.from({ length: n }, () => item()))
const grantInserts = () => db.of('upload_grants', 'insert')

beforeEach(() => {
  db.reset()
  resetR2()
  db.results['shots.count'] = { count: 0 }
})

describe('requestUploads: authentication and input', () => {
  it('refuses without a verified user (getUser) even when a cookie session exists, and writes no grant', async () => {
    db.user = null
    expect(await requestUploads(body())).toEqual({ ok: false, error: 'unauthenticated' })
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it.each([
    ['no items', req([])],
    ['11 items', body(11)],
    ['no items key', { owner: USER_ID }],
    ['null body', null],
    ['items not an array', { owner: USER_ID, items: 'x' }],
    ['wrong contentType image/png', req([item({ contentType: 'image/png' })])],
    ['wrong contentType image/webp (ADR 0021: JPEG only)', req([item({ contentType: 'image/webp' })])],
    ['contentType missing', req([{ fullBytes: 1000, thumbBytes: 100 }])],
    ['fullBytes missing', req([{ contentType: 'image/jpeg', thumbBytes: 100 }])],
    ['thumbBytes missing', req([{ contentType: 'image/jpeg', fullBytes: 1000 }])],
    ['fullBytes over 2 MB', req([item({ fullBytes: 2 * 1024 * 1024 + 1 })])],
    ['thumbBytes over 200 KB', req([item({ thumbBytes: 200 * 1024 + 1 })])],
    ['fullBytes 0', req([item({ fullBytes: 0 })])],
    ['thumbBytes negative', req([item({ thumbBytes: -1 })])],
    ['fullBytes not an integer', req([item({ fullBytes: 1000.5 })])],
    ['fullBytes a string', req([item({ fullBytes: '1000' })])],
    ['shotId not a uuid', req([item({ shotId: 'not-a-uuid' })])],
    ['one bad item among good ones', req([item(), item({ contentType: 'text/html' })])],
  ])('rejects %s with invalid and writes no grant', async (_name, input) => {
    expect(await requestUploads(input)).toEqual({ ok: false, error: 'invalid' })
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it('accepts the size caps exactly (2 MB full, 200 KB thumb) and 10 items', async () => {
    const edge = await requestUploads(req([item({ fullBytes: 2 * 1024 * 1024, thumbBytes: 200 * 1024 })]))
    expect(edge).toMatchObject({ ok: true })
    db.reset()
    db.results['shots.count'] = { count: 0 }
    expect(await requestUploads(body(10))).toMatchObject({ ok: true })
  })
})

describe('requestUploads: owner (cross-user flush, secure-coding S2/A1)', () => {
  // The browser queue is tagged with the user id it was filled under. If another user is signed in when it flushes,
  // the server must refuse before it counts, grants or signs anything for the wrong account.
  it('refuses when owner is another user: unauthenticated, no count, no grant, nothing signed', async () => {
    expect(await requestUploads({ owner: OTHER_ID, items: [item()] })).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.of('shots', 'count')).toHaveLength(0)
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it.each([
    ['missing', { items: [item()] }],
    ['not a uuid (a username)', { owner: 'ann', items: [item()] }],
    ['a number', { owner: 1, items: [item()] }],
    ['null', { owner: null, items: [item()] }],
  ])('rejects owner %s as invalid: no grant, nothing signed', async (_name, input) => {
    expect(await requestUploads(input)).toEqual({ ok: false, error: 'invalid' })
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it('accepts the owner in any letter case (compared lowercased) and signs for the verified id', async () => {
    const id = 'abcdef00-0000-4000-8000-00000000000a'
    db.reset({ id })
    db.results['shots.count'] = { count: 0 }
    expect(await requestUploads({ owner: id.toUpperCase(), items: [item()] })).toMatchObject({ ok: true })
    expect((grantInserts()[0]?.payload as { user_id: string }[])[0]?.user_id).toBe(id)
  })

  it('still answers unauthenticated for a signed-out caller whatever owner is sent', async () => {
    db.user = null
    expect(await requestUploads(body())).toEqual({ ok: false, error: 'unauthenticated' })
  })
})

describe('requestUploads: quota', () => {
  it('refuses with quota_exceeded when count + items exceeds 2000, before inserting any grant', async () => {
    db.results['shots.count'] = { count: 1999 }
    expect(await requestUploads(body(2))).toEqual({ ok: false, error: 'quota_exceeded' })
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it('counts only the caller’s own shots', async () => {
    await requestUploads(body())
    const count = db.of('shots', 'count')[0]
    expect(count?.chain).toContainEqual(['eq', 'owner_id', USER_ID])
    expect(count?.chain[0]).toEqual(['select', 'id', { count: 'exact', head: true }])
  })

  it('allows the 2000th shot (1999 + 1) and flags warn', async () => {
    db.results['shots.count'] = { count: 1999 }
    expect(await requestUploads(body(1))).toMatchObject({ ok: true, quota: { limit: 2000, warn: true } })
  })

  it.each([
    [1600, 1, true],
    [1599, 1, true],
    [1598, 1, false],
    [1500, 1, false],
    [0, 1, false],
    [1590, 10, true],
  ])('with %i shots and %i new item(s), warn is %s (used + n >= 1600)', async (count, n, warn) => {
    db.results['shots.count'] = { count }
    const r = await requestUploads(body(n))
    expect(r).toMatchObject({ ok: true, quota: { limit: 2000, warn } })
    expect((r as unknown as { quota: { used: unknown } }).quota.used).toEqual(expect.any(Number))
  })
})

describe('requestUploads: new grants', () => {
  it('inserts all grants in ONE insert for the caller with server-generated lowercase uuids', async () => {
    const r = await requestUploads(body(3))
    expect(grantInserts()).toHaveLength(1)
    const rows = grantInserts()[0]?.payload as { shot_id: string; user_id: string }[]
    expect(rows).toHaveLength(3)
    for (const row of rows) {
      expect(row.user_id).toBe(USER_ID)
      expect(row.shot_id).toMatch(UUID_RE)
    }
    expect(new Set(rows.map((x) => x.shot_id)).size).toBe(3)
    expect((r as unknown as { uploads: { shotId: string }[] }).uploads.map((u) => u.shotId)).toEqual(rows.map((x) => x.shot_id))
  })

  it('ignores a spoofed user_id in the request: grants are always for the verified user', async () => {
    await requestUploads({ ...req([item()]), user_id: OTHER_ID, userId: OTHER_ID })
    const rows = grantInserts()[0]?.payload as { user_id: string }[]
    expect(rows.every((x) => x.user_id === USER_ID)).toBe(true)
  })

  it('rejects a spoofed user_id or userId on an item as invalid: no grant, nothing signed', async () => {
    for (const key of ['user_id', 'userId']) {
      expect(await requestUploads(req([item({ [key]: OTHER_ID })]))).toEqual({ ok: false, error: 'invalid' })
    }
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it('signs full and thumb with keys from shotKeys(user.id, shotId), image/jpeg and the declared byte counts', async () => {
    const r = (await requestUploads(req([item({ fullBytes: 111, thumbBytes: 22 })]))) as unknown as {
      uploads: { shotId: string; fullUrl: string; thumbUrl: string }[]
    }
    const [u] = r.uploads
    const keys = shotKeys(USER_ID, u!.shotId)
    expect(r2.signPut).toHaveBeenCalledWith(keys.full, 'image/jpeg', 111)
    expect(r2.signPut).toHaveBeenCalledWith(keys.thumb, 'image/jpeg', 22)
    expect(u!.fullUrl).toContain(keys.full)
    expect(u!.thumbUrl).toContain(keys.thumb)
    expect(r2.signPut).toHaveBeenCalledTimes(2)
  })

  it('maps the grant-limit trigger (53400) to rate_limited and returns no URLs', async () => {
    db.results['upload_grants.insert'] = { error: { code: '53400', message: 'upload url limit exceeded' } }
    expect(await requestUploads(body(2))).toEqual({ ok: false, error: 'rate_limited' })
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it('maps R2 not configured to r2_unavailable, with no message in the result', async () => {
    r2.signPut.mockRejectedValue(new Error('R2 not configured: R2_BUCKET'))
    expect(await requestUploads(body())).toEqual({ ok: false, error: 'r2_unavailable' })
  })
})

describe('requestUploads: no re-sign (every item gets a fresh id and a new grant)', () => {
  // Strict item object: an unknown key such as shotId is rejected as invalid, not silently ignored, so an old
  // client cannot receive a different id than the one it sent.
  const selects = () => db.of('upload_grants', 'select').length + db.of('shots', 'select').length

  it('rejects an item carrying the id of the caller’s own unconsumed grant: invalid, no select, no insert, nothing signed', async () => {
    db.results['upload_grants.select'] = { rows: [{ shot_id: SHOT_A }] }
    db.results['shots.select'] = { rows: [] }
    expect(await requestUploads(req([item({ shotId: SHOT_A })]))).toEqual({ ok: false, error: 'invalid' })
    expect(selects()).toBe(0)
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it('rejects an item carrying the id of a deleted shot’s grant (grant row left, shot gone): invalid, no insert, nothing signed', async () => {
    db.results['upload_grants.select'] = { rows: [{ shot_id: SHOT_A }] }
    db.results['shots.select'] = { rows: [] }
    expect(await requestUploads(req([item({ shotId: SHOT_A.toUpperCase() })]))).toEqual({ ok: false, error: 'invalid' })
    expect(selects()).toBe(0)
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it('rejects the whole request when one item of three carries shotId: nothing inserted, nothing signed', async () => {
    expect(await requestUploads(req([item(), item({ shotId: SHOT_A }), item()]))).toEqual({ ok: false, error: 'invalid' })
    expect(grantInserts()).toHaveLength(0)
    expect(r2.signPut).not.toHaveBeenCalled()
  })

  it('gives each of 3 items a fresh uuid, all in the single grant insert, and signs 2 URLs per item', async () => {
    const r = (await requestUploads(body(3))) as unknown as { uploads: { shotId: string }[] }
    expect(grantInserts()).toHaveLength(1)
    const ids = (grantInserts()[0]?.payload as { shot_id: string }[]).map((x) => x.shot_id)
    expect(ids).toHaveLength(3)
    expect(new Set(ids).size).toBe(3)
    expect(r.uploads.map((u) => u.shotId)).toEqual(ids)
    expect(r2.signPut).toHaveBeenCalledTimes(6)
  })

  it.each([
    [1997, 3, true],
    [1998, 3, false],
  ])('with %i shots, a 3-item request counts n = 3: allowed is %s', async (count, n, allowed) => {
    db.results['shots.count'] = { count }
    const r = await requestUploads(body(n))
    expect(r).toMatchObject(allowed ? { ok: true } : { ok: false, error: 'quota_exceeded' })
    expect(grantInserts()).toHaveLength(allowed ? 1 : 0)
  })
})

describe('requestUploads: database failures', () => {
  const dbErr = { code: 'XX000', message: 'secret-db-text' }

  it.each([
    ['shots.count errors', body(), () => void (db.results['shots.count'] = { error: dbErr })],
    ['shots.count is null', body(), () => void (db.results['shots.count'] = { count: null })],
    ['upload_grants.insert fails with a code other than 53400', body(), () => void (db.results['upload_grants.insert'] = { error: dbErr })],
  ])('answers server_error when %s: nothing signed, no database text in the result', async (_name, input, arrange) => {
    arrange()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await requestUploads(input)
    expect(r).toEqual({ ok: false, error: 'server_error' })
    expect(JSON.stringify(r)).not.toContain('secret-db-text')
    expect(r2.signPut).not.toHaveBeenCalled()
  })
})
