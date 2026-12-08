import 'server-only'
import { z } from 'zod'
import { loadCatalog } from '@/domains/learning'
import { createClient } from '@/lib/supabase/server'
import { parsePromptRef } from '../domain/decks'
import { spinBodySchema, toSpinRow, type SpinBody } from '../domain/spin-body'
import { loadBuiltinDecks } from './builtin-decks'

/** Result codes; POST /api/spins maps each to a status. Never carries DB messages. */
export type SpinError = 'unauthenticated' | 'invalid' | 'forbidden' | 'unknown_prompt' | 'rate_limited' | 'server_error'

const COLUMNS = 'id, prompt_ref, prompt_text, modifier_ref, modifier_text, spun_at, timer_ends_at'
const fail = (error: SpinError) => ({ ok: false, error }) as const

/** True when every built-in ref in the body names a catalog Prompt whose text matches (user uuid refs are not checked). */
async function builtinsMatch(pairs: readonly { ref: string; text: string }[]): Promise<boolean> {
  const builtin = pairs.filter((p) => parsePromptRef(p.ref)?.kind === 'builtin')
  if (builtin.length === 0) return true
  const decks = await loadBuiltinDecks((await loadCatalog()).lessons)
  return builtin.every(({ ref, text }) => {
    const parsed = parsePromptRef(ref)
    if (parsed?.kind !== 'builtin') return false
    const prompt = decks.find((d) => d.slug === parsed.deck)?.prompts.find((p) => p.key === parsed.key)
    return prompt !== undefined && (prompt.text === text || prompt.phoneText === text)
  })
}

function pairsOf(b: SpinBody) {
  return [
    { ref: b.promptRef, text: b.promptText },
    ...(b.modifierRef !== undefined && b.modifierText !== undefined ? [{ ref: b.modifierRef, text: b.modifierText }] : []),
  ]
}

/** Saves one Spin for the signed-in user; a repeat of the same id is ok and stores one row. */
export async function createSpin(input: unknown): Promise<{ ok: true; id: string } | { ok: false; error: SpinError }> {
  const parsed = spinBodySchema.safeParse(input)
  if (!parsed.success) return fail('invalid')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return fail('unauthenticated')
  const body = parsed.data
  if (body.owner !== user.id) return fail('forbidden') // before the catalog read or any write (secure-coding S2)
  try {
    if (!(await builtinsMatch(pairsOf(body)))) return fail('unknown_prompt')
  } catch (e) {
    console.error('createSpin catalog failed', { name: e instanceof Error ? e.name : 'unknown' })
    return fail('server_error')
  }
  const { error } = await supabase.from('spins').upsert(toSpinRow(body), { onConflict: 'id', ignoreDuplicates: true })
  if (!error) return { ok: true, id: body.id }
  if (error.code === '53400') return fail('rate_limited')
  if (error.code === '23514') return fail('invalid') // a CHECK (bounds): retrying cannot help
  if (error.code === '42501') return fail('forbidden')
  console.error('createSpin insert failed', { code: error.code })
  return fail('server_error')
}

/** The signed-in user's newest Spins first (RLS limits the rows to their own); throws when the read fails. */
export async function recentSpins(limit = 20) {
  const supabase = await createClient()
  const { data, error } = await supabase.from('spins').select(COLUMNS).order('spun_at', { ascending: false }).limit(limit)
  if (error) throw new Error(`recentSpins failed (${error.code})`)
  return data
}

/** One Spin by id, or null when it is absent or not the user's (RLS); throws when the read fails. */
export async function spinDetail(id: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.from('spins').select(COLUMNS).eq('id', id).maybeSingle()
  if (error) throw new Error(`spinDetail failed (${error.code})`)
  return data
}

/** The prompts of the caller's own Spins by id (RLS hides foreign ones, so they are simply absent); throws when the read fails. */
export async function spinPrompts(ids: readonly string[]): Promise<{ id: string; prompt: string }[]> {
  const valid = z.array(z.uuid()).max(10).safeParse(ids) // a shot has at most 10 links
  if (!valid.success || valid.data.length === 0) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('spins').select('id, prompt_text').in('id', valid.data)
  if (error) throw new Error(`spinPrompts failed (${error.code})`)
  return data.map((r) => ({ id: r.id, prompt: r.prompt_text }))
}
