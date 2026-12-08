import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, createShotArgs, grantUpload, PERMISSION_DENIED } from './shots-fixtures'

// public.create_shot is SECURITY INVOKER: RLS and the grant gate apply to the caller. Red first: before the migration
// PostgREST answers PGRST202 (function not in schema cache) and every test fails.
// Contract: create_shot(p_id uuid, p_device_type text, p_taken_at timestamptz, p_aperture numeric, p_shutter text,
//   p_iso int, p_focal_mm numeric, p_lens text, p_is_shared boolean default false, p_links jsonb default '[]') returns void;
//   owner = auth.uid(). (E1 added p_is_shared; see the p_is_shared block below.)
// admin() reads state back after denials and counts rows for the cascade; it never asserts access.

let a: TestUser
let b: TestUser

const adminShots = async (id: string) => (await admin().from('shots').select('id, owner_id, device_type, iso').eq('id', id)).data ?? []
const adminLinks = async (id: string) => (await admin().from('shot_links').select('assignment_slug').eq('shot_id', id)).data ?? []

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
})

describe('create_shot', () => {
  it('creates the shot owned by the caller and its links in one call', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id))
    expect(error).toBeNull()
    expect(await adminShots(id)).toEqual([{ id, owner_id: a.id, device_type: 'camera', iso: 200 }])
    const links = await a.client.from('shot_links').select('assignment_slug, techniques').eq('shot_id', id).order('assignment_slug')
    expect(links.data).toEqual([
      { assignment_slug: 'c/framing', techniques: [] },
      { assignment_slug: 'c/light-and-shadow', techniques: ['c/side-light'] },
    ])
  })

  it('creates a shot with no links and only the required fields', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_taken_at: null, p_aperture: null, p_shutter: null, p_iso: null, p_focal_mm: null, p_lens: null, p_links: [] }))
    expect(error).toBeNull()
    expect(await adminShots(id)).toHaveLength(1)
    expect(await adminLinks(id)).toEqual([])
  })

  it('called twice with the same id leaves one shot and one set of links', async () => {
    const id = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(id))).error).toBeNull()
    expect((await a.client.rpc('create_shot', createShotArgs(id))).error).toBeNull()
    expect(await adminShots(id)).toHaveLength(1)
    expect(await adminLinks(id)).toHaveLength(2)
  })

  it('fails for an id with no grant of the caller and creates nothing', async () => {
    const id = crypto.randomUUID()
    const { error } = await a.client.rpc('create_shot', createShotArgs(id))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
  })

  it("another user cannot create a shot with a grant they do not own", async () => {
    const id = await grantUpload(a)
    const { error } = await b.client.rpc('create_shot', createShotArgs(id))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
    // the owner's grant still works: the denial was the gate, not a broken call
    expect((await a.client.rpc('create_shot', createShotArgs(id))).error).toBeNull()
    expect((await adminShots(id))[0]?.owner_id).toBe(a.id)
  })

  it("a retry by another user cannot touch or add links to the owner's existing shot", async () => {
    const id = await grantUpload(a)
    await a.client.rpc('create_shot', createShotArgs(id))
    const { error } = await b.client.rpc('create_shot', createShotArgs(id, { p_links: [{ assignment_slug: 'c/intruder', techniques: [] }] }))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await adminLinks(id)).map((l) => l.assignment_slug)).not.toContain('c/intruder')
  })

  it('an anonymous client cannot call it', async () => {
    const { error } = await anon().rpc('create_shot', createShotArgs(crypto.randomUUID()))
    expect(error?.code).toBe(PERMISSION_DENIED) // execute revoked from anon
  })

  it('takes no owner parameter: the owner always comes from the session', async () => {
    const id = await grantUpload(b)
    const { error } = await b.client.rpc('create_shot', { ...createShotArgs(id), p_owner_id: a.id })
    expect(error).not.toBeNull() // no such signature
    expect(await adminShots(id)).toEqual([])
  })

  it('is atomic: an invalid device_type creates neither shot nor links', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_device_type: 'hacker' }))
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
  })

  it('is atomic: a link with six Techniques rolls the shot back', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: [{ assignment_slug: 'c/x', techniques: ['c/1', 'c/2', 'c/3', 'c/4', 'c/5', 'c/6'] }] }))
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminShots(id)).toEqual([])
  })
})

