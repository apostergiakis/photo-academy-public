import { validateBoardSettings, type BingoSize, type BoardError, type BoardRule, type BoardSettings } from './boards'
import { parsePromptRef } from './decks'
import type { Drawn } from './draw'
import { BOARD_ENDS_MAX_DAYS, DEFAULT_SHOTS_REQUIRED } from './limits'
import { DEFAULT_PROMPT_DECKS } from './spin-model'

// Pure form model of design spec B4 (§5 copy, §9 test hooks). No DOM, React, next, Supabase or node imports; `now` and the
// timezone are injected so the same code runs on the server render and in the browser.

export type BoardFormTemplate = 'weekly' | 'plain' | 'blind_swap' | 'bingo'
export type BoardChallenge = 'same' | 'separate'
export type BoardAssign = 'spin' | 'creator' | 'self'
export type BoardMetaKind = 'same' | 'separate' | 'swap' | 'bingo'
export type BoardField = 'name' | 'grid' | 'challenge' | 'decks' | 'target' | 'shots' | 'timer' | 'ends'
export type FieldErrors = Partial<Record<BoardField, string>>
export type BoardFormState = {
  template: BoardFormTemplate
  /** Same or Separate, kept in state while Blind Swap fixes the mode. */
  challenge: BoardChallenge
  /** How Separate targets are set, kept while Same or Blind Swap is chosen. */
  assign: BoardAssign
  name: string
  /** Chosen prompt deck slugs, in the order chosen. */
  chosen: readonly string[]
  /** The landed shared target (ref and text), or null until the creator spins. */
  target: Drawn | null
  shotsRequired: number
  /** Photo Bingo's card size, kept in state for every template so leaving Bingo and coming back keeps the choice. */
  gridSize: BingoSize
  timerMinutes: number | null
  /** The Ends date as `YYYY-MM-DD` in the creator's timezone, or '' for none. */
  endsDate: string
  /** Weekly only: the creator wants a twist drawn at create. */
  extraCredit: boolean
}
export type BoardFormResult =
  | { ok: true; settings: BoardSettings }
  | { ok: false; fields: FieldErrors; alert: string | null; first: BoardField }

const GENERIC_CREATE = "Couldn't create the board. Try again in a moment."
const GENERIC_JOIN = "Couldn't join the board. Try again in a moment."
const GENERIC_LINK = "Couldn't change the link. Try again in a moment."

