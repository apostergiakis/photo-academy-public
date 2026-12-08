import type { SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { createShotArgs, grantUpload, ownShot, PERMISSION_DENIED } from './shots-fixtures'

// L8 My shots archive: characterisation of the L3 RLS through the query shape in src/domains/shots/server/archive.ts
// (server-only, so the builder is replicated below like walls-rls.test.ts; keep them in sync). These are NOT red-first:
// no table or policy is new, and myShots already exists. They prove the filters against real PostgREST, which the
// mocked unit tests cannot (embedded-resource filters, !inner, LIKE on the embedded slug).
// E3: the Everyone policy lets any signed-in user read a shared, not-hidden Shot, so a query without the `owner_id`
// filter is no longer "own Shots only" (other files leave shared Shots behind). The archive tests therefore always scope by
// owner_id like the real query; the RLS-alone tests at the end assert only what RLS still guarantees: private Shots.
// admin() arranges fixtures and cleans up; it never asserts access.

type Filters = { course: string | null; assignment: string | null; device: 'camera' | 'phone' | null }
const NONE: Filters = { course: null, assignment: null, device: null }

const myShots = (c: SupabaseClient, ownerId: string | null, f: Filters) => {
  const joined = f.course !== null || f.assignment !== null
  let q = c
    .from('shots')
    .select(joined ? 'id, created_at, taken_at, shot_links!inner(assignment_slug)' : 'id, created_at, taken_at, shot_links(assignment_slug)')
  if (ownerId) q = q.eq('owner_id', ownerId)
  if (f.course !== null) q = q.like('shot_links.assignment_slug', `${f.course}/%`)
  if (f.assignment !== null) q = q.eq('shot_links.assignment_slug', f.assignment)
  if (f.device !== null) q = q.eq('device_type', f.device)
  return q.order('created_at', { ascending: false }).order('id', { ascending: false })
}

const created: string[] = []
async function post(u: TestUser, slugs: string[], device: 'camera' | 'phone' = 'camera'): Promise<string> {
  const id = await grantUpload(u)
  const { error } = await u.client.rpc('create_shot', createShotArgs(id, { p_device_type: device, p_links: slugs.map((assignment_slug) => ({ assignment_slug, techniques: [] })) }))
  expect(error).toBeNull()
  created.push(id)
  return id
}
const ids = (rows: { id: string }[] | null) => (rows ?? []).map((r) => r.id)

let a: TestUser
let b: TestUser
// A's Shots in posting order (so newest first is the reverse): s1 oldest.
let s1: string // composition/follow-me, camera
let s2: string // light/golden-hour, phone
let s3: string // no links, camera
let s4: string // composition/follow-me + composition/frame-it, phone (two links in one course)
let s5: string // lighting/other, camera (a course that merely starts with "light")
let bComposition: string
let bNoLinks: string

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  s1 = await post(a, ['composition/follow-me'])
  s2 = await post(a, ['light/golden-hour'], 'phone')
  s3 = await ownShot(a)
  created.push(s3)
  s4 = await post(a, ['composition/follow-me', 'composition/frame-it'], 'phone')
  s5 = await post(a, ['lighting/other'])
  bComposition = await post(b, ['composition/follow-me'], 'phone')
  bNoLinks = await ownShot(b)
  created.push(bNoLinks)
})

afterAll(async () => {
  if (created.length) await admin().from('shots').delete().in('id', created) // shot_links cascade
})

const newestFirst = (...postingOrder: string[]) => [...postingOrder].reverse()

