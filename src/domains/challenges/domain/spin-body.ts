import { z } from 'zod'
import { parsePromptRef } from './decks'
import { MAX_PROMPT_REF_LENGTH, MAX_PROMPT_TEXT_LENGTH, TIMER_MAX_HOURS } from './limits'

// The DB caps refs at 200 characters though parsePromptRef accepts longer ones, so the cap is repeated here.
const ref = z.string().max(MAX_PROMPT_REF_LENGTH).refine((s) => parsePromptRef(s) !== null, 'not a Prompt ref')
const text = z.string().trim().min(1).max(MAX_PROMPT_TEXT_LENGTH)
const at = z.iso.datetime({ offset: true })

/** The POST /api/spins body, shared by the browser (before it sends) and the route. */
export const spinBodySchema = z
  .strictObject({
    id: z.uuid(),
    owner: z.uuid(),
    promptRef: ref,
    promptText: text,
    modifierRef: ref.optional(),
    modifierText: text.optional(),
    spunAt: at,
    timerEndsAt: at.optional(),
  })
  .superRefine((b, ctx) => {
    if ((b.modifierRef === undefined) !== (b.modifierText === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['modifierRef'], message: 'twist ref and text come together' })
    }
    if (b.timerEndsAt === undefined) return
    const spun = Date.parse(b.spunAt)
    const ends = Date.parse(b.timerEndsAt)
    if (!(ends > spun && ends <= spun + TIMER_MAX_HOURS * 3_600_000)) {
      ctx.addIssue({ code: 'custom', path: ['timerEndsAt'], message: 'timer must end within 24 h after the spin' })
    }
  })

export type SpinBody = z.infer<typeof spinBodySchema>

/** The `spins` insert row for a validated body; only columns the owner may insert (no created_at). */
export function toSpinRow(body: SpinBody) {
  return {
    id: body.id,
    owner_id: body.owner,
    prompt_ref: body.promptRef,
    prompt_text: body.promptText,
    modifier_ref: body.modifierRef ?? null,
    modifier_text: body.modifierText ?? null,
    spun_at: body.spunAt,
    timer_ends_at: body.timerEndsAt ?? null,
  }
}
