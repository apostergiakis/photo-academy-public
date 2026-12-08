import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, ownShot, PERMISSION_DENIED, UNIQUE_VIOLATION } from './shots-fixtures'

// Red first: before the migration PostgREST answers PGRST205 and every test fails.
// admin() reads state back after a denial and counts rows for the cascade; it never asserts access.

let a: TestUser
let b: TestUser
let shotOfA: string
let shotOfB: string

const link = (shot_id: string, assignment_slug: string, techniques: (string | null)[] = []) => ({ shot_id, assignment_slug, techniques })
// Shared by the assignment_slug and techniques cases: both CHECKs use the same slug rule.
const MALFORMED = [
  'leading-lines', '/leading-lines', 'composition/', 'composition//leading-lines', 'a/b/c', 'Composition/leading-lines',
  'composition/leading_lines', 'composition/-a', 'a--b/c', 'composition/a--b', 'a-/b', 'composition/a-', 'composition/leading lines', '../x', '', `a/${'b'.repeat(98)}x`,
]
const WELL_FORMED = ['composition/leading-lines', 'a/b', `a/${'b'.repeat(98)}`]
const adminLinks = async (shotId: string) => (await admin().from('shot_links').select('assignment_slug').eq('shot_id', shotId)).data ?? []

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  shotOfA = await ownShot(a)
  shotOfB = await ownShot(b)
})

describe('shot_links: owner', () => {
  it('the owner links their shot to an Assignment with Techniques and reads it back', async () => {
    const ins = await a.client.from('shot_links').insert(link(shotOfA, 'c/light-and-shadow', ['c/side-light', 'c/backlight']))
    expect(ins.error).toBeNull()
    const { data, error } = await a.client.from('shot_links').select('shot_id, assignment_slug, techniques').eq('shot_id', shotOfA)
    expect(error).toBeNull()
    expect(data).toEqual([link(shotOfA, 'c/light-and-shadow', ['c/side-light', 'c/backlight'])])
  })

  it('techniques default to an empty array', async () => {
    const { error } = await a.client.from('shot_links').insert({ shot_id: shotOfA, assignment_slug: 'c/framing' })
    expect(error).toBeNull()
    const { data } = await a.client.from('shot_links').select('techniques').eq('shot_id', shotOfA).eq('assignment_slug', 'c/framing')
    expect(data).toEqual([{ techniques: [] }])
  })

  it('accepts five Techniques and rejects six', async () => {
    const five = await a.client.from('shot_links').insert(link(shotOfA, 'c/five', ['c/a', 'c/b', 'c/c', 'c/d', 'c/e']))
    expect(five.error).toBeNull()
    const six = await a.client.from('shot_links').insert(link(shotOfA, 'c/six', ['c/a', 'c/b', 'c/c', 'c/d', 'c/e', 'c/f']))
    expect(six.error?.code).toBe(CHECK_VIOLATION)
    expect((await adminLinks(shotOfA)).map((r) => r.assignment_slug)).not.toContain('c/six')
  })

  // RED until widen_shot_link_slugs: the catalog's `course/stem` shape (^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$,
  // <= 100 chars). A bare stem is no longer a slug.
  it.each(MALFORMED)('the CHECK rejects the malformed assignment_slug %j', async (slug) => {
    const { error } = await a.client.from('shot_links').insert(link(shotOfA, slug))
    expect(error?.code).toBe(CHECK_VIOLATION)
  })

  it.each(WELL_FORMED)('the CHECK accepts the assignment_slug %j', async (slug) => {
    const { error } = await a.client.from('shot_links').insert(link(shotOfA, slug))
    expect(error).toBeNull()
  })

  // content/courses/01-composition: the Neighbourhood capstone, tagged with the Leading lines lesson (L6's criterion).
  it('links a real catalog assignment with a real lesson as its Technique', async () => {
    const shot = await ownShot(a)
    const ins = await a.client.from('shot_links').insert(link(shot, 'composition/neighbourhood', ['composition/leading-lines']))
    expect(ins.error).toBeNull()
    const { data } = await a.client.from('shot_links').select('assignment_slug, techniques').eq('shot_id', shot)
    expect(data).toEqual([{ assignment_slug: 'composition/neighbourhood', techniques: ['composition/leading-lines'] }])
  })

  it('rejects a second link of the same shot to the same Assignment', async () => {
    const { error } = await a.client.from('shot_links').insert(link(shotOfA, 'c/light-and-shadow'))
    expect(error?.code).toBe(UNIQUE_VIOLATION)
  })

  it('rejects a link to a shot that does not exist', async () => {
    const { error } = await a.client.from('shot_links').insert(link(crypto.randomUUID(), 'c/framing'))
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('the owner deletes their own link', async () => {
    await a.client.from('shot_links').insert(link(shotOfA, 'c/to-delete'))
    const { error } = await a.client.from('shot_links').delete().eq('shot_id', shotOfA).eq('assignment_slug', 'c/to-delete')
    expect(error).toBeNull()
    expect((await adminLinks(shotOfA)).map((r) => r.assignment_slug)).not.toContain('c/to-delete')
  })
})

describe('shot_links: another user', () => {
  it("reads none of the owner's links", async () => {
    const byShot = await b.client.from('shot_links').select('assignment_slug').eq('shot_id', shotOfA)
    expect(byShot.error).toBeNull()
    expect(byShot.data).toEqual([])
    const all = await b.client.from('shot_links').select('shot_id')
    expect(all.data?.map((r) => r.shot_id)).not.toContain(shotOfA)
  })

  it("cannot link to the owner's shot", async () => {
    const { error } = await b.client.from('shot_links').insert(link(shotOfA, 'c/intruder'))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await adminLinks(shotOfA)).map((r) => r.assignment_slug)).not.toContain('c/intruder')
  })

  it("deletes nothing of the owner's links", async () => {
    const before = await adminLinks(shotOfA)
    expect(before.length).toBeGreaterThan(0)
    await b.client.from('shot_links').delete().eq('shot_id', shotOfA)
    expect(await adminLinks(shotOfA)).toHaveLength(before.length)
  })

  it('still links their own shot (the denial is the policy, not the query)', async () => {
    expect((await b.client.from('shot_links').insert(link(shotOfB, 'c/light-and-shadow'))).error).toBeNull()
    expect((await b.client.from('shot_links').select('shot_id').eq('shot_id', shotOfB)).data).toHaveLength(1)
  })
})

