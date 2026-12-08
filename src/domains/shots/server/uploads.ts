import 'server-only'
import { after } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { dispatchNotifications } from '@/domains/identity'
import type { Database } from '@/lib/database.types'
import { exifSchema } from '../domain/exif'
import { shotKeys } from '../domain/keys'
import {
  LINK_SLUG,
  MAX_FULL_BYTES,
  MAX_LINK_SLUG_LENGTH,
  MAX_LINKS_PER_SHOT,
  MAX_SHOTS_PER_USER,
  MAX_TECHNIQUES_PER_LINK,
  MAX_THUMB_BYTES,
  MAX_UPLOAD_ITEMS,
  SHOT_QUOTA_WARN_AT,
  UPLOAD_CONTENT_TYPES,
} from '../domain/limits'
import { head, remove, signPut } from './r2'
import { createPair } from './pairs'
import { r2FailureCode } from './r2-failure'

/** Result codes; the upload routes map each to an HTTP status. Never carries DB messages, keys or secrets. */
export type UploadError =
  | 'unauthenticated'
  | 'invalid'
  | 'not_found'
  | 'spin_pending'
  | 'board_closed'
  | 'cell_invalid'
  | 'quota_exceeded'
  | 'rate_limited'
  | 'r2_unavailable'
  | 'r2_error'
  | 'invalid_object'
  | 'server_error'
export type Failure = { ok: false; error: UploadError }

type Upload = { shotId: string; fullUrl: string; thumbUrl: string }
type RequestUploadsResult =
  | { ok: true; uploads: Upload[]; quota: { used: number; limit: number; warn: boolean } }
  | Failure

const fail = (error: UploadError): Failure => ({ ok: false, error })
// Keys must be lowercase canonical UUIDs (shotKeys), so a client-sent id is normalised once, here.
const shotId = z.uuid().transform((s) => s.toLowerCase())
const linkSlug = z.string().max(MAX_LINK_SLUG_LENGTH).regex(LINK_SLUG)

const requestSchema = z.object({
  // The user id the browser queue was filled under; checked against the session so a queue never posts into another account.
  owner: z.uuid(),
  items: z
    .array(
      // Strict: a client-sent shotId is rejected, so every signed URL is backed by a new grant (S6).
      z.strictObject({
        contentType: z.enum(UPLOAD_CONTENT_TYPES),
        fullBytes: z.number().int().min(1).max(MAX_FULL_BYTES),
        thumbBytes: z.number().int().min(1).max(MAX_THUMB_BYTES),
      }),
    )
    .min(1)
    .max(MAX_UPLOAD_ITEMS),
})

// Mirrors the shot_links CHECKs, so a valid body never fails the insert.
const confirmSchema = z.object({
  shotId,
  // P4: the older shot a reshoot pairs with; absent on every other post and on queue bodies from before P4.
  pairWith: shotId.optional(),
  exif: exifSchema,
  // A queue body from before E1 has no isShared: it posts private. is_hidden is never accepted.
  isShared: z.boolean().default(false),
  links: z
    .array(
      // Strict on both kinds: a queued item from before S5 has exactly the first shape; a mixed element is invalid.
      z.union([
        z.strictObject({ assignmentSlug: linkSlug, techniques: z.array(linkSlug).max(MAX_TECHNIQUES_PER_LINK) }),
        z.strictObject({ spinId: z.uuid() }),
        z.strictObject({ boardId: z.uuid(), cellId: z.uuid().optional() }),
      ]),
    )
    .max(MAX_LINKS_PER_SHOT),
})

async function verifiedUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}

/** Issues signed PUT URLs (full and thumb) for new server-generated shot ids, one new upload grant per item. */
export async function requestUploads(body: unknown): Promise<RequestUploadsResult> {
  const { supabase, user } = await verifiedUser()
  if (!user) return fail('unauthenticated')
  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return fail('invalid')
  const { items, owner } = parsed.data
  if (owner.toLowerCase() !== user.id) return fail('unauthenticated') // before any count or grant (secure-coding S2)

  // Fail closed before writing any grant; the shots trigger stays the exact check at confirm.
  const { count, error: countError } = await supabase
    .from('shots')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', user.id)
  if (countError || count === null) return serverError('requestUploads count', countError?.code)
  if (count + items.length > MAX_SHOTS_PER_USER) return fail('quota_exceeded')

  const withIds = items.map((i) => ({ ...i, shotId: crypto.randomUUID() }))
  // One statement: the hourly-limit trigger rejects the whole batch or none of it.
  const { error } = await supabase.from('upload_grants').insert(withIds.map((i) => ({ shot_id: i.shotId, user_id: user.id })))
  if (error?.code === '53400') return fail('rate_limited')
  if (error) return serverError('requestUploads insert', error.code)

  try {
    const uploads = await Promise.all(
      withIds.map(async (i) => {
        const keys = shotKeys(user.id, i.shotId)
        const [fullUrl, thumbUrl] = await Promise.all([
          signPut(keys.full, i.contentType, i.fullBytes),
          signPut(keys.thumb, i.contentType, i.thumbBytes),
        ])
        return { shotId: i.shotId, fullUrl, thumbUrl }
      }),
    )
    const quota = { used: count, limit: MAX_SHOTS_PER_USER, warn: count + items.length >= SHOT_QUOTA_WARN_AT }
    return { ok: true, uploads, quota }
  } catch (e) {
    return fail(r2FailureCode(e))
  }
}

