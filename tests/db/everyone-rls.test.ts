import type { SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots/domain/keys'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { communityShot, expectNothingRead, PERMISSION_DENIED, uniqueSlug } from './shots-fixtures'

// E3 Everyone read policy (Blueprint 261016e). Red first: before the `everyone_and_reports` migration no policy lets
// another user read a shared Shot, so every positive "B reads" case fails (B gets []); the denials pass today and stay as
// regression guards (marked "guard").
// Contract: policy "shots: everyone reads shared" for select to authenticated using (is_shared and not is_hidden); it
// reads only shots columns. shot_links follows the Shot (existing "readers of the shot read" policy). No admin read in
// E3. Owners still change is_shared only; nobody sets is_hidden through the API.
// Access is asserted through anon-key clients, and the REAL server functions run as the signed-in user: only the client
// seam and the R2 signer are faked, so a signed URL can only come from a row RLS returned. admin() arranges only.
const seam = vi.hoisted(() => ({ client: null as SupabaseClient | null, signed: [] as string[], removed: [] as string[] }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => seam.client }))
vi.mock('@/domains/shots/server/r2', () => ({
  signGet: async (key: string) => (seam.signed.push(key), `https://r2.test/get/${key}?sig=x`),
  remove: async (key: string) => void seam.removed.push(key),
}))

const { shotImageUrls } = await import('@/domains/shots/server/shot-urls')
const { shotDetail } = await import('@/domains/shots/server/walls')
const { deleteShot } = await import('@/domains/shots/server/delete-shot')
const { recentlyShared } = await import('@/domains/shots/server/everyone')

const SLUG = uniqueSlug('e3-rls')
const as = (c: SupabaseClient) => void (seam.client = c)
const created: string[] = []
const mk = async (u: TestUser, shared = true) => {
  const id = await communityShot(u, { slug: SLUG, shared })
  created.push(id)
  return id
}
const state = async (id: string) =>
  (await admin().from('shots').select('owner_id, is_shared, is_hidden').eq('id', id).single()).data

let a: TestUser
let b: TestUser
let c: TestUser
let priv: string
let shared: string
let hidden: string

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  c = await makeUser()
  priv = await mk(a, false)
  shared = await mk(a)
  hidden = await mk(a)
  expect((await admin().from('shots').update({ is_hidden: true }).eq('id', hidden)).error).toBeNull() // arrange: a report hid it
})

afterAll(async () => {
  if (created.length) await admin().from('shots').delete().in('id', created) // shot_links and reports cascade
})

beforeEach(() => {
  seam.signed = []
  seam.removed = []
})

describe('a private Shot never leaks to another user', () => {
  it('the owner reads the private Shot, its link and its signed URL (positive twin)', async () => {
    expect((await a.client.from('shots').select('id').eq('id', priv)).data).toEqual([{ id: priv }])
    expect((await a.client.from('shot_links').select('shot_id').eq('shot_id', priv)).data).toEqual([{ shot_id: priv }])
    as(a.client)
    expect([...(await shotImageUrls([priv])).keys()]).toEqual([priv])
    expect(await shotDetail(priv)).toMatchObject({ id: priv, isOwner: true })
  })

  it('another user gets no shots row, no shot_links row (also by direct id filter), [] from shotImageUrls and null from shotDetail', async () => {
    const byId = await b.client.from('shots').select('*').eq('id', priv)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([]) // no row, so no EXIF either
    const listed = await b.client.from('shots').select('id').eq('owner_id', a.id)
    expect(listed.data?.map((r) => r.id)).not.toContain(priv)
    const links = await b.client.from('shot_links').select('shot_id, assignment_slug').eq('shot_id', priv)
    expect(links.error).toBeNull()
    expect(links.data).toEqual([])
    const bySlug = await b.client.from('shot_links').select('shot_id').eq('assignment_slug', SLUG)
    expect(bySlug.data?.map((r) => r.shot_id)).not.toContain(priv)

    as(b.client)
    expect([...(await shotImageUrls([priv])).keys()]).toEqual([])
    expect(await shotDetail(priv)).toBeNull()
    expect(seam.signed).toEqual([])
  })
})

