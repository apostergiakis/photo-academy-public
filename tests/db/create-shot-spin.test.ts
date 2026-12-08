import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { spin } from './challenges-fixtures'
import { CHECK_VIOLATION, createShotArgs, grantUpload, PERMISSION_DENIED } from './shots-fixtures'

// S5: create_shot keeps its 10-argument signature; p_links elements are { assignment_slug, techniques } or { spin_id },
// exactly what confirmUpload builds (src/domains/shots/server/uploads.ts; pinned from the other side by
// tests/unit/shots/confirm-links.test.ts). A spin_id that is not the caller's spin raises errcode SP001, and a foreign
// spin and a not-yet-synced one are indistinguishable. Red first: before the migration the spin element has no
// assignment_slug, so the insert fails on the NOT NULL column (23502) instead of creating a spin link, and SP001 never
// appears (the policy answers 42501 or nothing runs). admin() arranges and reads back; it never asserts access.

const SPIN_UNSYNCED = 'SP001'

let a: TestUser
let b: TestUser
let spinOfA: string
let spinOfB: string

type LinkRow = { assignment_slug: string | null; spin_id: string | null; techniques: string[] }
const adminShots = async (id: string) => (await admin().from('shots').select('id, owner_id').eq('id', id)).data ?? []
const adminLinks = async (id: string): Promise<LinkRow[]> =>
  ((await admin().from('shot_links').select('assignment_slug, spin_id, techniques').eq('shot_id', id)).data ?? []) as LinkRow[]
const bySlugThenSpin = (x: LinkRow, y: LinkRow) => `${x.assignment_slug ?? ''}|${x.spin_id ?? ''}`.localeCompare(`${y.assignment_slug ?? ''}|${y.spin_id ?? ''}`)

async function ownSpin(u: TestUser): Promise<string> {
  const row = spin(u)
  expect((await u.client.from('spins').insert(row)).error).toBeNull()
  return row.id
}

const assignmentEl = (slug: string, techniques: string[] = []) => ({ assignment_slug: slug, techniques })
const spinEl = (id: string) => ({ spin_id: id })

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  ;[spinOfA, spinOfB] = await Promise.all([ownSpin(a), ownSpin(b)])
})

describe('create_shot with a spin link', () => {
  it('creates the shot and a link to the caller\'s own spin from { spin_id }', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: [spinEl(spinOfA)] }))
    expect(error).toBeNull()
    expect(await adminShots(id)).toEqual([{ id, owner_id: a.id }])
    expect(await adminLinks(id)).toEqual([{ assignment_slug: null, spin_id: spinOfA, techniques: [] }])
  })

  it('a mixed payload creates the assignment links with their Techniques and the spin link in one call', async () => {
    const id = await grantUpload(a)
    const links = [assignmentEl('c/light-and-shadow', ['c/side-light']), spinEl(spinOfA), assignmentEl('c/framing')]
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_links: links }))).error).toBeNull()
    expect((await adminLinks(id)).sort(bySlugThenSpin)).toEqual([
      { assignment_slug: null, spin_id: spinOfA, techniques: [] },
      { assignment_slug: 'c/framing', spin_id: null, techniques: [] },
      { assignment_slug: 'c/light-and-shadow', spin_id: null, techniques: ['c/side-light'] },
    ])
  })

  it('links one shot to two spins', async () => {
    const id = await grantUpload(a)
    const second = await ownSpin(a)
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_links: [spinEl(spinOfA), spinEl(second)] }))).error).toBeNull()
    expect((await adminLinks(id)).map((l) => l.spin_id).sort()).toEqual([spinOfA, second].sort())
  })

  it('an assignment-only payload still works (the pre-S5 shape)', async () => {
    const id = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(id))).error).toBeNull() // fixture default: two assignment links
    expect((await adminLinks(id)).sort(bySlugThenSpin)).toEqual([
      { assignment_slug: 'c/framing', spin_id: null, techniques: [] },
      { assignment_slug: 'c/light-and-shadow', spin_id: null, techniques: ['c/side-light'] },
    ])
  })

  it('a retry with the same id and the same mixed payload is a no-op: one shot, one set of links', async () => {
    const id = await grantUpload(a)
    const args = createShotArgs(id, { p_links: [assignmentEl('c/framing'), spinEl(spinOfA)] })
    expect((await a.client.rpc('create_shot', args)).error).toBeNull()
    expect((await a.client.rpc('create_shot', args)).error).toBeNull()
    expect(await adminShots(id)).toHaveLength(1)
    expect(await adminLinks(id)).toHaveLength(2)
  })

  it('a retry at the 10-link cap with spin links in the payload still succeeds', async () => {
    const id = await grantUpload(a)
    const spins = await Promise.all([1, 2, 3, 4, 5].map(() => ownSpin(a)))
    const links = [...[1, 2, 3, 4, 5].map((i) => assignmentEl(`c/link-${i}`)), ...spins.map(spinEl)]
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_links: links }))).error).toBeNull()
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_links: links }))).error).toBeNull()
    expect(await adminLinks(id)).toHaveLength(10)
  })

  it('11 links across both kinds fail atomically: no shot, no links', async () => {
    const id = await grantUpload(a)
    const spins = await Promise.all([1, 2, 3, 4, 5].map(() => ownSpin(a)))
    const links = [...[1, 2, 3, 4, 5, 6].map((i) => assignmentEl(`c/link-${i}`)), ...spins.map(spinEl)]
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: links }))
    expect(error?.code).toBe('53400')
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
  })

  it('a duplicated spin id inside one payload leaves one link', async () => {
    const id = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_links: [spinEl(spinOfA), spinEl(spinOfA)] }))).error).toBeNull()
    expect(await adminLinks(id)).toHaveLength(1)
  })
})

