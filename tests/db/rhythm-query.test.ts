import type { SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { rhythm } from '@/domains/shots/domain/rhythm'
import { admin, makeUser, type TestUser } from './helpers'
import { createShotArgs, grantUpload } from './shots-fixtures'

// P5 contract seam 1 (shots -> database, DL-0025): rhythm counts an owner's Shot that has at least one shot_links row.
// src/domains/shots/server/rhythm.ts is server-only and takes no client, so the query is replicated below exactly as
// the Blueprint states it; keep them in sync (same approach as walls-rls.test.ts). Rows come back through real
// users' anon-key clients (RLS applies); admin() only arranges fixtures (an unlinked Shot, backdated created_at,
// cleanup). A PRD that adds a separate link table must update this test and DL-0025.
const DAY = 86_400_000
const WINDOW_COLUMNS = 'created_at, shot_links!inner(assignment_slug)'

const rhythmRows = (c: SupabaseClient, ownerId: string, now: Date) =>
  c
    .from('shots')
    .select(WINDOW_COLUMNS)
    .eq('owner_id', ownerId)
    .gte('created_at', new Date(now.getTime() - 28 * DAY).toISOString())

const created: string[] = []
const ids = (xs: string[]) => xs.filter(Boolean)

/** A linked Shot, posted the real way (create_shot), optionally backdated by admin(). */
async function linkedShot(u: TestUser, ageDays: number | null = null, shared = false): Promise<string> {
  const id = await grantUpload(u)
  const { error } = await u.client.rpc('create_shot', createShotArgs(id, { p_links: [{ assignment_slug: 'c/framing', techniques: [] }] }))
  expect(error).toBeNull()
  created.push(id)
  if (ageDays !== null) await backdate(id, ageDays)
  if (shared) expect((await u.client.from('shots').update({ is_shared: true }).eq('id', id)).error).toBeNull()
  return id
}
async function backdate(id: string, ageDays: number) {
  const { error } = await admin().from('shots').update({ created_at: new Date(Date.now() - ageDays * DAY).toISOString() }).eq('id', id)
  expect(error).toBeNull()
}

let a: TestUser
let b: TestUser
let unlinked: string
let linkedOld: string
let linkedTwoLinks: string
let bPrivate: string

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  await linkedShot(a, 1)
  linkedTwoLinks = await linkedShot(a, 9)
  // A second link on the same Shot must not duplicate its row in the window.
  expect((await admin().from('shot_links').insert({ shot_id: linkedTwoLinks, assignment_slug: 'c/second', techniques: [] })).error).toBeNull()
  linkedOld = await linkedShot(a, 40)
  // create_shot needs a link, so an unlinked Shot is arranged with admin() (service role, arrange only).
  unlinked = crypto.randomUUID()
  expect((await admin().from('shots').insert({ id: unlinked, owner_id: a.id, device_type: 'camera' })).error).toBeNull()
  created.push(unlinked)
  await linkedShot(b, 2, true) // shared: E3 will let other users read it
  bPrivate = await linkedShot(b, 2)
})

afterAll(async () => {
  if (created.length) await admin().from('shots').delete().in('id', created) // shot_links cascade
})

describe('rhythm query: what counts for the owner', () => {
  it('returns the own linked Shots from the last 28 days, and their created_at feed rhythm()', async () => {
    const { data, error } = await rhythmRows(a.client, a.id, new Date())
    expect(error).toBeNull()
    expect(data).toHaveLength(2) // linkedRecent and linkedTwoLinks (once each, not once per link)
    const r = rhythm((data ?? []).map((x) => x.created_at), new Date())
    expect(r).toEqual({ weeks: [false, false, true, true], count: 2 })
  })

  it('does not count an own Shot with no shot_links row (the inner join drops it)', async () => {
    const { data } = await rhythmRows(a.client, a.id, new Date())
    expect(data?.length).toBe(2)
    const { data: all } = await a.client.from('shots').select('id').eq('owner_id', a.id)
    expect(ids((all ?? []).map((s) => s.id))).toContain(unlinked) // it exists and is readable, yet is not counted
  })

  it('does not count an own Shot older than 28 days', async () => {
    const { data: wide } = await a.client.from('shots').select('id').eq('id', linkedOld)
    expect(wide).toHaveLength(1) // it is there and linked...
    const { data } = await rhythmRows(a.client, a.id, new Date())
    expect(data).toHaveLength(2) // ...but the window query leaves it out
  })

  it('moves a Shot out of the window when its created_at passes 28 days', async () => {
    const now = new Date(Date.now() + 20 * DAY) // 20 days on: linkedRecent (1 day old) is 21 days old, the 9-day one is 29
    const { data } = await rhythmRows(a.client, a.id, now)
    expect(data).toHaveLength(1)
  })
})

describe('rhythm query: other users never count', () => {
  // E3 (Everyone read policy for is_shared) is not in the schema yet; these hold before and after it lands, because
  // the server's owner filter, not RLS alone, keeps other users' shared Shots out of a rhythm.
  it("user A's rhythm excludes user B's shared and private linked Shots", async () => {
    expect((await a.client.from('shots').select('id').eq('id', bPrivate)).data).toHaveLength(0) // RLS: never readable
    const { data, error } = await rhythmRows(a.client, a.id, new Date())
    expect(error).toBeNull()
    expect(data).toHaveLength(2) // only A's own two linked Shots; B's two (one shared) add nothing
  })

  it("user B's rhythm holds only B's two linked Shots, and A's never appear", async () => {
    const { data, error } = await rhythmRows(b.client, b.id, new Date())
    expect(error).toBeNull()
    expect(data).toHaveLength(2)
  })

  it("asking for another user's rows as user A never returns B's private Shot, so a wrong owner filter cannot leak one", async () => {
    const { data } = await a.client.from('shots').select('id, shot_links!inner(assignment_slug)').eq('owner_id', b.id)
    expect((data ?? []).map((s) => s.id)).not.toContain(bPrivate)
  })
})
