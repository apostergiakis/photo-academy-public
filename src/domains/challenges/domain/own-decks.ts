import { z } from 'zod'
import { PROMPT_KEY } from './decks'
import { MAX_DECK_NAME_LENGTH, MAX_DECK_SLUG_LENGTH, MAX_PROMPT_TEXT_LENGTH } from './limits'
import type { SpinDeck } from './spin-decks'

/** Result codes of the own-deck actions; callers map each to copy. Never carries DB messages. */
export type DeckError = 'unauthenticated' | 'invalid' | 'not_found' | 'limit_reached' | 'server_error'
export type DeckResult<T = object> = ({ ok: true } & T) | { ok: false; error: DeckError }
export type OwnDeckRow = {
  id: string
  name: string
  kind: 'prompt' | 'modifier'
  prompts: { id: string; text: string; position: number; created_at: string }[]
}

const name = z.string().trim().min(1).max(MAX_DECK_NAME_LENGTH)
const text = z.string().trim().min(1).max(MAX_PROMPT_TEXT_LENGTH)
const kind = z.enum(['prompt', 'modifier'])

export const createDeckSchema = z.strictObject({ name, kind })
export const renameDeckSchema = z.strictObject({ deckId: z.uuid(), name })
export const deckIdSchema = z.strictObject({ deckId: z.uuid() })
export const addPromptSchema = z.strictObject({ deckId: z.uuid(), text })
export const editPromptSchema = z.strictObject({ promptId: z.uuid(), text })
export const promptIdSchema = z.strictObject({ promptId: z.uuid() })
export const copyBuiltinSchema = z.strictObject({ slug: z.string().max(MAX_DECK_SLUG_LENGTH).regex(PROMPT_KEY) })

/** Maps an own deck and its prompts to the SpinDeck the Spin page draws from (prompts by position, then age). */
export function toSpinDeck({ id, name, kind, prompts }: OwnDeckRow): SpinDeck {
  const sorted = [...prompts].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
  return { slug: id, title: name, summary: '', kind, own: true, prompts: sorted.map((p) => ({ key: p.id, text: p.text })) }
}

/** Maps a Postgres errcode to a result code; the caller logs `{ code }` only. */
export function mapDeckDbError(code: string | undefined): DeckError {
  if (code === '53400') return 'limit_reached'
  if (code === '42501') return 'not_found'
  if (code === '23514' || code === '22001' || code === '23502') return 'invalid'
  return 'server_error'
}