describe('a shared, not hidden Shot is readable by other signed-in users, not by anon', () => {
  it('another user reads the row, its links and its EXIF columns', async () => {
    const row = await b.client.from('shots').select('id, owner_id, device_type, aperture, shutter, iso, focal_mm, lens, is_shared, is_hidden').eq('id', shared).single()
    expect(row.error).toBeNull()
    expect(row.data).toMatchObject({ id: shared, owner_id: a.id, device_type: 'camera', aperture: 1.8, shutter: '1/250', iso: 200, focal_mm: 35, lens: 'Test lens', is_shared: true, is_hidden: false })
    const links = await b.client.from('shot_links').select('shot_id, assignment_slug, techniques').eq('shot_id', shared)
    expect(links.data).toEqual([{ shot_id: shared, assignment_slug: SLUG, techniques: [] }])
  })

  it('a third user reads it too, and the listing by owner includes it but not the private or hidden Shots', async () => {
    const { data, error } = await c.client.from('shots').select('id').eq('owner_id', a.id)
    expect(error).toBeNull()
    const ids = data?.map((r) => r.id) ?? []
    expect(ids).toContain(shared)
    expect(ids).not.toContain(priv)
    expect(ids).not.toContain(hidden)
  })

  it('shotImageUrls signs the full and thumb keys for another user, and shotDetail returns EXIF, links and a signed URL', async () => {
    as(b.client)
    const keys = shotKeys(a.id, shared)
    const urls = await shotImageUrls([shared])
    expect(urls.get(shared)).toEqual({ full: expect.stringContaining(keys.full), thumb: expect.stringContaining(keys.thumb) })
    expect(seam.signed.sort()).toEqual([keys.full, keys.thumb].sort())
    const detail = await shotDetail(shared)
    expect(detail).toMatchObject({
      id: shared,
      isOwner: false,
      note: null,
      aperture: 1.8,
      shutter: '1/250',
      iso: 200,
      focal_mm: 35,
      lens: 'Test lens',
      links: [{ assignmentSlug: SLUG, techniques: [] }],
    })
    expect(detail?.fullUrl).toContain(keys.full)
  })

  it('a signed-out client reads no shots row and no shot_links row of it (guard: anon holds no grant)', async () => {
    expectNothingRead(await anon().from('shots').select('id').eq('id', shared))
    expectNothingRead(await anon().from('shot_links').select('shot_id').eq('shot_id', shared))
  })
})

describe('a shared Shot that a report hid is readable by its owner only (no admin read in E3)', () => {
  it('the owner reads it with is_hidden true (positive twin)', async () => {
    expect((await a.client.from('shots').select('id, is_shared, is_hidden').eq('id', hidden)).data).toEqual([{ id: hidden, is_shared: true, is_hidden: true }])
    expect((await a.client.from('shot_links').select('shot_id').eq('shot_id', hidden)).data).toEqual([{ shot_id: hidden }])
  })

  it('another user gets no row, no link, no signed URL and no detail (guard)', async () => {
    expect((await b.client.from('shots').select('id').eq('id', hidden)).data).toEqual([])
    expect((await b.client.from('shot_links').select('shot_id').eq('shot_id', hidden)).data).toEqual([])
    as(b.client)
    expect([...(await shotImageUrls([hidden])).keys()]).toEqual([])
    expect(await shotDetail(hidden)).toBeNull()
    expect(seam.signed).toEqual([])
    expectNothingRead(await anon().from('shots').select('id').eq('id', hidden))
  })
})

describe('unsharing takes the Shot off the next read', () => {
  it('B reads the Shot while shared, gets no row once A unshares, and reads it again once A re-shares', async () => {
    const id = await mk(a)
    const read = async () => (await b.client.from('shots').select('id').eq('id', id)).data
    expect(await read()).toEqual([{ id }])
    expect((await a.client.from('shots').update({ is_shared: false }).eq('id', id).select('id')).data).toEqual([{ id }])
    expect(await read()).toEqual([])
    expect((await b.client.from('shot_links').select('shot_id').eq('shot_id', id)).data).toEqual([])
    as(b.client)
    expect([...(await shotImageUrls([id])).keys()]).toEqual([])
    expect(await shotDetail(id)).toBeNull()
    expect((await a.client.from('shots').update({ is_shared: true }).eq('id', id).select('id')).data).toEqual([{ id }])
    expect(await read()).toEqual([{ id }])
  })
})

describe('another user can read a shared Shot but cannot change it', () => {
  it('B updating is_shared of A shared Shot changes 0 rows, while A can (positive twin)', async () => {
    const id = await mk(a)
    expect((await b.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }]) // readable now: the denial below is the update policy
    const theirs = await b.client.from('shots').update({ is_shared: false }).eq('id', id).select('id')
    expect(theirs.error).toBeNull()
    expect(theirs.data).toEqual([])
    expect((await state(id))?.is_shared).toBe(true)
    expect((await a.client.from('shots').update({ is_shared: false }).eq('id', id).select('id')).data).toEqual([{ id }])
  })

  it.each([
    ['is_hidden', { is_hidden: true }],
    ['aperture', { aperture: 9 }],
    ['owner_id', { owner_id: 'b' }],
  ])('B updating %s of A Shot is denied and the row is unchanged', async (_name, patch) => {
    const id = await mk(a)
    expect((await b.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }])
    const before = await state(id)
    const value = 'owner_id' in patch ? { owner_id: b.id } : patch
    const { error } = await b.client.from('shots').update(value).eq('id', id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await state(id)).toEqual(before)
  })

  it('A cannot set is_hidden on the own shared Shot (42501), and cannot clear it on a reported one', async () => {
    expect((await a.client.from('shots').update({ is_shared: true }).eq('id', shared).select('id')).error).toBeNull() // owner can update is_shared on the same row
    const set = await a.client.from('shots').update({ is_hidden: true }).eq('id', shared)
    expect(set.error?.code).toBe(PERMISSION_DENIED)
    expect((await state(shared))?.is_hidden).toBe(false)
    const clear = await a.client.from('shots').update({ is_hidden: false }).eq('id', hidden)
    expect(clear.error?.code).toBe(PERMISSION_DENIED)
    expect((await state(hidden))?.is_hidden).toBe(true)
  })

  it('B cannot delete A shared Shot through the API (0 rows), while A can delete own Shot (positive twin)', async () => {
    const id = await mk(a)
    expect((await b.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }])
    await b.client.from('shots').delete().eq('id', id)
    expect(await state(id)).not.toBeNull()
    expect((await a.client.from('shots').delete().eq('id', id).select('id')).data).toEqual([{ id }])
    expect(await state(id)).toBeNull()
  })

  it('deleteShot as B on A shared Shot removes no R2 object and no row, and A still reads it', async () => {
    const id = await mk(a)
    as(b.client)
    expect((await b.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }]) // B can read it: only the owner filter stops the delete
    expect(await deleteShot(id)).toEqual({ ok: false, error: 'not_found' })
    expect(seam.removed).toEqual([])
    expect(await state(id)).not.toBeNull()
    expect((await a.client.from('shots').select('id').eq('id', id)).data).toEqual([{ id }])
    as(a.client)
    expect(await deleteShot(id)).toEqual({ ok: true }) // positive twin: the owner can
    expect(seam.removed.sort()).toEqual([shotKeys(a.id, id).full, shotKeys(a.id, id).thumb].sort())
  })
})