/** Verifies both uploaded objects and creates the Shot with its links; idempotent on retry. */
export async function confirmUpload(body: unknown): Promise<{ ok: true; shotId: string } | Failure> {
  const { supabase, user } = await verifiedUser()
  if (!user) return fail('unauthenticated')
  const parsed = confirmSchema.safeParse(body)
  if (!parsed.success) return fail('invalid')
  const { shotId: id, exif, links, isShared, pairWith } = parsed.data

  const grant = await supabase.from('upload_grants').select('shot_id').eq('shot_id', id).eq('user_id', user.id).maybeSingle()
  if (grant.error) return serverError('confirmUpload grant', grant.error.code)
  if (!grant.data) return fail('not_found')
  const shot = await supabase.from('shots').select('id').eq('id', id).maybeSingle()
  if (shot.error) return serverError('confirmUpload shot', shot.error.code)
  if (shot.data) {
    await pairQuietly(pairWith, id)
    return { ok: true, shotId: id }
  }

  const keys = shotKeys(user.id, id)
  try {
    const [full, thumb] = await Promise.all([head(keys.full), head(keys.thumb)])
    const fits = (o: typeof full, cap: number) =>
      o !== null && UPLOAD_CONTENT_TYPES.some((t) => t === o.contentType) && o.bytes >= 1 && o.bytes <= cap
    if (!fits(full, MAX_FULL_BYTES) || !fits(thumb, MAX_THUMB_BYTES)) {
      // A definite failure: the objects can never become this shot, so remove them (a failed remove is retried).
      await Promise.all([remove(keys.full), remove(keys.thumb)])
      return fail('invalid_object')
    }
  } catch (e) {
    return fail(r2FailureCode(e)) // transient or config: keep the objects so the client can retry
  }

  const args: CreateShotArgs = {
    p_id: id,
    p_device_type: exif.deviceType,
    p_taken_at: exif.takenAt ?? null,
    p_aperture: exif.aperture ?? null,
    p_shutter: exif.shutter ?? null,
    p_iso: exif.iso ?? null,
    p_focal_mm: exif.focalMm ?? null,
    p_lens: exif.lens ?? null,
    p_is_shared: isShared,
    p_links: links.map((l) =>
      'spinId' in l ? { spin_id: l.spinId }
      : 'boardId' in l ? { board_id: l.boardId, ...(l.cellId ? { board_cell_id: l.cellId } : {}) }
      : { assignment_slug: l.assignmentSlug, techniques: l.techniques },
    ),
  }
  // Generated rpc Args mark every parameter non-null; the SQL function takes null for an absent EXIF field.
  const { error } = await supabase.rpc('create_shot', args as GeneratedCreateShotArgs)
  if (error?.code === '42501') return fail('not_found')
  if (error?.code === '53400') return fail('quota_exceeded')
  if (error?.code === 'SP001') return fail('spin_pending') // retryable: the spin has not synced yet
  if (error?.code === 'PB001') return fail('board_closed') // one answer for closed, removed and unknown: the client re-posts without the Board (G9)
  // A valid-uuid cell that is not a cell of that Board fails the composite FK; permanent, so the client drops just the cell.
  if (error?.code === '23503' && links.some((l) => 'cellId' in l && l.cellId)) return fail('cell_invalid')
  if (error) return serverError('confirmUpload create_shot', error.code)
  if (links.some((l) => 'boardId' in l)) scheduleDispatch(user.id) // only a Board link raises a row (ADR 0041)
  await pairQuietly(pairWith, id)
  return { ok: true, shotId: id }
}

/** Schedules the push for a Board Shot after the response. The Shot is already saved, so a scheduling failure is swallowed (DL-0059). */
function scheduleDispatch(actorId: string): void {
  try {
    after(() => dispatchNotifications(actorId))
  } catch {
    // best effort
  }
}

/** Pairs a reshoot with its source after the Shot exists. Any failure leaves the Shot saved and unpaired (createPair logs the code only); a retried confirm repeats it harmlessly (unique after_shot_id). */
async function pairQuietly(pairWith: string | undefined, id: string): Promise<void> {
  if (!pairWith) return
  try {
    await createPair(pairWith, id)
  } catch {
    console.error('confirmUpload pair failed')
  }
}

type GeneratedCreateShotArgs = Database['public']['Functions']['create_shot']['Args']
type CreateShotArgs = { [K in keyof GeneratedCreateShotArgs]: GeneratedCreateShotArgs[K] | null }

function serverError(where: string, code: string | undefined): Failure {
  console.error(`${where} failed`, { code }) // code only: DB messages can carry row data
  return fail('server_error')
}