/** Every static string of design spec B4 §5. The Board code is only ever called the "invite link" on screen. */
export const BOARD_COPY = {
  list: {
    title: 'Boards · Photo Academy',
    heading: 'Boards',
    emptyLead: 'Shoot the same challenge with friends. Only members see the shots.',
    newBoard: 'New board',
    error: "Couldn't load your boards.",
    tryAgain: 'Try again',
    closed: 'Closed',
  },
  form: {
    title: 'New board · Photo Academy',
    heading: 'New board',
    template: 'Template',
    weekly: { title: 'Weekly board', line: '7 days, optional extra credit.' },
    plain: { title: 'Plain board', line: 'No preset rules. Add an end date if you want one.' },
    blindSwap: { title: 'Blind Swap', line: 'Each member spins a target for someone else. Nobody knows who spun theirs.' },
    bingo: { title: 'Photo Bingo', line: 'A card of prompts. Post a shot to mark one, then go for a line or the full card.' },
    cardSize: 'Card size',
    size3: { title: '3 × 3', line: '9 prompts. Good for one walk.' },
    size5: { title: '5 × 5', line: '25 prompts. Good for a week.' },
    poolNoDecks: 'Choose decks to fill the card.',
    poolTooFewServer: "These decks don't have enough different prompts for this card. Add a deck or choose a smaller card.",
    name: 'Name',
    challenge: 'Challenge',
    challengeValue: 'Same for everyone',
    challengeLine: 'One target, compare how each of you saw it.',
    separate: { title: 'Separate per member', line: 'Everyone gets their own target.' },
    blindSwapChallengeHelper: 'You start the swap on the board page once everyone has joined.',
    assignLegend: 'How targets are set',
    assign: {
      spin: { label: 'Spin for each member, no repeats', helper: 'Each member gets a different target when they join.' },
      creator: { label: "I'll set each member's target", helper: 'You choose each target from these decks on the board page.' },
      self: { label: 'Members spin their own on joining', helper: 'Each member spins once on the board page.' },
    },
    decks: 'Decks',
    changeDecks: 'Change decks',
    done: 'Done',
    promptDecks: 'Prompt decks',
    targetReel: 'Target reel',
    idleTarget: 'Your target lands here',
    spin: 'Spin',
    spinAgain: 'Spin again',
    targetHelper: 'Spin to see it now, or one is picked when you create the board.',
    targetCleared: 'Target cleared. Spin again, or one is picked when you create the board.',
    noDecks: 'Choose at least one deck to spin.',
    shots: 'Shots each',
    timer: 'Timer',
    timerLabels: { off: 'Off', hour1: '1 hour', hours3: '3 hours', hours24: '24 hours' },
    timerHelper: "Counts from when the board is created. Posting stays open when time's up.",
    ends: 'Ends',
    endsWeekly: 'The board closes at the end of this day.',
    endsPlain: 'Optional. Leave it empty to keep the board open.',
    extraCredit: {
      label: 'Add extra credit (optional)',
      helper: 'A hard twist is picked at random when you create the board. Members can try it; it never counts toward shots each.',
    },
    submit: 'Create and invite',
    creating: 'Creating…',
    signIn: 'Sign in',
    errors: {
      name: 'Give the board a name, up to 60 characters.',
      challenge: "Choose how each member's target is set.",
      decks: 'Choose at least one deck.',
      target: "This target can't be used. Spin again.",
      shots: 'Choose 1 to 10 shots.',
      timer: 'Choose a timer from the list.',
      endsEmpty: 'Choose an end date.',
    },
    alerts: {
      invalid: "Couldn't create the board. Check the form and try again.",
      limit: 'You have 20 open boards, the most allowed. Wait for one to end, then try again.',
      unauthenticated: "You're signed out. Sign in, then create the board again.",
      forbidden: "Couldn't create the board. Reload the page and try again.",
      server: GENERIC_CREATE,
      offline: "You're offline, so the board wasn't created. Tap Create and invite again when you're back online.",
    },
    errorPage: {
      heading: "Couldn't open the form",
      lead: 'Something went wrong loading the decks.',
      tryAgain: 'Try again',
      back: 'Back to Boards',
    },
  },
  board: {
    wallPlaceholder: 'Board shots will show here in a later update.',
    targetPrefix: 'Target:',
    invite: 'Invite',
    notFound: {
      heading: 'Board not found',
      title: 'Board not found · Photo Academy',
      lead: "This board doesn't exist or isn't available.",
      back: 'Back to Boards',
    },
    error: {
      heading: "Couldn't load this board",
      lead: 'Something went wrong. Try again, or go back to Boards.',
      tryAgain: 'Try again',
      back: 'Back to Boards',
    },
  },
  sheet: {
    heading: 'Invite link',
    close: 'Close',
    share: 'Share',
    copy: 'Copy',
    copied: 'Copied',
    privacy: 'Anyone with this link can join. Only members see the board.',
    regenerate: 'Regenerate link',
    confirm: 'The old link stops working. People already in stay in.',
    confirmAction: 'Regenerate',
    cancel: 'Cancel',
    regenerating: 'Regenerating…',
    signIn: 'Sign in',
    status: {
      copied: 'Invite link copied.',
      copyFailed: "Couldn't copy. The link is selected, so copy it from there.",
      shareFailed: "Couldn't open sharing. Use Copy instead.",
      regenerated: 'New invite link ready. The old link no longer works.',
    },
    alerts: {
      forbidden: "Only the board's creator can change the link.",
      server: GENERIC_LINK,
      offline: "You're offline, so the link wasn't changed.",
      unauthenticated: "You're signed out. Sign in, then try again.",
    },
  },
  join: {
    title: 'Join a board · Photo Academy',
    lead: "Members see each other's board shots and targets.",
    join: 'Join board',
    joining: 'Joining…',
    notNow: 'Not now',
    signIn: 'Sign in',
    invalid: {
      heading: 'Invite link not working',
      lead: "This invite link doesn't work any more. Ask for a new one.",
      back: 'Go to Boards',
    },
    alerts: {
      server: GENERIC_JOIN,
      unauthenticated: "You're signed out. Sign in, then open the link again.",
      offline: "You're offline. Join the board when you're back online.",
    },
    errorPage: { heading: "Couldn't open this invite link", lead: 'Something went wrong. Try again.', tryAgain: 'Try again' },
  },
} as const

