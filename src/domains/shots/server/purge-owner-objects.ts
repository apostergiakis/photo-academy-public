import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { shotKeys } from '../domain/keys'
import { remove } from './r2'
import { r2FailureCode } from './r2-failure'

/** What a purge of one account's R2 objects returns. No database or storage text ever reaches it. */
export type PurgeResult =
  | { status: 'done'; removed: number }
  | { status: 'error'; code: 'not_admin' | 'r2_unavailable' | 'r2_error' | 'server_error' }

const PAGE = 1000 // PostgREST max_rows
const BATCH = 20 // grant ids at once, so at most 40 removes in flight

/** The owner's upload grant ids through the admin-gated RPC, every page, or the failure; a short read fails closed. */
async function grantIds(ownerId: string): Promise<string[] | PurgeResult> {
  const supabase = await createClient()
  const ids: string[] = []
  let count: number | null = null
  for (let from = 0; ; from += PAGE) {
    const page = await supabase.rpc('admin_upload_grant_ids', { p_user_id: ownerId }, { count: 'exact' }).range(from, from + PAGE - 1)
    if (page.error) {
      console.error('purgeOwnerObjects read failed', { code: page.error.code })
      return { status: 'error', code: page.error.code === '42501' ? 'not_admin' : 'server_error' }
    }
    count = page.count
    ids.push(...page.data)
    if (page.data.length < PAGE) break
  }
  // count: 'exact' because PostgREST truncates silently; a purge that misses a grant would orphan photos.
  // A repeated id means the paging shifted under us (rows moved between pages), so another id may have been skipped.
  if (count === null || count !== ids.length || new Set(ids).size !== ids.length) {
    console.error('purgeOwnerObjects read incomplete')
    return { status: 'error', code: 'server_error' }
  }
  return ids
}

/**
 * Removes the full and thumb R2 objects of every upload grant the owner has (Shots and orphan grants), with the
 * caller's client so only an admin gets ids (ADR 0040). Stops on the first R2 failure; retry-safe, as a 404 counts
 * as removed. Not a server action: only the route-level delete action calls it, before the Auth delete.
 */
export async function purgeOwnerObjects(ownerId: string): Promise<PurgeResult> {
  const ids = await grantIds(ownerId)
  if (!Array.isArray(ids)) return ids
  let keys: { full: string; thumb: string }[]
  try {
    keys = ids.map((id) => shotKeys(ownerId, id)) // every key is derived before the first R2 call
  } catch {
    console.error('purgeOwnerObjects: a grant id is not a UUID')
    return { status: 'error', code: 'server_error' }
  }
  // ponytail: fixed batches of 20, not a worker pool; 2,000 grants take about 100 round trips. Pool it if timeouts bite.
  for (let i = 0; i < keys.length; i += BATCH) {
    try {
      await Promise.all(keys.slice(i, i + BATCH).flatMap((k) => [remove(k.full), remove(k.thumb)]))
    } catch (e) {
      const code = r2FailureCode(e)
      console.error('purgeOwnerObjects R2 remove failed', { code })
      return { status: 'error', code }
    }
  }
  return { status: 'done', removed: ids.length }
}