describe('archive: user A with the server owner filter', () => {
  const run = (f: Filters) => myShots(a.client, a.id, f)

  it('lists every own Shot unfiltered, newest first, and none of the other user’s', async () => {
    const { data, error } = await run(NONE)
    expect(error).toBeNull()
    expect(ids(data)).toEqual(newestFirst(s1, s2, s3, s4, s5))
    expect(ids(data)).not.toContain(bComposition)
    expect(ids(data)).not.toContain(bNoLinks)
  })

  it('keeps a Shot with no links unfiltered, with an empty link list', async () => {
    const { data } = await run(NONE)
    expect(data?.find((r) => r.id === s3)?.shot_links).toEqual([])
  })

  it('a course filter returns only that course’s Shots (once each, even with two links in the course), not unlinked Shots and not the other user’s', async () => {
    const { data, error } = await run({ ...NONE, course: 'composition' })
    expect(error).toBeNull()
    expect(ids(data)).toEqual(newestFirst(s1, s4))
    expect(ids(data)).not.toContain(s3)
    expect(ids(data)).not.toContain(bComposition)
  })

  it('a course filter matches the "<course>/" prefix, so "light" does not return a "lighting/…" Shot', async () => {
    const { data, error } = await run({ ...NONE, course: 'light' })
    expect(error).toBeNull()
    expect(ids(data)).toEqual([s2])
    expect(ids(data)).not.toContain(s5)
  })

  it('an assignment filter returns only Shots linked to that assignment', async () => {
    const { data, error } = await run({ ...NONE, assignment: 'composition/follow-me' })
    expect(error).toBeNull()
    expect(ids(data)).toEqual(newestFirst(s1, s4))
    expect((await run({ ...NONE, assignment: 'composition/frame-it' })).data?.map((r) => r.id)).toEqual([s4])
  })

  it('an assignment nobody linked to returns nothing, not everything', async () => {
    const { data, error } = await run({ ...NONE, assignment: 'composition/unused' })
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('a device filter returns only Shots of that device, including unlinked ones, and never the other user’s', async () => {
    const phone = await run({ ...NONE, device: 'phone' })
    expect(ids(phone.data)).toEqual(newestFirst(s2, s4))
    const camera = await run({ ...NONE, device: 'camera' })
    expect(ids(camera.data)).toEqual(newestFirst(s1, s3, s5))
    expect(ids(phone.data)).not.toContain(bComposition)
  })

  it('combines course and device (a course Shot on the other device is excluded)', async () => {
    const { data, error } = await run({ course: 'composition', assignment: null, device: 'phone' })
    expect(error).toBeNull()
    expect(ids(data)).toEqual([s4])
  })

  it('a course and an assignment that do not overlap give no Shots', async () => {
    const { data, error } = await run({ course: 'light', assignment: 'composition/follow-me', device: null })
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})

describe('archive: user B and an anonymous client', () => {
  it('user B sees only B’s own Shots, with and without filters, never A’s', async () => {
    for (const f of [NONE, { ...NONE, course: 'composition' }, { ...NONE, device: 'phone' as const }, { ...NONE, assignment: 'composition/follow-me' }]) {
      const { data, error } = await myShots(b.client, b.id, f)
      expect(error).toBeNull()
      for (const id of ids(data)) expect([bComposition, bNoLinks]).toContain(id)
      // RLS alone (no owner filter): A's private Shots are never among what B can read
      const open = await myShots(b.client, null, f)
      expect(open.error).toBeNull()
      for (const id of [s1, s2, s3, s4, s5]) expect(ids(open.data)).not.toContain(id)
    }
    expect(ids((await myShots(b.client, b.id, NONE)).data)).toEqual(newestFirst(bComposition, bNoLinks))
    expect(ids((await myShots(b.client, b.id, { ...NONE, course: 'composition' })).data)).toEqual([bComposition])
  })

  it('asking for A’s id as the owner filter returns nothing to B (the filter cannot widen RLS)', async () => {
    const { data, error } = await myShots(b.client, a.id, NONE)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('under RLS alone the owner still reads their private Shots (positive twin) and another user still reads none of them', async () => {
    const mine = ids((await myShots(a.client, null, NONE)).data)
    for (const id of [s1, s2, s3, s4, s5]) expect(mine).toContain(id)
    for (const id of [s1, s2, s3, s4, s5]) expect(ids((await myShots(b.client, null, NONE)).data)).not.toContain(id)
  })

  it('a Shot B shares becomes readable by A without the owner filter (E3 Everyone), and stops once B unshares it', async () => {
    expect((await b.client.from('shots').update({ is_shared: true }).eq('id', bComposition).select('id')).data).toEqual([{ id: bComposition }])
    expect(ids((await myShots(a.client, null, NONE)).data)).toContain(bComposition)
    expect(ids((await myShots(a.client, a.id, NONE)).data)).not.toContain(bComposition) // the owner filter still scopes the archive
    expect((await b.client.from('shots').update({ is_shared: false }).eq('id', bComposition).select('id')).data).toEqual([{ id: bComposition }])
    expect(ids((await myShots(a.client, null, NONE)).data)).not.toContain(bComposition)
  })

  it('an anonymous client cannot list shots, filtered or not', async () => {
    for (const f of [NONE, { ...NONE, course: 'composition' }]) {
      const { data, error } = await myShots(anon(), a.id, f)
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(data ?? []).toEqual([])
    }
  })
})

describe('archive: the Storage count (shotCount shape)', () => {
  const count = (c: SupabaseClient, ownerId: string) => c.from('shots').select('id', { count: 'exact', head: true }).eq('owner_id', ownerId)

  it('counts exactly the caller’s own Shots', async () => {
    expect((await count(a.client, a.id)).count).toBe(5)
    expect((await count(b.client, b.id)).count).toBe(2)
  })
  it('counts zero for another user’s id (RLS hides their rows from the count too)', async () => {
    const r = await count(b.client, a.id)
    expect(r.error).toBeNull()
    expect(r.count).toBe(0)
  })
})
