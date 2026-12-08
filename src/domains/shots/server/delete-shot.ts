import 'server-only'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { shotKeys } from '../domain/keys'
import { remove } from './r2'
import { r2FailureCode } from './r2-failure'
import type { Failure } from './uploads'

/** Deletes one of the caller's Shots: both R2 objects first, then the row, so an R2 failure leaves it to retry. */
export async function deleteShot(shotId: unknown): Promise<{ ok: true } | Failure> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthenticated' }
  const parsed = z.uuid().safeParse(shotId)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const id = parsed.data.toLowerCase()

  // owner_id filter as well as RLS: a later shared-read policy must never let a reader remove the owner's objects.
  const { data: shot, error } = await supabase.from('shots').select('id, owner_id').eq('id', id).eq('owner_id', user.id).maybeSingle()
  if (error) {
    console.error('deleteShot select failed', { code: error.code })
    return { ok: false, error: 'server_error' }
  }
  if (!shot) return { ok: false, error: 'not_found' }

  const keys = shotKeys(shot.owner_id, shot.id)
  try {
    await Promise.all([remove(keys.full), remove(keys.thumb)])
  } catch (e) {
    return { ok: false, error: r2FailureCode(e) }
  }
  const { error: deleteError } = await supabase.from('shots').delete().eq('id', shot.id)
  if (deleteError) {
    console.error('deleteShot delete failed', { code: deleteError.code })
    return { ok: false, error: 'server_error' }
  }
  return { ok: true }
}
