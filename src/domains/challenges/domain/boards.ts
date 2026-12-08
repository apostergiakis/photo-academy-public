import { z } from 'zod'
import { formatPromptRef } from './decks'
import { draw, type DrawDeck, type Drawn } from './draw'
import {
  BOARD_ENDS_MAX_DAYS, BOARD_TIMER_MAX_MINUTES, BOARD_TIMER_MIN_MINUTES, DEFAULT_SHOTS_REQUIRED, MAX_BOARD_DECKS,
  MAX_BOARD_NAME_LENGTH, MAX_DECK_REF_LENGTH, MAX_PROMPT_REF_LENGTH, MAX_PROMPT_TEXT_LENGTH, MAX_SHOTS_REQUIRED, MIN_SHOTS_REQUIRED, WEEKLY_BOARD_DAYS,
} from './limits'

export const BOARD_TEMPLATES = ['plain', 'weekly', 'bingo', 'blind_swap'] as const
export type BoardTemplate = (typeof BOARD_TEMPLATES)[number]
export type TargetMode = 'same' | 'separate' | 'grid'
export type AssignMode = 'spin' | 'creator' | 'self' | 'swap'
/** A Prompt frozen onto a Board: its ref and the text shown. */
export type Snapshot = { ref: string; text: string }
export type BingoSize = 3 | 5

export type BoardSettings = {
  name: string
  template: BoardTemplate
  targetMode: TargetMode
  assignMode: AssignMode | null
  sharedTarget: Snapshot | null
  extraCredit: Snapshot | null
  deckRefs: string[]
  poolSize: number
  gridSize: BingoSize | null
  shotsRequired: number
  timerMinutes: number | null
  endsAt: Date | null
}

// Declaration order is the order `rules` are reported in.
const BOARD_RULES = [
  'name', 'template_mode', 'assign_mode', 'shared_target', 'extra_credit',
  'grid_size', 'pool_too_small', 'decks', 'pool_size', 'shots_required', 'timer', 'ends_at',
] as const
export type BoardRule = (typeof BOARD_RULES)[number]
export type BoardSettingsResult = { ok: true; settings: BoardSettings } | { ok: false; rules: BoardRule[] }

const FIELD_RULE: Record<string, BoardRule> = {
  name: 'name', template: 'template_mode', targetMode: 'template_mode', assignMode: 'assign_mode',
  sharedTarget: 'shared_target', extraCredit: 'extra_credit', gridSize: 'grid_size', deckRefs: 'decks',
  poolSize: 'pool_size', shotsRequired: 'shots_required', timerMinutes: 'timer', endsAt: 'ends_at',
}
const TARGET_MODES: Record<BoardTemplate, readonly TargetMode[]> = {
  plain: ['same', 'separate'], weekly: ['same', 'separate', 'grid'], bingo: ['grid'], blind_swap: ['separate'],
}
const DAY = 86_400_000

const snapshot = z.object({
  ref: z.string().trim().min(1).max(MAX_PROMPT_REF_LENGTH),
  text: z.string().trim().min(1).max(MAX_PROMPT_TEXT_LENGTH),
})

// Shape and bounds per field; cross-field rules run in validateBoardSettings once every field parses.
const schema = (now: Date) =>
  z.object({
    name: z.string().trim().min(1).max(MAX_BOARD_NAME_LENGTH),
    template: z.enum(BOARD_TEMPLATES),
    targetMode: z.enum(['same', 'separate', 'grid']),
    assignMode: z.enum(['spin', 'creator', 'self', 'swap']).nullable(),
    sharedTarget: snapshot.nullable(),
    extraCredit: snapshot.nullable(),
    deckRefs: z.array(z.string().min(1).max(MAX_DECK_REF_LENGTH)).min(1).max(MAX_BOARD_DECKS).refine((d) => new Set(d).size === d.length),
    poolSize: z.number().int().min(1),
    gridSize: z.union([z.literal(3), z.literal(5)]).nullable(),
    shotsRequired: z.number().int().min(MIN_SHOTS_REQUIRED).max(MAX_SHOTS_REQUIRED),
    timerMinutes: z.number().int().min(BOARD_TIMER_MIN_MINUTES).max(BOARD_TIMER_MAX_MINUTES).nullable(),
    endsAt: z
      .union([z.date(), z.iso.datetime({ offset: true }).transform((s) => new Date(s))])
      .nullable()
      .refine((d) => d === null || (d.getTime() > now.getTime() && d.getTime() <= now.getTime() + BOARD_ENDS_MAX_DAYS * DAY)),
  })