export const BOARD_TEMPLATE_CHOICES: readonly BoardFormTemplate[] = ['weekly', 'plain', 'blind_swap', 'bingo']
export const BOARD_TIMER_CHOICES: readonly { minutes: number | null; label: string }[] = [
  { minutes: null, label: BOARD_COPY.form.timerLabels.off },
  { minutes: 60, label: BOARD_COPY.form.timerLabels.hour1 },
  { minutes: 180, label: BOARD_COPY.form.timerLabels.hours3 },
  { minutes: 1440, label: BOARD_COPY.form.timerLabels.hours24 },
]

// --- Dates: calendar days in the creator's zone, as `YYYY-MM-DD` strings -------------------------------------------

const DAY = 86_400_000
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/

function zoneParts(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(at)
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return { y: n('year'), m: n('month'), d: n('day'), h: n('hour'), min: n('minute'), s: n('second') }
}

const ymd = (utcMs: number) => new Date(utcMs).toISOString().slice(0, 10)
const todayMs = (now: Date, timeZone: string) => {
  const { y, m, d } = zoneParts(now, timeZone)
  return Date.UTC(y, m - 1, d)
}

/** The Ends date picker's first and last allowed day (`YYYY-MM-DD`): today to today + 30 days in the creator's zone. */
export function endsRange(now: Date, timeZone: string): { min: string; max: string } {
  const today = todayMs(now, timeZone)
  return { min: ymd(today), max: ymd(today + (BOARD_ENDS_MAX_DAYS - 1) * DAY) }
}

/** 23:59:59 local time on `date` (`YYYY-MM-DD`) in `timeZone` as an instant; null for anything that is not a real date. */
export function endsFromDate(date: string, timeZone: string): Date | null {
  const match = YMD.exec(date)
  if (!match) return null
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const wall = Date.UTC(y, m - 1, d, 23, 59, 59)
  if (ymd(wall) !== date) return null // 2026-02-30 rolls over: not a date
  // The zone's offset in force at that wall time; read it twice so a clock change on that day lands right.
  const offsetAt = (at: number) => {
    const p = zoneParts(new Date(at), timeZone)
    return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(at / 1000) * 1000
  }
  const first = wall - offsetAt(wall)
  return new Date(wall - offsetAt(first))
}

// --- State ------------------------------------------------------------------------------------------------------------

const weeklyEnds = (now: Date, timeZone: string) => ymd(todayMs(now, timeZone) + 7 * DAY)

export const initialBoardForm = (template: BoardFormTemplate, now: Date, timeZone: string): BoardFormState => ({
  template,
  challenge: 'same',
  assign: 'spin',
  name: '',
  chosen: [...DEFAULT_PROMPT_DECKS],
  target: null,
  shotsRequired: DEFAULT_SHOTS_REQUIRED,
  gridSize: 3,
  timerMinutes: null,
  endsDate: template === 'weekly' ? weeklyEnds(now, timeZone) : '',
  extraCredit: false,
})

/** Applies the template's Ends default only: entering Weekly fills an empty date, leaving Weekly clears it; the Challenge and assign choices are kept. */
export function setTemplate(s: BoardFormState, template: BoardFormTemplate, now: Date, timeZone: string): BoardFormState {
  if (s.template === template) return s
  if (template === 'weekly') return { ...s, template, endsDate: s.endsDate === '' ? weeklyEnds(now, timeZone) : s.endsDate }
  return { ...s, template, endsDate: s.template === 'weekly' ? '' : s.endsDate, extraCredit: false }
}

/** Turns extra credit on or off; only a Weekly board can have it. */
export const setExtraCredit = (s: BoardFormState, on: boolean): BoardFormState => (s.template === 'weekly' ? { ...s, extraCredit: on } : s)

/** What the create call sends: `true` only for Weekly with extra credit on, else null (the server draws the twist). */
export const extraCreditIntent = (s: BoardFormState): true | null => (s.template === 'weekly' && s.extraCredit ? true : null)