// RED until the bounds migration: at most 10 links per shot (53400, /link/i), atomic with the shot.
describe('create_shot: links per shot', () => {
  const links = (n: number) => Array.from({ length: n }, (_, i) => ({ assignment_slug: `c/link-${i + 1}`, techniques: [] }))

  it('fails atomically with 11 links: no shot and no links', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_links: links(11) }))
    expect(error?.code).toBe('53400')
    expect(error?.message).toMatch(/link/i)
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
  })

  it('accepts 10 links, and an idempotent retry with the same 10 still succeeds', async () => {
    const id = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_links: links(10) }))).error).toBeNull()
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_links: links(10) }))).error).toBeNull()
    expect(await adminShots(id)).toHaveLength(1)
    expect(await adminLinks(id)).toHaveLength(10)
  })
})

// E1 (red until `shots_sharing`): create_shot gains `p_is_shared boolean default false` before p_links; the 9-argument
// overload is dropped, so a call without p_is_shared resolves to exactly one function (an extra overload would answer
// PGRST203 "could not choose the best candidate").
describe('create_shot: p_is_shared', () => {
  const sharedOf = async (id: string) => {
    const { data, error } = await admin().from('shots').select('is_shared, is_hidden').eq('id', id).single()
    expect(error).toBeNull()
    return data
  }

  it('without p_is_shared stores a private Shot, and the call is not ambiguous between overloads', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id))
    expect(error?.code).not.toBe('PGRST203')
    expect(error).toBeNull()
    expect(await sharedOf(id)).toEqual({ is_shared: false, is_hidden: false })
  })

  it('with p_is_shared false stores a private Shot', async () => {
    const id = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_is_shared: false }))).error).toBeNull()
    expect(await sharedOf(id)).toEqual({ is_shared: false, is_hidden: false })
  })

  it('with p_is_shared true stores a shared Shot that is not hidden, with its links', async () => {
    const id = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(id, { p_is_shared: true }))).error).toBeNull()
    expect(await sharedOf(id)).toEqual({ is_shared: true, is_hidden: false })
    expect(await adminLinks(id)).toHaveLength(2)
  })

  it('a retry with the same id is idempotent and the first is_shared value wins, in both directions', async () => {
    const first = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(first, { p_is_shared: true }))).error).toBeNull()
    expect((await a.client.rpc('create_shot', createShotArgs(first, { p_is_shared: false }))).error).toBeNull()
    expect(await sharedOf(first)).toEqual({ is_shared: true, is_hidden: false })
    expect(await adminShots(first)).toHaveLength(1)

    const second = await grantUpload(a)
    expect((await a.client.rpc('create_shot', createShotArgs(second, { p_is_shared: false }))).error).toBeNull()
    expect((await a.client.rpc('create_shot', createShotArgs(second, { p_is_shared: true }))).error).toBeNull()
    expect(await sharedOf(second)).toEqual({ is_shared: false, is_hidden: false })
  })

  it('rejects a non-boolean p_is_shared and creates nothing', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_is_shared: 'maybe' }))
    expect(error).not.toBeNull()
    expect(await adminShots(id)).toEqual([])
  })

  it('takes no p_is_hidden: a Shot cannot be created hidden', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.rpc('create_shot', createShotArgs(id, { p_is_shared: true, p_is_hidden: true }))
    expect(error).not.toBeNull() // no such signature
    expect(await adminShots(id)).toEqual([])
  })

  it('another user cannot create a shared Shot under the owner\'s grant', async () => {
    const id = await grantUpload(a)
    expect((await b.client.rpc('create_shot', createShotArgs(id, { p_is_shared: true }))).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminShots(id)).toEqual([])
  })

  it('an anonymous client cannot call the new signature', async () => {
    const { error } = await anon().rpc('create_shot', createShotArgs(crypto.randomUUID(), { p_is_shared: true }))
    expect(error?.code).toBe(PERMISSION_DENIED) // execute re-revoked from anon on the recreated function
  })
})

describe('cascades', () => {
  it('deleting a shot removes its links', async () => {
    const id = await grantUpload(a)
    await a.client.rpc('create_shot', createShotArgs(id))
    expect(await adminLinks(id)).toHaveLength(2)
    expect((await a.client.from('shots').delete().eq('id', id)).error).toBeNull()
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
  })

  it('deleting a user removes their shots, links and grants', async () => {
    // Arranged and read back with admin(): after the user is gone no client can sign in to observe the absence.
    const u = await makeUser()
    const id = await grantUpload(u)
    const orphanGrant = await grantUpload(u)
    expect((await u.client.rpc('create_shot', createShotArgs(id))).error).toBeNull()
    expect(await adminShots(id)).toHaveLength(1)
    const del = await admin().auth.admin.deleteUser(u.id)
    expect(del.error).toBeNull()
    expect(await adminShots(id)).toEqual([])
    expect(await adminLinks(id)).toEqual([])
    const grants = await admin().from('upload_grants').select('shot_id').in('shot_id', [id, orphanGrant])
    expect(grants.data).toEqual([])
  })
})
