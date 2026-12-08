'use server'
import 'server-only'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { dispatchNotifications } from '@/domains/identity'
import { loadCatalog } from '@/domains/learning'
import { MAX_BOARD_POOL_PROMPTS } from '../domain/limits'
import { poolSize, validateBoardSettings, type BoardRule, type Snapshot } from '../domain/boards'
import { parsePromptRef, type Deck } from '../domain/decks'
import { DEFAULT_TWIST_DECKS } from '../domain/spin-model'
import { draw, drawCells, drawModifier } from '../domain/draw'
import { createBoard, joinBoard, regenerateBoardCode, type BoardError, type Fail } from './boards'
import { acceptBoardInvite, cancelBoardInvite, declineBoardInvite, inviteToBoard } from './board-invites'
import { loadBuiltinDecks } from './builtin-decks'
import { drawTarget, setBoardPool } from './target-draw'

export type CreateBoardResult = { ok: true; boardId: string } | { ok: false; error: BoardError; rules?: BoardRule[] }

const refOnly = z.object({ ref: z.string() })
const invalid = (rules: BoardRule[]): CreateBoardResult => ({ ok: false, error: 'invalid', rules })

/** The Prompt a built-in ref names in one of the chosen prompt decks, as a snapshot with the server's text; else null. */
function resolveTarget(ref: string, chosen: readonly Deck[]): Snapshot | null {
  const parsed = parsePromptRef(ref)
  if (parsed?.kind !== 'builtin') return null
  const prompt = chosen.find((d) => d.slug === parsed.deck)?.prompts.find((p) => p.key === parsed.key)
  return prompt ? { ref, text: prompt.text } : null
}

/** Spin mode: draws the signed-in user's own target right after they create or join. A failed draw never fails the caller (D3). */
async function drawSpinTargetForCaller(boardId: string): Promise<void> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) await drawTarget(supabase, boardId, user.id, user.id, ['spin'])
  } catch (e) {
    console.error('drawSpinTargetForCaller failed', { name: e instanceof Error ? e.name : 'unknown' })
  }
}

/**
 * Creates a Weekly, Plain, Blind Swap or Photo Bingo Board from the form; the target is shared, separate per member, or a card of
 * Prompts. The form sends only the target's ref (and, for Bingo, only the card size); the stored text, the pool size, any drawn
 * target and every card cell come from the server's built-in decks (D1, D2). In spin mode the creator's own target is drawn
 * right after the Board exists.
 * Extra credit arrives as `true | false | null`; `true` on Weekly makes the server draw one twist from the `modifiers` deck (D4),
 * never client text, and `true` on any other template is the `extra_credit` rule. A draw that finds no twist fails the create
 * with `server_error`.
 */
export async function createBoardAction(input: unknown): Promise<CreateBoardResult> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return invalid([])
  const raw: Record<string, unknown> = { ...input }

  let decks: Deck[]
  try {
    decks = await loadBuiltinDecks((await loadCatalog()).lessons)
  } catch (e) {
    console.error('createBoardAction decks failed', { name: e instanceof Error ? e.name : 'unknown' }) // never the file path
    return { ok: false, error: 'server_error' }
  }

  const extra = new Set<BoardRule>()
  // Built-in prompt decks only. Anything else (a user deck, a twist deck, an unknown slug) is a decks error.
  const slugs = Array.isArray(raw.deckRefs) ? raw.deckRefs : []
  const chosen = slugs.flatMap((slug) => decks.filter((d) => d.kind === 'prompt' && d.slug === slug))
  if (chosen.length !== slugs.length) extra.add('decks')
  if (poolSize(chosen) > MAX_BOARD_POOL_PROMPTS) extra.add('pool_size') // set_board_pool would refuse it

  const grid = raw.targetMode === 'grid'
  if (
    (raw.template !== 'weekly' && raw.template !== 'plain' && raw.template !== 'blind_swap' && raw.template !== 'bingo') ||
    (raw.targetMode !== 'same' && raw.targetMode !== 'separate' && !grid) ||
    (grid && raw.template !== 'bingo') // B1 lets Weekly carry a grid, but only Photo Bingo has a card to draw here
  ) {
    extra.add('template_mode')
  }
  if (!grid && raw.gridSize !== null) extra.add('grid_size') // for a grid, B1 checks the size
  if (raw.extraCredit !== null && raw.extraCredit !== true && raw.extraCredit !== false) extra.add('extra_credit')
  let extraCredit: Snapshot | null = null
  if (raw.extraCredit === true) {
    const twist = drawModifier(decks.filter((d) => (DEFAULT_TWIST_DECKS as readonly string[]).includes(d.slug)), { random: Math.random })
    if (twist) extraCredit = { ref: twist.ref, text: twist.text }
    else if (raw.template === 'weekly') return { ok: false, error: 'server_error' } // never drop a twist the creator asked for
    else extra.add('extra_credit')
  }

  let sharedTarget: Snapshot | null = null
  if (raw.targetMode === 'separate' || grid) {
    if (raw.sharedTarget !== undefined && raw.sharedTarget !== null) extra.add('shared_target') // each member has their own, or the card
  } else if (raw.sharedTarget === undefined || raw.sharedTarget === null) {
    const drawn = draw(chosen, { random: Math.random })
    sharedTarget = drawn && { ref: drawn.ref, text: drawn.text }
  } else {
    const parsed = refOnly.safeParse(raw.sharedTarget)
    sharedTarget = parsed.success ? resolveTarget(parsed.data.ref, chosen) : null
    if (!sharedTarget) extra.add('shared_target')
  }

  const settings = {
    name: raw.name,
    template: raw.template,
    targetMode: raw.targetMode,
    assignMode: raw.assignMode ?? null, // B1 checks the pair: swap only on Blind Swap, an assign mode only when separate
    sharedTarget,
    extraCredit, // drawn above; B1 flags it on a non-Weekly template (D4)
    deckRefs: raw.deckRefs,
    poolSize: Math.max(poolSize(chosen), 1),
    gridSize: grid ? raw.gridSize : null,
    shotsRequired: raw.shotsRequired,
    timerMinutes: raw.timerMinutes,
    endsAt: raw.endsAt,
  }
  const checked = validateBoardSettings(settings, new Date())
  if (!checked.ok || extra.size > 0) {
    const rules = checked.ok ? [] : checked.rules
    return invalid([...rules, ...[...extra].filter((r) => !rules.includes(r))])
  }
  // The cells are drawn here and only here: the client never sends cell text or order. B1 has checked the pool is big enough.
  const gridSize = checked.settings.gridSize
  const cells = gridSize === null ? [] : drawCells(chosen, gridSize, Math.random)
  if (cells === null) return invalid(['pool_too_small'])
  const created = await createBoard(checked.settings, cells.map(({ ref, text }) => ({ ref, text })))
  if (created.ok && checked.settings.targetMode === 'separate') {
    // SQL draws from this snapshot; one retry. If it still cannot be stored the Board exists and the owner's first draw re-snapshots it.
    try {
      const supabase = await createClient()
      if (!(await setBoardPool(supabase, created.boardId, chosen))) await setBoardPool(supabase, created.boardId, chosen)
    } catch (e) {
      console.error('setBoardPool failed', { name: e instanceof Error ? e.name : 'unknown' })
    }
    if (checked.settings.assignMode === 'spin') await drawSpinTargetForCaller(created.boardId)
  }
  if (created.ok) revalidatePath('/', 'layout') // the upload sheet's destinations come from the (app) layout
  return created
}