describe('shot_links: update (nobody)', () => {
  it.each([['owner'], ['other user']])('the %s cannot update a link', async (who) => {
    const u = who === 'owner' ? a : b
    const { error } = await u.client.from('shot_links').update({ techniques: ['c/hacked'] }).eq('shot_id', shotOfA).eq('assignment_slug', 'c/light-and-shadow')
    expect(error?.code).toBe(PERMISSION_DENIED)
    const { data } = await admin().from('shot_links').select('techniques').eq('shot_id', shotOfA).eq('assignment_slug', 'c/light-and-shadow').single()
    expect(data?.techniques).toEqual(['c/side-light', 'c/backlight'])
  })

  it('cannot move a link to another shot', async () => {
    const { error } = await a.client.from('shot_links').update({ shot_id: shotOfB }).eq('shot_id', shotOfA).eq('assignment_slug', 'c/framing')
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('shot_links: anonymous', () => {
  it('cannot select, insert, update or delete', async () => {
    const c = anon()
    expect((await c.from('shot_links').select('shot_id')).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_links').insert(link(shotOfA, 'c/anon'))).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_links').update({ techniques: [] }).eq('shot_id', shotOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_links').delete().eq('shot_id', shotOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect((await adminLinks(shotOfA)).length).toBeGreaterThan(0)
  })
})

describe('shot_links: cascade', () => {
  it('deleting a shot removes its links', async () => {
    const id = await ownShot(a)
    await a.client.from('shot_links').insert([link(id, 'c/one'), link(id, 'c/two')])
    expect(await adminLinks(id)).toHaveLength(2)
    expect((await a.client.from('shots').delete().eq('id', id)).error).toBeNull()
    expect(await adminLinks(id)).toEqual([])
  })
})

// Contract: each element of techniques is a `course/stem` slug of <= 100 chars (CHECK, 23514); at most 10 links per
// shot (before-insert trigger, errcode 53400, message matching /link/i), counting the shot's existing links and the
// earlier rows of the same statement, and skipping a (shot_id, assignment_slug) that already exists so an idempotent
// create_shot retry at 10 links still works (on conflict do nothing runs after the trigger).
describe('shot_links: techniques element bounds', () => {
  it.each([...MALFORMED.map((t) => [JSON.stringify(t), t]), ['of 1 MB', `a/${'b'.repeat(1_000_000)}`]])('the CHECK rejects the technique %s', async (_n, tech) => {
    const shot = await ownShot(a)
    const { error } = await a.client.from('shot_links').insert(link(shot, 'c/x', ['c/rule-of-thirds', tech]))
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminLinks(shot)).toEqual([])
  })

  // Characterisation: bool_and ignores NULLs, so only the `t is not null` term in private.valid_techniques rejects these.
  it.each([['a NULL element beside a valid one', ['c/rule-of-thirds', null]], ['an all-NULL array', [null]]])(
    'the CHECK rejects %s',
    async (_n, techniques) => {
      const shot = await ownShot(a)
      const { error } = await a.client.from('shot_links').insert(link(shot, 'c/x', techniques))
      expect(error?.code).toBe(CHECK_VIOLATION)
      expect(await adminLinks(shot)).toEqual([])
    },
  )

  it('accepts each well-formed technique, and 5 at once', async () => {
    const shot = await ownShot(a)
    expect((await a.client.from('shot_links').insert(WELL_FORMED.map((t, i) => link(shot, `c/ok-${i}`, [t])))).error).toBeNull()
    expect((await a.client.from('shot_links').insert(link(shot, 'c/five', ['c/a', 'c/b-c', 'c/d1', 'c/e', 'c/f']))).error).toBeNull()
  })
})

describe('shot_links: at most 10 links per shot', () => {
  const slugs = (n: number) => Array.from({ length: n }, (_, i) => `c/link-${i + 1}`)
  const insertLinks = (shot: string, n: number) => a.client.from('shot_links').insert(slugs(n).map((s) => link(shot, s)))

  it('accepts 10 links and rejects the 11th', async () => {
    const shot = await ownShot(a)
    expect((await insertLinks(shot, 10)).error).toBeNull()
    const over = await a.client.from('shot_links').insert(link(shot, 'c/link-11'))
    expect(over.error?.code).toBe('53400')
    expect(over.error?.message).toMatch(/link/i)
    expect(await adminLinks(shot)).toHaveLength(10)
  })

  it('rejects a single bulk insert of 11 links as a whole', async () => {
    const shot = await ownShot(a)
    const { error } = await insertLinks(shot, 11)
    expect(error?.code).toBe('53400')
    expect(await adminLinks(shot)).toEqual([])
  })

  it("another shot is unaffected by a full shot", async () => {
    const full = await ownShot(a)
    await insertLinks(full, 10)
    const other = await ownShot(a)
    expect((await insertLinks(other, 10)).error).toBeNull()
  })
})
