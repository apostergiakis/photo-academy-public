import type { SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots/domain/keys'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { communityShot, createShotArgs, grantUpload, PERMISSION_DENIED, uniqueSlug } from './shots-fixtures'

// L6 Walls and lightbox: characterisation of the L3 RLS through the exact query shapes in
// src/domains/shots/server/walls.ts (server-only, so the builders are replicated below; keep them in sync).
// Each query runs twice: with the server's `owner_id` filter, and RLS-only (no filter) so the policy itself is
// proven, not the app-side filter. admin() arranges fixtures and cleans up; it never asserts access.

// E3: the Everyone wall is driven through the REAL server function as a signed-in user. Only the client seam and the R2
// signer are faked (see everyone-rls.test.ts), so the app side is signed through RLS, not stubbed.
const seam = vi.hoisted(() => ({ client: null as SupabaseClient | null }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => seam.client }))
vi.mock('@/domains/shots/server/r2', () => ({ signGet: async (key: string) => `https://r2.test/get/${key}?sig=x` }))

const DRILL = 'composition/follow-me'
const CAPSTONE = 'composition/neighbourhood'
const LESSON = 'composition/leading-lines'
const OTHER_DRILL = 'composition/framing-frames' // nobody links to it

const WALL_COLUMNS = 'id, created_at, taken_at, shot_links!inner(assignment_slug)'

const assignmentWall = (c: SupabaseClient, ownerId: string | null, slug: string) => {
  const q = c.from('shots').select(WALL_COLUMNS)
  return (ownerId ? q.eq('owner_id', ownerId) : q).eq('shot_links.assignment_slug', slug).order('created_at').order('id')
}
const techniqueWall = (c: SupabaseClient, ownerId: string | null, lesson: string) => {
  const q = c.from('shots').select('id, created_at, taken_at, shot_links!inner(assignment_slug, techniques)')
  return (ownerId ? q.eq('owner_id', ownerId) : q).contains('shot_links.techniques', [lesson]).order('created_at').order('id')
}
const drillWall = (c: SupabaseClient, ownerId: string | null, slugs: string[]) => {
  const q = c.from('shots').select(WALL_COLUMNS)
  return (ownerId ? q.eq('owner_id', ownerId) : q).in('shot_links.assignment_slug', slugs).order('created_at').order('id')
}
const shotDetail = (c: SupabaseClient, id: string) =>
  c
    .from('shots')
    .select('id, created_at, taken_at, device_type, aperture, shutter, iso, focal_mm, lens, shot_links(assignment_slug, techniques)')
    .eq('id', id)
    .maybeSingle()

type Poster = { user: TestUser; drill: string; capstone: string }
const created: string[] = []

async function postShot(u: TestUser, slug: string, techniques: string[]): Promise<string> {
  const id = await grantUpload(u)
  const { error } = await u.client.rpc('create_shot', createShotArgs(id, { p_links: [{ assignment_slug: slug, techniques }] }))
  expect(error).toBeNull()
  created.push(id)
  return id
}

const ids = (rows: { id: string }[] | null) => (rows ?? []).map((r) => r.id)

let a: Poster
let b: Poster
let loner: TestUser // posted a Shot, but linked to nothing the wall queries ask for

beforeAll(async () => {
  const make = async (): Promise<Poster> => {
    const user = await makeUser()
    return { user, drill: await postShot(user, DRILL, []), capstone: await postShot(user, CAPSTONE, [LESSON]) }
  }
  a = await make()
  b = await make()
  loner = await makeUser()
  await postShot(loner, 'composition/other-drill', [])
})

afterAll(async () => {
  if (created.length) await admin().from('shots').delete().in('id', created) // shot_links cascade
})

