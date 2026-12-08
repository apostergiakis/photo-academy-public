import 'server-only'
import { cache } from 'react'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { toSpinDeck } from '../domain/own-decks'
import type { SpinDeck } from '../domain/spin-decks'

const asKind = (k: string): 'prompt' | 'modifier' => (k === 'modifier' ? 'modifier' : 'prompt')

/** The signed-in user's own decks, oldest first, as SpinDecks (RLS limits the rows to theirs); throws when the read fails. */
export async function ownDecks(): Promise<SpinDeck[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('decks')
    .select('id, name, kind, prompts(id, text, position, created_at)')
    .order('created_at', { ascending: true })
  if (error) throw new Error(`ownDecks failed (${error.code})`)
  return data.map((d) => toSpinDeck({ ...d, kind: asKind(d.kind) }))
}

/** One own deck for the editor, or null when the id is malformed, absent or not the user's (RLS); throws when the read fails. */
export const ownDeck = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('decks')
    .select('id, name, kind, copied_from, prompts(id, text, position, created_at)')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(`ownDeck failed (${error.code})`)
  if (!data) return null
  const { prompts } = toSpinDeck({ ...data, kind: asKind(data.kind) })
  return { id: data.id, name: data.name, kind: asKind(data.kind), copiedFrom: data.copied_from, prompts: prompts.map(({ key, text }) => ({ id: key, text })) }
})
