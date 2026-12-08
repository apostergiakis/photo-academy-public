import { expect } from 'vitest'
import { admin, type TestUser } from './helpers'

/** A spin row as S4 sends it: client id, the caller as owner, spun now. */
export const spin = (owner: TestUser, over: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  owner_id: owner.id,
  prompt_ref: 'subjects/red',
  prompt_text: 'Something red',
  spun_at: new Date().toISOString(),
  ...over,
})

/** The owner creates a deck through PostgREST and gets its id. */
export async function ownDeck(u: TestUser, name = 'My deck', kind: 'prompt' | 'modifier' = 'prompt'): Promise<string> {
  const { data, error } = await u.client.from('decks').insert({ owner_id: u.id, name, kind }).select('id').single()
  expect(error).toBeNull()
  return (data as { id: string }).id
}

/** The owner adds a Prompt to their deck and gets its id. */
export async function ownPrompt(u: TestUser, deckId: string, text = 'Something round'): Promise<string> {
  const { data, error } = await u.client.from('prompts').insert({ deck_id: deckId, text }).select('id').single()
  expect(error).toBeNull()
  return (data as { id: string }).id
}

/** Read-back after a denial (service role, never an access assertion). */
export const adminRows = async (table: string, column: string, value: string) =>
  (await admin().from(table).select('*').eq(column, value)).data ?? []
