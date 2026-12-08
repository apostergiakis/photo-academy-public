import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { spin } from './challenges-fixtures'
import { CHECK_VIOLATION, communityShot, ownShot, PERMISSION_DENIED, UNIQUE_VIOLATION } from './shots-fixtures'

// S5 (G2): shot_links gains spin_id (nullable, -> spins on delete cascade), assignment_slug becomes nullable,
// check (num_nonnulls(assignment_slug, spin_id) = 1), unique (shot_id, assignment_slug), partial unique (shot_id, spin_id)
// where spin_id is not null, select/insert column grants on spin_id, and an insert policy that also requires the spin
// to be the caller's. Existing assignment cases stay in shot-links-rls.test.ts.
// Red first: before the migration `spin_id` is not a column, so every insert and select naming it fails (PGRST204 /
// 42703) and the 'both' / 'neither' cases fail with a different code. admin() arranges, reads back after a denial and
// deletes a spin (spins have no delete policy); it never asserts access.

let a: TestUser
let b: TestUser
let spinOfA: string
let spinOfB: string
let shotOfA: string
let shotOfB: string

const spinLink = (shot_id: string, spin_id: string) => ({ shot_id, spin_id })
const aLink = (shot_id: string, assignment_slug: string) => ({ shot_id, assignment_slug })
type LinkRow = { assignment_slug: string | null; spin_id: string | null }
const adminLinks = async (shotId: string): Promise<LinkRow[]> =>
  ((await admin().from('shot_links').select('assignment_slug, spin_id').eq('shot_id', shotId)).data ?? []) as LinkRow[]

async function ownSpin(u: TestUser): Promise<string> {
  const row = spin(u)
  const { error } = await u.client.from('spins').insert(row)
  expect(error).toBeNull()
  return row.id
}

// The shape spinWall(spinId) must use (src/domains/shots/server/walls.ts): the assignment wall's, filtered by spin_id.
// ownerId null = RLS only, so the policy itself is proven and not the app-side owner filter.
const spinWall = (c: SupabaseClient, ownerId: string | null, spinId: string) => {
  const q = c.from('shots').select('id, created_at, taken_at, shot_links!inner(spin_id)')
  return (ownerId ? q.eq('owner_id', ownerId) : q).eq('shot_links.spin_id', spinId).order('created_at').order('id')
}

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  ;[spinOfA, spinOfB, shotOfA, shotOfB] = await Promise.all([ownSpin(a), ownSpin(b), ownShot(a), ownShot(b)])
  // Shared arrangement for the other-user and wall cases: A's shot is linked to A's spin through the policy path.
  expect((await a.client.from('shot_links').insert(spinLink(shotOfA, spinOfA))).error).toBeNull()
})

describe('shot_links to a spin: owner', () => {
  it('the owner links their shot to their own spin and reads it back', async () => {
    const shot = await ownShot(a)
    expect((await a.client.from('shot_links').insert(spinLink(shot, spinOfA))).error).toBeNull()
    const { data, error } = await a.client.from('shot_links').select('shot_id, assignment_slug, spin_id, techniques').eq('shot_id', shot)
    expect(error).toBeNull()
    expect(data).toEqual([{ shot_id: shot, assignment_slug: null, spin_id: spinOfA, techniques: [] }])
  })

  it('one shot carries an assignment link and a spin link together', async () => {
    const shot = await ownShot(a)
    expect((await a.client.from('shot_links').insert([aLink(shot, 'c/framing'), spinLink(shot, spinOfA)])).error).toBeNull()
    expect(await adminLinks(shot)).toHaveLength(2)
  })

  it('two shots link to the same spin, and one shot links to two spins', async () => {
    const [s1, s2] = [await ownShot(a), await ownShot(a)]
    const other = await ownSpin(a)
    expect((await a.client.from('shot_links').insert([spinLink(s1, other), spinLink(s2, other), spinLink(s1, spinOfA)])).error).toBeNull()
    expect(await adminLinks(s1)).toHaveLength(2)
  })

  it('the owner deletes their own spin link and leaves the assignment link', async () => {
    const shot = await ownShot(a)
    await a.client.from('shot_links').insert([aLink(shot, 'c/framing'), spinLink(shot, spinOfA)])
    const { error } = await a.client.from('shot_links').delete().eq('shot_id', shot).eq('spin_id', spinOfA)
    expect(error).toBeNull()
    expect(await adminLinks(shot)).toEqual([{ assignment_slug: 'c/framing', spin_id: null }])
  })

  it('the owner cannot update a link to point at another spin (no update grant)', async () => {
    const shot = await ownShot(a)
    const other = await ownSpin(a)
    await a.client.from('shot_links').insert(spinLink(shot, spinOfA))
    const { error } = await a.client.from('shot_links').update({ spin_id: other }).eq('shot_id', shot)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminLinks(shot)).toEqual([{ assignment_slug: null, spin_id: spinOfA }])
  })
})