/** Same or Separate; nothing else changes, so a landed shared target comes back when Same is chosen again. */
export const setChallenge = (s: BoardFormState, challenge: BoardChallenge): BoardFormState => ({ ...s, challenge })

/** Photo Bingo's card size; nothing else changes. */
export const setGridSize = (s: BoardFormState, gridSize: BingoSize): BoardFormState => ({ ...s, gridSize })

/** How Separate targets are set; remembered while Same or Blind Swap is chosen. */
export const setAssign = (s: BoardFormState, assign: BoardAssign): BoardFormState => ({ ...s, assign })

/** Ticks or unticks a prompt deck; unticking the deck the landed target came from clears the target. */
export function toggleDeck(s: BoardFormState, slug: string): BoardFormState {
  const on = s.chosen.includes(slug)
  const ref = s.target ? parsePromptRef(s.target.ref) : null
  const clears = on && ref?.kind === 'builtin' && ref.deck === slug
  return { ...s, chosen: on ? s.chosen.filter((c) => c !== slug) : [...s.chosen, slug], target: clears ? null : s.target }
}

export const landTarget = (s: BoardFormState, drawn: Drawn): BoardFormState => ({ ...s, target: drawn })

/**
 * The form as B1 settings. Blind Swap is always separate with the swap assign mode; Separate sends the chosen assign mode and
 * no shared target (a landed one stays in the form). Extra credit stays null (the server draws it); `poolSize` is a stand-in, the server counts the real one.
 */
export const toSettings = (s: BoardFormState, timeZone: string): BoardSettings => {
  const swap = s.template === 'blind_swap'
  const bingo = s.template === 'bingo'
  const separate = !bingo && (swap || s.challenge === 'separate')
  return {
    name: s.name,
    template: s.template,
    targetMode: bingo ? 'grid' : separate ? 'separate' : 'same',
    assignMode: swap ? 'swap' : separate ? s.assign : null,
    sharedTarget: !bingo && !separate && s.target ? { ref: s.target.ref, text: s.target.text } : null,
    extraCredit: null,
    deckRefs: [...s.chosen],
    poolSize: 1,
    gridSize: bingo ? s.gridSize : null,
    shotsRequired: bingo ? DEFAULT_SHOTS_REQUIRED : s.shotsRequired, // the card is the goal; the field is hidden
    timerMinutes: s.timerMinutes,
    endsAt: endsFromDate(s.endsDate, timeZone),
  }
}

// --- Validation and copy ----------------------------------------------------------------------------------------------

const PAGE_ORDER: readonly BoardField[] = ['name', 'grid', 'challenge', 'decks', 'target', 'shots', 'timer', 'ends']
const RULE_FIELD: Partial<Record<BoardRule, BoardField>> = {
  name: 'name', grid_size: 'grid', pool_too_small: 'grid', assign_mode: 'challenge', decks: 'decks', shared_target: 'target', shots_required: 'shots', timer: 'timer', ends_at: 'ends',
}
const MONTH = (date: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(`${date}T00:00:00Z`))

/** Maps B1 rules to the form's fields and copy; rules the B4 form cannot produce raise the generic invalid alert. */
export function fieldErrors(rules: readonly BoardRule[], now: Date, timeZone: string): { fields: FieldErrors; alert: string | null } {
  const e = BOARD_COPY.form.errors
  const copy: Record<BoardField, string> = {
    name: e.name, grid: BOARD_COPY.form.poolTooFewServer, challenge: e.challenge, decks: e.decks, target: e.target, shots: e.shots, timer: e.timer,
    ends: `Choose a date from today to ${MONTH(endsRange(now, timeZone).max)}.`,
  }
  const fields: FieldErrors = {}
  let alert: string | null = null
  for (const rule of rules) {
    const field = RULE_FIELD[rule]
    if (field) fields[field] = copy[field]
    else alert = BOARD_COPY.form.alerts.invalid
  }
  return { fields, alert }
}