describe('create_shot: a spin that is not the caller\'s or not synced yet (SP001)', () => {
  it('a random, not-yet-synced spin id raises SP001 and creates no shot and no links', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: [spinEl(crypto.randomUUID())] }))
    expect(error?.code).toBe(SPIN_UNSYNCED)
    // One transaction: the shot insert that preceded the check rolls back with it, so the retry starts clean.
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
  })

  it("another user's spin raises SP001, with the same message as an unsynced one (no oracle), and creates nothing", async () => {
    const idForeign = await grantUpload(a)
    const idUnsynced = await grantUpload(a)
    const foreign = await a.client.rpc('create_shot', createShotArgs(idForeign, { p_links: [spinEl(spinOfB)] }))
    const unsynced = await a.client.rpc('create_shot', createShotArgs(idUnsynced, { p_links: [spinEl(crypto.randomUUID())] }))
    expect(foreign.error?.code).toBe(SPIN_UNSYNCED)
    expect(unsynced.error?.code).toBe(SPIN_UNSYNCED)
    expect(foreign.error?.message).toBe(unsynced.error?.message)
    expect(foreign.error?.message).not.toContain(spinOfB)
    expect(await adminShots(idForeign)).toEqual([])
    expect(await adminLinks(idForeign)).toEqual([])
    // the owner of that spin can use it: the denial was ownership, not a broken call
    const idOwn = await grantUpload(b)
    expect((await b.client.rpc('create_shot', createShotArgs(idOwn, { p_links: [spinEl(spinOfB)] }))).error).toBeNull()
  })

  it('one bad spin among good links aborts the whole call: the valid assignment and spin links are not created either', async () => {
    const id = await grantUpload(a)
    const links = [assignmentEl('c/framing'), spinEl(spinOfA), spinEl(crypto.randomUUID())]
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: links }))
    expect(error?.code).toBe(SPIN_UNSYNCED)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
  })

  it('succeeds on the retry once the spin has synced (the 503 path of confirm)', async () => {
    const id = await grantUpload(a)
    const later = spin(a)
    const args = createShotArgs(id, { p_links: [spinEl(later.id)] })
    expect((await a.client.rpc('create_shot', args)).error?.code).toBe(SPIN_UNSYNCED)
    expect((await a.client.from('spins').insert(later)).error).toBeNull()
    expect((await a.client.rpc('create_shot', args)).error).toBeNull()
    expect(await adminLinks(id)).toEqual([{ assignment_slug: null, spin_id: later.id, techniques: [] }])
  })

  it("a retry by another user cannot attach their spin to the owner's existing shot", async () => {
    const id = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_links: [assignmentEl('c/framing')] }))).error).toBeNull()
    const { error } = await b.client.rpc('create_shot', createShotArgs(id, { p_links: [spinEl(spinOfB)] }))
    expect(error).not.toBeNull() // the grant gate (42501) or the spin check; never success
    expect((await adminLinks(id)).map((l) => l.spin_id)).toEqual([null])
  })
})

describe('create_shot: malformed link elements', () => {
  it('an element with both an assignment_slug and a spin_id fails the one-target CHECK and creates nothing', async () => {
    const id = await grantUpload(a)
    const both = { assignment_slug: 'c/framing', techniques: [], spin_id: spinOfA }
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: [both] }))
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
  })

  it('an element with neither key fails the one-target CHECK and creates nothing', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: [{}] }))
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminShots(id)).toEqual([])
  })

  it('a spin_id that is not a uuid is an error and creates nothing', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: [{ spin_id: 'not-a-uuid' }] }))
    expect(error).not.toBeNull()
    expect(await adminShots(id)).toEqual([])
  })
})

describe('create_shot: access is unchanged', () => {
  it('still fails for an id with no grant of the caller (42501), spin payload or not', async () => {
    const id = crypto.randomUUID()
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: [spinEl(spinOfA)] }))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminShots(id)).toEqual([])
  })

  it('an anonymous client cannot call it with a spin payload', async () => {
    const { error } = await anon().rpc('create_shot', createShotArgs(crypto.randomUUID(), { p_links: [spinEl(spinOfA)] }))
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('is not ambiguous between overloads (the 10-argument signature was replaced, not added beside)', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: [spinEl(spinOfA)] }))
    expect(error?.code).not.toBe('PGRST203')
  })
})