describe('shot_links to a spin: exactly one target', () => {
  it('rejects a link with both an assignment and a spin', async () => {
    const shot = await ownShot(a)
    const { error } = await a.client.from('shot_links').insert({ shot_id: shot, assignment_slug: 'c/framing', spin_id: spinOfA })
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminLinks(shot)).toEqual([])
  })

  it('rejects a link with neither an assignment nor a spin', async () => {
    const shot = await ownShot(a)
    const { error } = await a.client.from('shot_links').insert({ shot_id: shot })
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminLinks(shot)).toEqual([])
  })

  it('rejects an explicit null for both targets', async () => {
    const shot = await ownShot(a)
    const { error } = await a.client.from('shot_links').insert({ shot_id: shot, assignment_slug: null, spin_id: null })
    expect(error?.code).toBe(CHECK_VIOLATION)
  })

  it('still rejects a malformed assignment_slug beside a null spin_id (the slug CHECK is untouched)', async () => {
    const shot = await ownShot(a)
    const { error } = await a.client.from('shot_links').insert({ shot_id: shot, assignment_slug: 'no-slash', spin_id: null })
    expect(error?.code).toBe(CHECK_VIOLATION)
  })
})

describe('shot_links to a spin: duplicates', () => {
  it('a second direct insert of the same shot and spin is a unique violation and leaves one link', async () => {
    const shot = await ownShot(a)
    expect((await a.client.from('shot_links').insert(spinLink(shot, spinOfA))).error).toBeNull()
    expect((await a.client.from('shot_links').insert(spinLink(shot, spinOfA))).error?.code).toBe(UNIQUE_VIOLATION)
    expect(await adminLinks(shot)).toHaveLength(1)
  })

  it('still rejects a second link of the same shot to the same assignment (unique replaces the primary key)', async () => {
    const shot = await ownShot(a)
    expect((await a.client.from('shot_links').insert(aLink(shot, 'c/framing'))).error).toBeNull()
    expect((await a.client.from('shot_links').insert(aLink(shot, 'c/framing'))).error?.code).toBe(UNIQUE_VIOLATION)
  })

  it('a spin link and an assignment link on one shot do not collide on the null of the other column', async () => {
    const shot = await ownShot(a)
    const other = await ownSpin(a)
    // Two spin links both have assignment_slug null, two assignment links both have spin_id null.
    const rows = [spinLink(shot, spinOfA), spinLink(shot, other), aLink(shot, 'c/one'), aLink(shot, 'c/two')]
    expect((await a.client.from('shot_links').insert(rows)).error).toBeNull()
    expect(await adminLinks(shot)).toHaveLength(4)
  })
})

describe('shot_links to a spin: another user', () => {
  it("cannot link their shot to the owner's spin, and the owner's spin gains no link", async () => {
    // the owner's own insert (beforeAll) succeeded on the same spin: the denial below is the policy, not the query
    const { error } = await b.client.from('shot_links').insert(spinLink(shotOfB, spinOfA))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminLinks(shotOfB)).toEqual([])
  })

  it("cannot link the owner's shot to their own spin", async () => {
    const { error } = await b.client.from('shot_links').insert(spinLink(shotOfA, spinOfB))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await adminLinks(shotOfA)).map((l) => l.spin_id)).not.toContain(spinOfB)
  })

  it('cannot link their shot to a spin id that does not exist', async () => {
    const { error } = await b.client.from('shot_links').insert(spinLink(shotOfB, crypto.randomUUID()))
    expect(error?.code).toBe(PERMISSION_DENIED) // the policy answers before the foreign key
    expect(await adminLinks(shotOfB)).toEqual([])
  })

  it('links their own shot to their own spin (twin of the denials above)', async () => {
    expect((await b.client.from('shot_links').insert(spinLink(shotOfB, spinOfB))).error).toBeNull()
    expect((await b.client.from('shot_links').select('spin_id').eq('shot_id', shotOfB)).data).toEqual([{ spin_id: spinOfB }])
  })

  it("reads none of the owner's spin links, by spin or by shot", async () => {
    const byOwnerSpin = await a.client.from('shot_links').select('shot_id').eq('spin_id', spinOfA)
    expect(byOwnerSpin.data?.length).toBeGreaterThan(0) // positive twin: the rows exist and the owner sees them
    const bySpin = await b.client.from('shot_links').select('shot_id, spin_id').eq('spin_id', spinOfA)
    expect(bySpin.error).toBeNull()
    expect(bySpin.data).toEqual([])
    const all = await b.client.from('shot_links').select('spin_id')
    expect(all.error).toBeNull()
    expect(all.data?.map((r) => r.spin_id)).not.toContain(spinOfA)
  })

  it("deletes nothing of the owner's spin links", async () => {
    const before = await adminLinks(shotOfA)
    expect(before.some((l) => l.spin_id === spinOfA)).toBe(true)
    await b.client.from('shot_links').delete().eq('spin_id', spinOfA)
    expect(await adminLinks(shotOfA)).toHaveLength(before.length)
  })
})

