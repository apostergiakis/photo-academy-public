import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { shotKeys } from '@/domains/shots/domain/keys'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { ownShot } from './shots-fixtures'

// E1 review round 1 (security MEDIUM), updated for E3 (Everyone read, ADR 0032): privacy proof at the RLS level, through the REAL server functions. The only fake
// is the seam: `createClient` returns the signed-in user's anon-key client (as the app's cookie client would), and
// the R2 signer is a recorder, so a signed URL can only come from a row RLS returned. These are regression guards: they
// pass today. Each pairs the owner's positive twin on the same Shot with the other user's denial.
// admin() only arranges (marks a Shot hidden); it never asserts access.
const seam = vi.hoisted(() => ({ client: null as SupabaseClient | null, signed: [] as string[] }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => seam.client }))
vi.mock('@/domains/shots/server/r2', () => ({
  signGet: async (key: string) => (seam.signed.push(key), `https://r2.test/get/${key}?sig=x`),
}))

const { shotImageUrls } = await import('@/domains/shots/server/shot-urls')
const { shotDetail } = await import('@/domains/shots/server/walls')

let a: TestUser
let b: TestUser
let shared: string
let hiddenShared: string
let priv: string

const as = (c: SupabaseClient) => void (seam.client = c)

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  shared = await ownShot(a)
  hiddenShared = await ownShot(a)
  priv = await ownShot(a) // stays private
  expect((await a.client.from('shot_links').insert({ shot_id: priv, assignment_slug: 'c/framing', techniques: [] })).error).toBeNull()
  for (const id of [shared, hiddenShared]) {
    expect((await a.client.from('shots').update({ is_shared: true }).eq('id', id).select('id')).data).toEqual([{ id }])
    expect((await a.client.from('shot_links').insert({ shot_id: id, assignment_slug: 'c/framing', techniques: [] })).error).toBeNull()
  }
  expect((await admin().from('shots').update({ is_hidden: true }).eq('id', hiddenShared)).error).toBeNull() // arrange: a report hid it
})

beforeEach(() => {
  seam.signed = []
})

describe('shotImageUrls (the select that gates every signed URL)', () => {
  it('signs the full and thumb keys of a shared Shot for its owner', async () => {
    as(a.client)
    const urls = await shotImageUrls([shared])
    const keys = shotKeys(a.id, shared)
    expect(urls.get(shared)).toEqual({ full: expect.stringContaining(keys.full), thumb: expect.stringContaining(keys.thumb) })
    expect(seam.signed.sort()).toEqual([keys.full, keys.thumb].sort())
  })

  it('signs a shared, not-hidden Shot for another signed-in user (E3 Everyone)', async () => {
    as(b.client)
    const urls = await shotImageUrls([shared])
    const keys = shotKeys(a.id, shared)
    expect(urls.get(shared)).toEqual({ full: expect.stringContaining(keys.full), thumb: expect.stringContaining(keys.thumb) })
    expect(seam.signed.sort()).toEqual([keys.full, keys.thumb].sort())
  })

  it('returns no URL for another user and signs nothing, for a private Shot and a shared-but-hidden one', async () => {
    as(b.client)
    const urls = await shotImageUrls([priv, hiddenShared])
    expect([...urls.keys()]).toEqual([])
    expect(seam.signed).toEqual([])
  })

  it('signs the private Shot for its owner (positive twin of the private denial)', async () => {
    as(a.client)
    expect([...(await shotImageUrls([priv])).keys()]).toEqual([priv])
  })

  it('still signs for the owner a shared Shot that a report hid (positive twin of the hidden denial)', async () => {
    as(a.client)
    expect([...(await shotImageUrls([hiddenShared])).keys()]).toEqual([hiddenShared])
  })

  it('refuses a signed-out caller: the select errors, so it throws and signs nothing', async () => {
    as(anon())
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(shotImageUrls([shared])).rejects.toThrow()
    expect(seam.signed).toEqual([])
  })
})

describe('shotDetail (the select that gates the lightbox and EXIF)', () => {
  it('returns the shared Shot to its owner with the flags, links and a signed URL', async () => {
    as(a.client)
    const detail = await shotDetail(shared)
    expect(detail).toMatchObject({ id: shared, is_shared: true, is_hidden: false, links: [{ assignmentSlug: 'c/framing', techniques: [] }] })
    expect(detail?.fullUrl).toContain(shotKeys(a.id, shared).full)
  })

  it('returns a shared, not-hidden Shot to another signed-in user with a signed URL (E3 Everyone)', async () => {
    as(b.client)
    const detail = await shotDetail(shared)
    expect(detail).toMatchObject({ id: shared, is_shared: true, is_hidden: false })
    expect(detail?.fullUrl).toContain(shotKeys(a.id, shared).full)
  })

  it('returns null for another user, with no EXIF, no links and no signed URL, for a private Shot and a hidden one', async () => {
    as(b.client)
    expect(await shotDetail(priv)).toBeNull()
    expect(await shotDetail(hiddenShared)).toBeNull()
    expect(seam.signed).toEqual([])
  })

  it('returns the private Shot to its owner (positive twin of the private denial)', async () => {
    as(a.client)
    expect(await shotDetail(priv)).toMatchObject({ id: priv, is_shared: false, is_hidden: false })
  })

  it('returns the hidden Shot to its owner with is_hidden true (positive twin)', async () => {
    as(a.client)
    expect(await shotDetail(hiddenShared)).toMatchObject({ id: hiddenShared, is_shared: true, is_hidden: true })
  })

  it('refuses a signed-out caller (throws on the permission error) and signs nothing', async () => {
    as(anon())
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(shotDetail(shared)).rejects.toThrow()
    expect(seam.signed).toEqual([])
  })
})