describe('no GPS: the row another user reads has only whitelisted columns (ADR 0006)', () => {
  // Update this list only with an ADR 0006 / 0032 decision: a new column on shots appears here before it ships.
  const SHOT_COLUMNS = ['aperture', 'created_at', 'device_type', 'focal_mm', 'id', 'is_hidden', 'is_shared', 'iso', 'lens', 'owner_id', 'shutter', 'taken_at']

  it('select(*) of a Shot another user reads has exactly the whitelisted keys, and the owner sees the same keys', async () => {
    const theirs = await b.client.from('shots').select('*').eq('id', shared).single()
    expect(theirs.error).toBeNull()
    expect(Object.keys(theirs.data ?? {}).sort()).toEqual(SHOT_COLUMNS)
    const own = await a.client.from('shots').select('*').eq('id', shared).single()
    expect(Object.keys(own.data ?? {}).sort()).toEqual(SHOT_COLUMNS)
    expect(JSON.stringify(theirs.data).toLowerCase()).not.toMatch(/gps|latitude|longitude/)
  })

  it('select(*) of a shot_links row another user reads has exactly the link keys', async () => {
    const { data, error } = await b.client.from('shot_links').select('*').eq('shot_id', shared).single()
    expect(error).toBeNull()
    // S5 adds spin_id; its exposure to readers of a shared Shot is accepted (DL-0050). B3 adds board_id and
    // board_cell_id, opaque uuids, accepted the same way (DL-0048).
    expect(Object.keys(data ?? {}).sort()).toEqual(
      ['assignment_slug', 'board_cell_id', 'board_id', 'shot_id', 'spin_id', 'techniques'],
    )
  })
})

describe('recentlyShared (E7 Learn home strip) runs the real policies', () => {
  // The strip is global (no slug), so other test files' Shots can appear: assert membership, never the exact list.
  // A wide limit keeps this file's Shots in range while other files insert in parallel.
  const ids = async (u: TestUser) => (as(u.client), (await recentlyShared(200)).map((s) => s.id))

  it('B sees A shared Shot with a signed thumb; never A private or hidden Shot, nor any of B own Shots', async () => {
    const own = await mk(b)
    as(b.client)
    const strip = await recentlyShared(200)
    const ids = strip.map((s) => s.id)
    expect(ids).toContain(shared)
    expect(strip.find((s) => s.id === shared)?.thumbUrl).toContain(shotKeys(a.id, shared).thumb)
    for (const id of [priv, hidden, own]) expect(ids).not.toContain(id)
    expect(seam.signed.some((k) => k.includes(priv) || k.includes(hidden))).toBe(false)
  })

  it('A, the owner, never sees own Shots there (they are on My shots)', async () => {
    const got = await ids(a)
    for (const id of [shared, priv, hidden]) expect(got).not.toContain(id)
  })

  it('an admin, who can read hidden Shots under E4, sees no hidden, private or own Shot here either', async () => {
    const boss = await makeUser()
    expect((await admin().from('profiles').update({ is_admin: true }).eq('id', boss.id)).error).toBeNull() // arrange: admins are set by SQL
    expect((await boss.client.from('shots').select('id').eq('id', hidden)).data).toEqual([{ id: hidden }]) // positive twin: RLS lets the admin read it
    const own = await mk(boss)
    const got = await ids(boss)
    expect(got).toContain(shared)
    for (const id of [priv, hidden, own]) expect(got).not.toContain(id)
  })

  it('signed out gets [] and signs nothing', async () => {
    as(anon())
    expect(await recentlyShared()).toEqual([])
    expect(seam.signed).toEqual([])
  })
})