/** Never throws. `rules` is non-empty, de-duplicated, in BoardRule declaration order. */
export function validateBoardSettings(input: unknown, now: Date): BoardSettingsResult {
  const parsed = schema(now).safeParse(typeof input === 'object' && input !== null && !Array.isArray(input) ? input : {})
  const found = new Set<BoardRule>()
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const rule = FIELD_RULE[String(issue.path[0])]
      if (rule) found.add(rule)
    }
  } else {
    const s = parsed.data
    // The target-mode dependents only make sense for a legal template/mode pair, so they stay quiet when it is not.
    if (!TARGET_MODES[s.template].includes(s.targetMode)) found.add('template_mode')
    else {
      if ((s.targetMode === 'separate') !== (s.assignMode !== null) || (s.assignMode === 'swap') !== (s.template === 'blind_swap')) {
        found.add('assign_mode')
      }
      if ((s.targetMode === 'same') !== (s.sharedTarget !== null)) found.add('shared_target')
      if ((s.targetMode === 'grid') !== (s.gridSize !== null)) found.add('grid_size')
      else if (s.gridSize !== null && s.poolSize < s.gridSize ** 2) found.add('pool_too_small')
    }
    if (s.extraCredit !== null && s.template !== 'weekly') found.add('extra_credit')
    if (found.size === 0) return { ok: true, settings: s }
  }
  return { ok: false, rules: BOARD_RULES.filter((r) => found.has(r)) }
}

/** Form defaults per template; the creator then fills the name, decks and target. */
export function templateDefaults(template: BoardTemplate, now: Date): Pick<BoardSettings,
  'template' | 'targetMode' | 'assignMode' | 'gridSize' | 'endsAt' | 'shotsRequired' | 'timerMinutes' | 'extraCredit'> {
  const common = { template, shotsRequired: DEFAULT_SHOTS_REQUIRED, timerMinutes: null, extraCredit: null }
  switch (template) {
    case 'plain': return { ...common, targetMode: 'same', assignMode: null, gridSize: null, endsAt: null }
    case 'weekly': return { ...common, targetMode: 'same', assignMode: null, gridSize: null, endsAt: new Date(now.getTime() + WEEKLY_BOARD_DAYS * DAY) }
    case 'bingo': return { ...common, targetMode: 'grid', assignMode: null, gridSize: 3, endsAt: null }
    case 'blind_swap': return { ...common, targetMode: 'separate', assignMode: 'swap', gridSize: null, endsAt: null }
  }
}

/** G8: the timer counts from Board creation; null when there is no timer. */
export function boardTimerEndsAt(createdAt: Date, timerMinutes: number | null): Date | null {
  return timerMinutes === null ? null : new Date(createdAt.getTime() + timerMinutes * 60_000)
}

/** DL-0046: closed = closedAt set or endsAt reached. `timeUp` is display only and never closes the Board. */
export function boardStatus(
  b: { closedAt: Date | null; endsAt: Date | null; timerEndsAt: Date | null },
  now: Date,
): { status: 'open' | 'closed'; timeUp: boolean } {
  const closed = b.closedAt !== null || (b.endsAt !== null && b.endsAt.getTime() <= now.getTime())
  return { status: closed ? 'closed' : 'open', timeUp: b.timerEndsAt !== null && b.timerEndsAt.getTime() <= now.getTime() }
}

/** Distinct Prompt refs across the prompt decks (modifier decks ignored; a deck given twice counts once). */
export function poolSize(decks: readonly DrawDeck[]): number {
  const refs = decks.filter((d) => d.kind === 'prompt').flatMap((d) => d.prompts.map((p) => formatPromptRef({ kind: 'builtin', deck: d.slug, key: p.key })))
  return new Set(refs).size
}

/** Draws a member's target avoiding `taken`; repeats from the full pool once every Prompt is taken; null for an empty pool. */
export function drawMemberTarget(decks: readonly DrawDeck[], taken: ReadonlySet<string>, random: () => number): Drawn | null {
  return draw(decks, { random, exclude: taken }) ?? draw(decks, { random })
}

/**
 * Blind Swap pairing: each member spins for exactly one other member and receives exactly one target.
 * Throws RangeError for fewer than 2 members or duplicate ids.
 */
export function derangement(memberIds: readonly string[], random: () => number): { spinner: string; recipient: string }[] {
  if (memberIds.length < 2) throw new RangeError('Blind Swap needs at least 2 members')
  if (new Set(memberIds).size !== memberIds.length) throw new RangeError('member ids must be distinct')
  // Sattolo's algorithm: a uniformly random single cycle, so nobody maps to themselves. random() is clamped like draw().
  const recipients = [...memberIds]
  for (let i = recipients.length - 1; i > 0; i--) {
    const j = Math.min(Math.floor(random() * i), i - 1)
    ;[recipients[i], recipients[j]] = [recipients[j]!, recipients[i]!]
  }
  return memberIds.map((spinner, i) => ({ spinner, recipient: recipients[i]! }))
}

/** Result codes; callers map each to copy. `board_code_invalid` is the one join failure (DL-0045). */
export type BoardError =
  | 'unauthenticated'
  | 'invalid'
  | 'forbidden'
  | 'limit_reached'
  | 'board_code_invalid'
  | 'owner_cannot_leave'
  | 'swap_started'
  | 'board_invite_invalid'
  | 'server_error'