/** Joins the signed-in user to the Board behind an invite code. */
export async function joinBoardAction(code: unknown): Promise<{ ok: true; boardId: string } | { ok: false; error: BoardError }> {
  const joined = await joinBoard(code)
  if (joined.ok) {
    await drawSpinTargetForCaller(joined.boardId)
    revalidatePath('/', 'layout') // the upload sheet's destinations come from the (app) layout
  }
  return joined
}

const idSchema = z.uuid()

/** Accepts a Board invite for the signed-in user, then draws their spin target like joinBoardAction. */
export async function acceptBoardInviteAction(boardId: unknown): Promise<{ ok: true; boardId: string } | Fail> {
  const accepted = await acceptBoardInvite(boardId)
  if (accepted.ok) await drawSpinTargetForCaller(accepted.boardId)
  // Only a success revalidates; a stale invite's row leaves through the client's router.refresh.
  if (accepted.ok) {
    revalidatePath('/boards')
    revalidatePath('/', 'layout') // the nav badge, and the upload sheet's destinations
  }
  return accepted
}

/** The signed-in user declines a Board invite. */
export async function declineBoardInviteAction(boardId: unknown): Promise<{ ok: true } | Fail> {
  const declined = await declineBoardInvite(boardId)
  if (declined.ok) {
    revalidatePath('/boards')
    revalidatePath('/', 'layout') // the nav badge
  }
  return declined
}

/** Refreshes the Board page after a success only; the client's router.refresh re-reads it after a stale row or a forbidden. */
function refreshBoard(boardId: unknown, result: { ok: true } | Fail) {
  const id = idSchema.safeParse(boardId)
  if (id.success && result.ok) revalidatePath(`/boards/${id.data}`)
  return result
}

/** The Board's creator invites an accepted Friend by username. */
export async function inviteToBoardAction(boardId: unknown, username: unknown): Promise<{ ok: true } | Fail> {
  const invited = await inviteToBoard(boardId, username)
  if (invited.ok) {
    try {
      const {
        data: { user },
      } = await (await createClient()).auth.getUser()
      if (user) after(() => dispatchNotifications(user.id)) // id from getUser, never input (ADR 0041)
    } catch {
      // the invite stands; a lost push is accepted (DL-0059)
    }
  }
  return refreshBoard(boardId, invited)
}

/** The Board's creator withdraws a pending invite. */
export async function cancelBoardInviteAction(boardId: unknown, username: unknown): Promise<{ ok: true } | Fail> {
  return refreshBoard(boardId, await cancelBoardInvite(boardId, username))
}

/** The owner replaces the Board's invite code. */
export async function regenerateBoardCodeAction(boardId: unknown): Promise<{ ok: true; code: string } | { ok: false; error: BoardError }> {
  return regenerateBoardCode(boardId)
}