describe.each([
  ['A', () => a, () => b],
  ['B', () => b, () => a],
])('walls: user %s', (_name, me, them) => {
  describe.each([
    ['with the server owner filter', true],
    ['under RLS alone', false],
  ])('%s', (_label, withOwner) => {
    const owner = () => (withOwner ? me().user.id : null)

    it("the assignment wall holds the user's own drill Shot and never the other user's", async () => {
      const { data, error } = await assignmentWall(me().user.client, owner(), DRILL)
      expect(error).toBeNull()
      expect(ids(data)).toEqual([me().drill])
      expect(ids(data)).not.toContain(them().drill)
    })

    it("the lesson wall technique query returns the user's capstone Shot tagged with the lesson, never the other user's", async () => {
      const { data, error } = await techniqueWall(me().user.client, owner(), LESSON)
      expect(error).toBeNull()
      expect(ids(data)).toEqual([me().capstone])
      expect(ids(data)).not.toContain(them().capstone)
    })

    it("the lesson wall drill query returns only the user's own Shots", async () => {
      const { data, error } = await drillWall(me().user.client, owner(), [DRILL, CAPSTONE])
      expect(error).toBeNull()
      expect(ids(data).sort()).toEqual([me().drill, me().capstone].sort())
      expect(ids(data)).not.toContain(them().drill)
      expect(ids(data)).not.toContain(them().capstone)
    })
  })

  it('the Shot detail query returns the own Shot with its links', async () => {
    const { data, error } = await shotDetail(me().user.client, me().capstone)
    expect(error).toBeNull()
    expect(data?.id).toBe(me().capstone)
    expect(data?.shot_links).toEqual([{ assignment_slug: CAPSTONE, techniques: [LESSON] }])
  })

  it("the Shot detail query for the other user's Shot id finds no row", async () => {
    const { data, error } = await shotDetail(me().user.client, them().capstone)
    expect(error).toBeNull()
    expect(data).toBeNull()
  })

  it("the signing re-select returns no row for the other user's Shot id, so no signed URL can be issued", async () => {
    const own = await me().user.client.from('shots').select('id, owner_id').in('id', [me().drill])
    expect(own.data).toEqual([{ id: me().drill, owner_id: me().user.id }])
    const { data, error } = await me().user.client.from('shots').select('id, owner_id').in('id', [them().drill, them().capstone])
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})

describe('walls: empty wall', () => {
  it('a user with no link to the assignment gets an empty wall', async () => {
    const { data, error } = await assignmentWall(loner.client, loner.id, DRILL)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it("a drill nobody links to is empty for A while A's linked drill is not", async () => {
    const empty = await assignmentWall(a.user.client, a.user.id, OTHER_DRILL)
    expect(empty.error).toBeNull()
    expect(empty.data).toEqual([])
    expect(ids((await assignmentWall(a.user.client, a.user.id, DRILL)).data)).toEqual([a.drill])
  })

  it('a lesson with no capstone tag has an empty technique wall for a user who has none', async () => {
    const { data, error } = await techniqueWall(loner.client, loner.id, LESSON)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})

describe('walls: signed out', () => {
  it('the assignment wall, technique wall and Shot detail return no rows and no data', async () => {
    const c = anon()
    for (const r of [await assignmentWall(c, null, DRILL), await techniqueWall(c, null, LESSON), await drillWall(c, null, [DRILL])]) {
      expect(r.error?.code).toBe(PERMISSION_DENIED)
      expect(r.data).toBeNull()
    }
    const detail = await shotDetail(c, a.drill)
    expect(detail.error?.code).toBe(PERMISSION_DENIED)
    expect(detail.data).toBeNull()
    const signing = await c.from('shots').select('id, owner_id').in('id', [a.drill])
    expect(signing.error?.code).toBe(PERMISSION_DENIED)
    expect(signing.data).toBeNull()
  })
})

// E3 Everyone wall. Red first: `shots/server/everyone.ts` does not exist (import error on the lazy import) and, without the
// read policy, B would get [] even once it does. Same private / shared / hidden fixtures as everyone-rls.test.ts.
describe('everyoneWall(assignmentSlug, device) as a signed-in user, through RLS', () => {
  const SLUG = uniqueSlug('e3-wall')
  const OTHER_SLUG = uniqueSlug('e3-wall-other')
  const made: string[] = []
  let ua: TestUser
  let ub: TestUser
  let uc: TestUser
  const f: Record<'aCamera' | 'aPhone' | 'aPrivate' | 'aHidden' | 'aElsewhere' | 'bOwn' | 'cCamera', string> = {} as never

  const wall = async (client: SupabaseClient, device: 'all' | 'camera' | 'phone' = 'all') => {
    seam.client = client
    const { everyoneWall } = await import('@/domains/shots/server/everyone')
    return everyoneWall(SLUG, device)
  }
  const wallIds = async (client: SupabaseClient, device?: 'all' | 'camera' | 'phone') => (await wall(client, device)).map((s) => s.id)
  const post = async (u: TestUser, o: Parameters<typeof communityShot>[1]) => {
    const id = await communityShot(u, o)
    made.push(id)
    return id
  }

  beforeAll(async () => {
    ua = await makeUser()
    ub = await makeUser()
    uc = await makeUser()
    // Sequential on purpose: created_at orders the wall newest first.
    f.aCamera = await post(ua, { slug: SLUG, device: 'camera' })
    f.aPhone = await post(ua, { slug: SLUG, device: 'phone' })
    f.aPrivate = await post(ua, { slug: SLUG, shared: false })
    f.aHidden = await post(ua, { slug: SLUG })
    expect((await admin().from('shots').update({ is_hidden: true }).eq('id', f.aHidden)).error).toBeNull() // arrange: a report hid it
    f.aElsewhere = await post(ua, { slug: OTHER_SLUG })
    f.cCamera = await post(uc, { slug: SLUG, device: 'camera' })
    f.bOwn = await post(ub, { slug: SLUG, device: 'camera' })
  })

  afterAll(async () => {
    if (made.length) await admin().from('shots').delete().in('id', made)
  })

  it('B sees the shared, not hidden Shots of others for this assignment, newest first, with a signed thumb of the author key', async () => {
    const items = await wall(ub.client)
    expect(items.map((s) => s.id)).toEqual([f.cCamera, f.aPhone, f.aCamera])
    const first = items[0]!
    expect(first).toMatchObject({ id: f.cCamera, isShared: true, isHidden: false, assignmentSlugs: [SLUG], deviceType: 'camera', aperture: 1.8, shutter: '1/250', focalMm: 35 })
    expect(items.find((i) => i.id === f.aPhone)).toMatchObject({ deviceType: 'phone' })
    expect(Object.keys(first)).not.toEqual(expect.arrayContaining(['lens', 'iso']))
    expect(first.thumbUrl).toContain(shotKeys(uc.id, f.cCamera).thumb)
    expect(items[2]!.thumbUrl).toContain(shotKeys(ua.id, f.aCamera).thumb)
  })

  it("B's own Shot is not on the Everyone tab, while B's own wall still has it (positive twin)", async () => {
    expect(await wallIds(ub.client)).not.toContain(f.bOwn)
    const { assignmentWall } = await import('@/domains/shots/server/walls')
    seam.client = ub.client
    expect((await assignmentWall(SLUG)).map((s) => s.id)).toEqual([f.bOwn])
  })

  it('a private Shot, a hidden Shot and a Shot linked to another assignment are never on it', async () => {
    for (const u of [ub, uc]) {
      const ids = await wallIds(u.client)
      expect(ids).not.toContain(f.aPrivate)
      expect(ids).not.toContain(f.aHidden)
      expect(ids).not.toContain(f.aElsewhere)
    }
    // Positive twin for the owner: A sees what B and C shared, never the own Shots (private, hidden or shared).
    expect(await wallIds(ua.client)).toEqual([f.bOwn, f.cCamera])
  })

  it.each([
    ['all', ['cCamera', 'aPhone', 'aCamera']],
    ['camera', ['cCamera', 'aCamera']],
    ['phone', ['aPhone']],
  ] as const)('the %s device segment filters by device_type', async (device, keys) => {
    expect(await wallIds(ub.client, device)).toEqual(keys.map((k) => f[k]))
  })

  it('an unknown device value is treated as all, never passed to the database', async () => {
    const ids = await wallIds(ub.client, 'drone' as 'all')
    expect(ids).toEqual([f.cCamera, f.aPhone, f.aCamera])
  })

  it('a signed-out caller gets [] (no session, no query)', async () => {
    expect(await wall(anon())).toEqual([])
  })

  it('unsharing takes the Shot off the wall on the next load, re-sharing brings it back', async () => {
    expect((await ua.client.from('shots').update({ is_shared: false }).eq('id', f.aPhone).select('id')).data).toEqual([{ id: f.aPhone }])
    expect(await wallIds(ub.client)).toEqual([f.cCamera, f.aCamera])
    expect((await ua.client.from('shots').update({ is_shared: true }).eq('id', f.aPhone).select('id')).data).toEqual([{ id: f.aPhone }])
    expect(await wallIds(ub.client)).toEqual([f.cCamera, f.aPhone, f.aCamera])
  })
})