/** Checks the form with B1's rules (the same ones the server action runs) plus Weekly's required Ends. */
export function validateBoardForm(s: BoardFormState, now: Date, timeZone: string, poolCount?: number): BoardFormResult {
  const settings = toSettings(s, timeZone)
  // A form with no spin is fine (the server draws one), so B1 sees a stand-in target.
  const standIn = settings.targetMode === 'same' ? (settings.sharedTarget ?? { ref: 'x/x', text: 'x' }) : null
  // Bingo needs the client's distinct-prompt count; with no deck chosen the decks error speaks, not the card size.
  const pool = settings.gridSize === null ? 1 : s.chosen.length === 0 ? settings.gridSize ** 2 : Math.max(poolCount ?? settings.gridSize ** 2, 1)
  const checked = validateBoardSettings({ ...settings, sharedTarget: standIn, poolSize: pool }, now)
  const rules = checked.ok ? [] : checked.rules
  const { fields, alert } = fieldErrors(rules, now, timeZone)
  // Not read from the rules: B1 skips cross-field rules once a field (say the timer) fails to parse, and the card size should still speak.
  if (settings.gridSize !== null && s.chosen.length > 0 && poolCount !== undefined && poolCount < settings.gridSize ** 2) {
    fields.grid = poolTooFew(poolCount, settings.gridSize)
  }
  if (s.endsDate === '') {
    if (s.template === 'weekly') fields.ends = BOARD_COPY.form.errors.endsEmpty
  } else if (settings.endsAt === null) {
    fields.ends = fieldErrors(['ends_at'], now, timeZone).fields.ends
  }
  const first = PAGE_ORDER.find((f) => fields[f])
  if (!first) return { ok: true, settings }
  return { ok: false, fields, alert, first }
}

/** Alert for a failed create. A join-only code cannot come from create, so it reads like any unexpected error. */
export function boardErrorCopy(error: BoardError | 'offline'): string {
  const a = BOARD_COPY.form.alerts
  switch (error) {
    case 'invalid': return a.invalid
    case 'limit_reached': return a.limit
    case 'unauthenticated': return a.unauthenticated
    case 'forbidden': return a.forbidden
    case 'offline': return a.offline
    default: return a.server
  }
}

/** Alert for a failed join; `board_code_invalid` swaps the page to its invalid view instead of reaching here. */
export function joinErrorCopy(error: BoardError | 'offline'): string {
  const a = BOARD_COPY.join.alerts
  return error === 'unauthenticated' ? a.unauthenticated : error === 'offline' ? a.offline : a.server
}

/** Alert for a failed link regeneration. */
export function regenerateErrorCopy(error: BoardError | 'offline'): string {
  const a = BOARD_COPY.sheet.alerts
  switch (error) {
    case 'forbidden': return a.forbidden
    case 'offline': return a.offline
    case 'unauthenticated': return a.unauthenticated
    default: return a.server
  }
}

const different = (n: number) => `${n} different ${n === 1 ? 'prompt' : 'prompts'}`

/** Under the decks: what they hold and what the card needs (live, no error styling). */
export const poolHelper = (count: number, size: BingoSize): string =>
  count === 0 ? BOARD_COPY.form.poolNoDecks : `Your decks have ${different(count)}. A ${size} × ${size} card needs ${size ** 2}.`

/** The Card size error when the client counts too few prompts. */
export const poolTooFew = (count: number, size: BingoSize): string =>
  `Your decks have ${different(count)}, and a ${size} × ${size} card needs ${size ** 2}. Add a deck${size === 5 ? ' or choose 3 × 3' : ''}.`

export const memberLabel = (members: number): string => `${members} ${members === 1 ? 'member' : 'members'}`

const META_KIND: Record<BoardMetaKind, string> = { same: 'same target', separate: 'separate targets', swap: 'Blind Swap', bingo: 'Photo Bingo' }

/** "4 members · same target · 3 shots each"; the middle part names the Board's kind. Photo Bingo ends with its card size instead of shots each. */
export const boardMeta = (members: number, shotsRequired: number, kind: BoardMetaKind, gridSize?: number): string =>
  kind === 'bingo'
    ? `${memberLabel(members)} · ${META_KIND[kind]} · ${gridSize} × ${gridSize}`
    : `${memberLabel(members)} · ${META_KIND[kind]} · ${shotsRequired} ${shotsRequired === 1 ? 'shot' : 'shots'} each`
