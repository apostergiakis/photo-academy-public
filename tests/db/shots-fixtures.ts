import { expect } from 'vitest'
import type { TestUser } from './helpers'

export const PERMISSION_DENIED = '42501'
export const CHECK_VIOLATION = '23514'
/** numeric field overflow, from numeric(p,s) columns. */
export const NUMERIC_OVERFLOW = '22003'
export const UNIQUE_VIOLATION = '23505'
/** SQLSTATE the shot-quota trigger must raise (configuration_limit_exceeded). */
export const QUOTA_EXCEEDED = '53400'

/** The upload-grant step of the real flow: the signed-in user records a grant for a new shot id. */
export async function grantUpload(u: TestUser, shotId: string = crypto.randomUUID()): Promise<string> {
  const { error } = await u.client.from('upload_grants').insert({ shot_id: shotId, user_id: u.id })
  expect(error).toBeNull()
  return shotId
}

/** Grant then insert a shot directly through PostgREST as the owner. */
export async function ownShot(u: TestUser): Promise<string> {
  const id = await grantUpload(u)
  const { error } = await u.client.from('shots').insert({ id, owner_id: u.id, device_type: 'camera' })
  expect(error).toBeNull()
  return id
}

export const createShotArgs = (id: string, over: Record<string, unknown> = {}) => ({
  p_id: id,
  p_device_type: 'camera',
  p_taken_at: '2026-10-01T08:30:00Z',
  p_aperture: 1.8,
  p_shutter: '1/250',
  p_iso: 200,
  p_focal_mm: 35,
  p_lens: 'Nikkor Z DX 16-50',
  p_links: [{ assignment_slug: 'c/light-and-shadow', techniques: ['c/side-light'] }, { assignment_slug: 'c/framing', techniques: [] }],
  ...over,
})

export const REPORT_REASONS = ['off_topic', 'personal_or_private', 'offensive', 'other'] as const

/**
 * E3 community fixture: the owner inserts a Shot with EXIF, linked to one assignment, optionally shared. Goes through
 * the owner's own client (RLS), so it also proves the owner can share. `is_hidden` is never settable here: arrange
 * it with admin() or, better, with a real report.
 */
export async function communityShot(
  u: TestUser,
  o: { slug: string; device?: 'camera' | 'phone'; shared?: boolean },
): Promise<string> {
  const id = await grantUpload(u)
  const { error } = await u.client.from('shots').insert({
    id,
    owner_id: u.id,
    device_type: o.device ?? 'camera',
    aperture: 1.8,
    shutter: '1/250',
    iso: 200,
    focal_mm: 35,
    lens: 'Test lens',
    is_shared: o.shared ?? true,
  })
  expect(error).toBeNull()
  const link = await u.client.from('shot_links').insert({ shot_id: id, assignment_slug: o.slug, techniques: [] })
  expect(link.error).toBeNull()
  return id
}

/** A slug no other test file or run uses, so shared Shots left by another session never show up in a wall. */
export const uniqueSlug = (tag: string) => `composition/${tag}-${Math.random().toString(36).slice(2, 8)}`

/** A denied read is either a permission error (no grant) or no rows (RLS): both mean nothing was disclosed. */
export function expectNothingRead(r: { data: unknown[] | null; error: { code?: string } | null }) {
  if (r.error) expect(r.error.code).toBe(PERMISSION_DENIED)
  else expect(r.data).toEqual([])
}
