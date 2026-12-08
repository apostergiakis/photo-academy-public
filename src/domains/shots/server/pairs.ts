import 'server-only'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { orderPair, type PairErrorCode, type PairShot, type ShotPair } from '../domain/pairs'
import { failed, signedUrls } from './walls'

export type PairFailure = { ok: false; error: PairErrorCode }

const uuid = z.uuid().transform((s) => s.toLowerCase())
const PAIR_COLUMNS = 'id, created_at, before:shots!shot_pairs_before_shot_id_fkey(id, created_at, taken_at), after:shots!shot_pairs_after_shot_id_fkey(id, created_at, taken_at)'
const fail = (error: PairFailure['error']): PairFailure => ({ ok: false, error })

/** Pairs two of the caller's Shots, older first; 23505 on after_shot_id is `already_paired`. Errors never echo an id or database text. */
export async function createPair(shotA: unknown, shotB: unknown): Promise<{ ok: true } | PairFailure> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('unauthenticated')
  const parsed = z.object({ a: uuid, b: uuid }).refine((v) => v.a !== v.b).safeParse({ a: shotA, b: shotB })
  if (!parsed.success) return fail('invalid')
  const { a, b } = parsed.data

  // Re-read both under the owner filter: this orders the pair and proves both are the caller's (RLS is the gate on insert).
  const { data, error } = await supabase.from('shots').select('id, created_at, taken_at').eq('owner_id', user.id).in('id', [a, b])
  if (error) {
    console.error('createPair failed', { code: error.code })
    return fail('failed')
  }
  const pick = (id: string) => data.find((r) => r.id === id)
  const first = pick(a)
  const second = pick(b)
  if (!first || !second) return fail('not_found')
  const { before, after } = orderPair({ id: first.id, createdAt: first.created_at, takenAt: first.taken_at }, { id: second.id, createdAt: second.created_at, takenAt: second.taken_at })

  const insert = await supabase.from('shot_pairs').insert({ owner_id: user.id, before_shot_id: before.id, after_shot_id: after.id })
  if (insert.error) {
    if (insert.error.code === '23505') return fail('already_paired')
    console.error('createPair failed', { code: insert.error.code })
    return fail('failed')
  }
  for (const path of ['/shots', `/shots/${a}`, `/shots/${b}`]) revalidatePath(path)
  return { ok: true }
}

/** Unpairs one of the caller's pairs (delete by id and owner_id); a pair that is not theirs or already gone is `not_found`. */
export async function deletePair(pairId: unknown): Promise<{ ok: true } | PairFailure> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('unauthenticated')
  const parsed = uuid.safeParse(pairId)
  if (!parsed.success) return fail('invalid')
  const { data, error } = await supabase.from('shot_pairs').delete().eq('id', parsed.data).eq('owner_id', user.id).select('before_shot_id, after_shot_id')
  if (error) {
    console.error('deletePair failed', { code: error.code })
    return fail('failed')
  }
  const [row] = data
  if (!row) return fail('not_found')
  for (const path of ['/shots', `/shots/${row.before_shot_id}`, `/shots/${row.after_shot_id}`]) revalidatePath(path)
  return { ok: true }
}

/** The caller's pairs (optionally those including one Shot), newest first, thumbnails signed through shotImageUrls. */
async function readPairs(what: string, shotId?: string): Promise<ShotPair[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  let query = supabase.from('shot_pairs').select(PAIR_COLUMNS).eq('owner_id', user.id)
  // `shotId` is a Zod-parsed uuid, so it cannot add filter syntax.
  if (shotId) query = query.or(`before_shot_id.eq.${shotId},after_shot_id.eq.${shotId}`)
  const { data, error } = await query.order('created_at', { ascending: false })
  if (error) failed(what, error)
  const rows = data.flatMap((r) => (r.before && r.after ? [{ ...r, before: r.before, after: r.after }] : []))
  if (rows.length === 0) return []
  const urls = await signedUrls([...new Set(rows.flatMap((r) => [r.before.id, r.after.id]))])
  const shot = (s: { id: string; created_at: string; taken_at: string | null }): PairShot => ({ id: s.id, takenAt: s.taken_at, createdAt: s.created_at, thumbUrl: urls.get(s.id)?.thumb ?? null })
  return rows.map((r) => ({ id: r.id, createdAt: r.created_at, before: shot(r.before), after: shot(r.after) }))
}

/** The caller's pairs, newest first. */
export const myPairs = (): Promise<ShotPair[]> => readPairs('myPairs')

/** The caller's pairs that include one Shot (as before or after); [] for a bad id. */
export async function pairFor(shotId: unknown): Promise<ShotPair[]> {
  const parsed = uuid.safeParse(shotId)
  return parsed.success ? readPairs('pairFor', parsed.data) : []
}

/** The caller's own Shot for pick mode (`pairWith`); null for a bad id, a foreign shot or signed out. */
export async function pairSource(shotId: unknown): Promise<Omit<PairShot, 'thumbUrl'> | null> {
  const parsed = uuid.safeParse(shotId)
  if (!parsed.success) return null
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data, error } = await supabase.from('shots').select('id, created_at, taken_at').eq('id', parsed.data).eq('owner_id', user.id).maybeSingle()
  if (error) failed('pairSource', error)
  return data ? { id: data.id, takenAt: data.taken_at, createdAt: data.created_at } : null
}
