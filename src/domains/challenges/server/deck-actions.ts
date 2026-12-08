'use server'

import { revalidatePath } from 'next/cache'
import type { z } from 'zod'
import { loadCatalog } from '@/domains/learning'
import { createClient } from '@/lib/supabase/server'
import {
  addPromptSchema, copyBuiltinSchema, createDeckSchema, deckIdSchema, editPromptSchema, mapDeckDbError, promptIdSchema, renameDeckSchema,
  type DeckError, type DeckResult,
} from '../domain/own-decks'
import { loadBuiltinDecks } from './builtin-decks'

// Own-deck writes (S6). Each action is a public endpoint: Zod, then getUser(), then a write through the user's own
// client. RLS decides ownership, so another user's id matches 0 rows. Log `{ code }` only: messages carry row data.
const fail = (error: DeckError) => ({ ok: false, error }) as const
const failDb = (where: string, error: { code?: string }) => {
  const mapped = mapDeckDbError(error.code)
  if (mapped === 'server_error') console.error(`${where} failed`, { code: error.code })
  return fail(mapped)
}
function done(): { ok: true }
function done(extra: { id: string }): { ok: true; id: string }
function done(extra?: { id: string }) {
  revalidatePath('/spin', 'layout')
  return { ok: true as const, ...extra }
}

/** Zod first (no DB call on bad input), then the verified user (never the cookie session). */
async function start<S extends z.ZodType>(schema: S, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return fail('invalid')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return fail('unauthenticated')
  return { supabase, user, input: parsed.data as z.infer<S> }
}

/** Creates an own deck for the signed-in user; returns its id. */
export async function createDeck(input: unknown): Promise<DeckResult<{ id: string }>> {
  const s = await start(createDeckSchema, input)
  if ('error' in s) return s
  const { data, error } = await s.supabase.from('decks').insert({ owner_id: s.user.id, ...s.input }).select('id').single()
  return error ? failDb('createDeck', error) : done({ id: data.id })
}

/** Renames an own deck; not_found when it is absent or not the user's. */
export async function renameDeck(input: unknown): Promise<DeckResult> {
  const s = await start(renameDeckSchema, input)
  if ('error' in s) return s
  const { data, error } = await s.supabase.from('decks').update({ name: s.input.name }).eq('id', s.input.deckId).select('id')
  if (error) return failDb('renameDeck', error)
  return data.length === 0 ? fail('not_found') : done()
}

/** Deletes an own deck and its prompts; not_found when it is absent or not the user's. */
export async function deleteDeck(input: unknown): Promise<DeckResult> {
  const s = await start(deckIdSchema, input)
  if ('error' in s) return s
  const { data, error } = await s.supabase.from('decks').delete().eq('id', s.input.deckId).select('id')
  if (error) return failDb('deleteDeck', error)
  return data.length === 0 ? fail('not_found') : done()
}

/** Appends a prompt to an own deck (position = highest + 1); returns its id. */
export async function addPrompt(input: unknown): Promise<DeckResult<{ id: string }>> {
  const s = await start(addPromptSchema, input)
  if ('error' in s) return s
  const { deckId, text } = s.input
  const top = await s.supabase.from('prompts').select('position').eq('deck_id', deckId).order('position', { ascending: false }).limit(1)
  if (top.error) return failDb('addPrompt', top.error)
  const position = Math.max(-1, ...top.data.map((r) => r.position)) + 1
  const { data, error } = await s.supabase.from('prompts').insert({ deck_id: deckId, text, position }).select('id').single()
  return error ? failDb('addPrompt', error) : done({ id: data.id })
}

/** Changes a prompt's text; not_found when it is absent or not the user's. */
export async function editPrompt(input: unknown): Promise<DeckResult> {
  const s = await start(editPromptSchema, input)
  if ('error' in s) return s
  const { data, error } = await s.supabase.from('prompts').update({ text: s.input.text }).eq('id', s.input.promptId).select('id')
  if (error) return failDb('editPrompt', error)
  return data.length === 0 ? fail('not_found') : done()
}

/** Removes a prompt; not_found when it is absent or not the user's. */
export async function removePrompt(input: unknown): Promise<DeckResult> {
  const s = await start(promptIdSchema, input)
  if ('error' in s) return s
  const { data, error } = await s.supabase.from('prompts').delete().eq('id', s.input.promptId).select('id')
  if (error) return failDb('removePrompt', error)
  return data.length === 0 ? fail('not_found') : done()
}

/** Copies a built-in deck (camera text) into a new own deck; returns its id. A failed prompts insert deletes the new deck. */
export async function copyBuiltinDeck(input: unknown): Promise<DeckResult<{ id: string }>> {
  const s = await start(copyBuiltinSchema, input)
  if ('error' in s) return s
  let deck
  try {
    deck = (await loadBuiltinDecks((await loadCatalog()).lessons)).find((d) => d.slug === s.input.slug)
  } catch (e) {
    console.error('copyBuiltinDeck catalog failed', { name: e instanceof Error ? e.name : 'unknown' })
    return fail('server_error')
  }
  if (!deck) return fail('not_found')
  const created = await s.supabase
    .from('decks')
    .insert({ owner_id: s.user.id, name: deck.title, kind: deck.kind, copied_from: s.input.slug })
    .select('id')
    .single()
  if (created.error) return failDb('copyBuiltinDeck', created.error)
  const id = created.data.id
  const rows = deck.prompts.map((p, position) => ({ deck_id: id, text: p.text, position }))
  const { error } = await s.supabase.from('prompts').insert(rows)
  if (error) {
    const cleanup = await s.supabase.from('decks').delete().eq('id', id) // compensate: no empty copy left behind
    if (cleanup.error) console.error('copyBuiltinDeck cleanup failed', { code: cleanup.error.code })
    return failDb('copyBuiltinDeck', error)
  }
  return done({ id })
}