// DL-0050: since E3 ("shots: everyone reads shared"), a reader of a shared, not hidden Shot reads its shot_links rows
// (including spin_id) through "readers of the shot read", but the spin itself stays owner-only. Accepted exposure: the
// spin_id uuid, never the prompt or any spins column.
describe('shot_links to a spin: a reader of a shared Shot (DL-0050)', () => {
  const link = async (shared: boolean, hide = false) => {
    const shot = await communityShot(a, { slug: `composition/dl0034-${Math.random().toString(36).slice(2, 8)}`, shared })
    const spinId = await ownSpin(a)
    expect((await a.client.from('shot_links').insert(spinLink(shot, spinId))).error).toBeNull()
    if (hide) expect((await admin().from('shots').update({ is_hidden: true }).eq('id', shot)).error).toBeNull()
    return { shot, spinId }
  }
  const spinIdsSeenBy = async (u: TestUser, shot: string) =>
    ((await u.client.from('shot_links').select('spin_id').eq('shot_id', shot).not('spin_id', 'is', null)).data ?? []).map((r) => r.spin_id)

  it('the owner reads the spin and its link on the shared Shot (positive twin)', async () => {
    const { shot, spinId } = await link(true)
    expect(await spinIdsSeenBy(a, shot)).toEqual([spinId])
    expect((await a.client.from('spins').select('id').eq('id', spinId)).data).toEqual([{ id: spinId }])
  })

  it("another user reads the spin_id of a shared Shot's spin link, and still cannot read the spin", async () => {
    const { shot, spinId } = await link(true)
    expect(await spinIdsSeenBy(b, shot)).toEqual([spinId])
    const spinRead = await b.client.from('spins').select('*').eq('id', spinId)
    expect(spinRead.error).toBeNull()
    expect(spinRead.data).toEqual([])
    expect((await b.client.from('spins').select('id').eq('owner_id', a.id)).data?.map((r) => r.id) ?? []).not.toContain(spinId)
  })

  it("another user reads none of a private Shot's spin links", async () => {
    const { shot, spinId } = await link(false)
    expect(await spinIdsSeenBy(a, shot)).toEqual([spinId]) // the link exists
    expect(await spinIdsSeenBy(b, shot)).toEqual([])
    const bySpin = await b.client.from('shot_links').select('shot_id').eq('spin_id', spinId)
    expect(bySpin.data).toEqual([])
  })

  it("another user reads none of a hidden shared Shot's spin links (E3 excludes is_hidden)", async () => {
    const { shot, spinId } = await link(true, true)
    expect(await spinIdsSeenBy(a, shot)).toEqual([spinId]) // the owner still reads it
    expect(await spinIdsSeenBy(b, shot)).toEqual([])
    expect((await b.client.from('shot_links').select('shot_id').eq('spin_id', spinId)).data).toEqual([])
  })

  it('a signed-out client reads no spin link of a shared Shot', async () => {
    const { shot } = await link(true)
    expect((await anon().from('shot_links').select('spin_id').eq('shot_id', shot)).error?.code).toBe(PERMISSION_DENIED)
  })
})

// The spin wall: both with the server's owner filter and RLS-only. B must get no row for A's spin either way.
describe.each([['with the owner filter', true], ['RLS only', false]] as const)('the spin wall query %s', (_n, filtered) => {
  it('returns the owner their shots linked to the spin', async () => {
    const { data, error } = await spinWall(a.client, filtered ? a.id : null, spinOfA)
    expect(error).toBeNull()
    expect(data?.map((s) => s.id)).toContain(shotOfA)
  })

  it("returns another user none of the owner's shots, whichever spin id they ask for", async () => {
    const { data, error } = await spinWall(b.client, filtered ? b.id : null, spinOfA)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('does not return a shot linked only to a different spin of the same owner', async () => {
    const lonely = await ownShot(a)
    const other = await ownSpin(a)
    await a.client.from('shot_links').insert(spinLink(lonely, other))
    const { data } = await spinWall(a.client, filtered ? a.id : null, spinOfA)
    expect(data?.map((s) => s.id)).not.toContain(lonely)
  })
})

describe('shot_links to a spin: anonymous', () => {
  it('cannot select, insert or delete', async () => {
    const c = anon()
    expect((await c.from('shot_links').select('spin_id')).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_links').insert(spinLink(shotOfA, spinOfA))).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_links').delete().eq('spin_id', spinOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect((await adminLinks(shotOfA)).some((l) => l.spin_id === spinOfA)).toBe(true)
  })
})

describe('shot_links to a spin: at most 10 links per shot, both kinds together', () => {
  const slug = (i: number) => `c/link-${i}`
  /** Five assignment links plus five spin links, fresh spins so the unique (shot_id, spin_id) never interferes. */
  async function fullShot(): Promise<{ shot: string; spins: string[] }> {
    const shot = await ownShot(a)
    const spins = await Promise.all([1, 2, 3, 4, 5].map(() => ownSpin(a)))
    const rows = [...[1, 2, 3, 4, 5].map((i) => aLink(shot, slug(i))), ...spins.map((s) => spinLink(shot, s))]
    expect((await a.client.from('shot_links').insert(rows)).error).toBeNull()
    return { shot, spins }
  }

  it('accepts 5 assignment and 5 spin links, then rejects an 11th assignment link', async () => {
    const { shot } = await fullShot()
    const over = await a.client.from('shot_links').insert(aLink(shot, slug(6)))
    expect(over.error?.code).toBe('53400')
    expect(over.error?.message).toMatch(/link/i)
    expect(await adminLinks(shot)).toHaveLength(10)
  })

  it('rejects an 11th link that targets a spin', async () => {
    const { shot } = await fullShot()
    const extra = await ownSpin(a)
    const over = await a.client.from('shot_links').insert(spinLink(shot, extra))
    expect(over.error?.code).toBe('53400')
    expect(await adminLinks(shot)).toHaveLength(10)
  })

  it('rejects a single bulk insert of 6 assignment and 5 spin links as a whole', async () => {
    const shot = await ownShot(a)
    const spins = await Promise.all([1, 2, 3, 4, 5].map(() => ownSpin(a)))
    const rows = [...[1, 2, 3, 4, 5, 6].map((i) => aLink(shot, slug(i))), ...spins.map((s) => spinLink(shot, s))]
    expect((await a.client.from('shot_links').insert(rows)).error?.code).toBe('53400')
    expect(await adminLinks(shot)).toEqual([])
  })

  it('a duplicate spin link at the cap reaches the unique constraint, not the cap', async () => {
    const { shot, spins } = await fullShot()
    const dup = await a.client.from('shot_links').insert(spinLink(shot, spins[0]!))
    expect(dup.error?.code).toBe(UNIQUE_VIOLATION)
  })

  it('a new spin link is not mistaken for an existing assignment link (the pair is compared, not one column)', async () => {
    // With a lone `assignment_slug is not distinct from`, every spin link (null slug) would match any existing spin
    // link and skip the cap. Nine links + one spin link must succeed; a tenth spin link after it must not slip through.
    const shot = await ownShot(a)
    const [s1, s2, s3] = await Promise.all([ownSpin(a), ownSpin(a), ownSpin(a)])
    const nine = [...[1, 2, 3, 4, 5, 6].map((i) => aLink(shot, slug(i))), spinLink(shot, s1), spinLink(shot, s2)]
    expect((await a.client.from('shot_links').insert([...nine, aLink(shot, slug(7))])).error).toBeNull() // 9 links
    expect((await a.client.from('shot_links').insert(spinLink(shot, s3))).error).toBeNull() // 10th
    const extra = await ownSpin(a)
    expect((await a.client.from('shot_links').insert(spinLink(shot, extra))).error?.code).toBe('53400') // 11th
    expect(await adminLinks(shot)).toHaveLength(10)
  })
})

describe('shot_links to a spin: cascades', () => {
  it('deleting the spin removes its links and leaves the shot and its other links', async () => {
    const shot = await ownShot(a)
    const doomed = await ownSpin(a)
    await a.client.from('shot_links').insert([aLink(shot, 'c/framing'), spinLink(shot, doomed)])
    expect(await adminLinks(shot)).toHaveLength(2)
    // Spins have no delete policy or grant: arranged with the service role.
    expect((await admin().from('spins').delete().eq('id', doomed)).error).toBeNull()
    expect(await adminLinks(shot)).toEqual([{ assignment_slug: 'c/framing', spin_id: null }])
    const { data } = await a.client.from('shots').select('id').eq('id', shot)
    expect(data).toEqual([{ id: shot }])
  })

  it('deleting the shot removes its spin links and leaves the spin', async () => {
    const shot = await ownShot(a)
    const kept = await ownSpin(a)
    await a.client.from('shot_links').insert(spinLink(shot, kept))
    expect((await a.client.from('shots').delete().eq('id', shot)).error).toBeNull()
    expect(await adminLinks(shot)).toEqual([])
    expect((await a.client.from('spins').select('id').eq('id', kept)).data).toEqual([{ id: kept }])
  })
})
