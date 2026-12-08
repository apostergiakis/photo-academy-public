import { parsePromptRef } from './decks'
import { draw, drawModifier, type DrawDeck, type Drawn } from './draw'
import type { SpinBody } from './spin-body'
import { timerEndsAt, timerState, type TimerChoice } from './timer'

// Pure UI state for the spin page (design spec S4 §3 to §5, §9). Random, ids, time and zone are injected.

/** Decks chosen on a visit with no history: the prompt decks, then the twist deck. */
export const DEFAULT_PROMPT_DECKS = ['subjects', 'colours'] as const
export const DEFAULT_TWIST_DECKS = ['modifiers'] as const

export const SPIN_COPY = {
  title: 'Spin · Photo Academy',
  leadFirst: 'A spin picks one thing for you to photograph. Tap Spin, then go out and shoot it.',
  leadReturning: 'Pick decks, spin, go shoot.',
  idlePrompt: 'Your prompt lands here',
  idleTwist: 'Your twist lands here',
  addTwist: 'Add a twist',
  addTwistHint: 'e.g. "Shoot from ground level"',
  removeTwist: 'Remove twist',
  changeDecks: 'Change decks',
  promptDecks: 'Prompt decks',
  twistDecks: 'Twist decks',
  done: 'Done',
  timer: 'Timer',
  timerChips: [['off', 'Off'], ['15m', '15 min'], ['1h', '1 hour'], ['today', 'Today']] as const,
  spin: 'Spin',
  spinAgain: 'Spin again',
  shoot: 'Shoot this',
  saving: 'Saving…',
  noDecks: 'Choose at least one deck to spin.',
  twistOnly: 'Twist decks only add a twist. Choose a prompt deck to spin.',
  twistNoDeck: 'Choose a twist deck, or remove the twist.',
  nothingLeft: 'No prompts left in these decks. Choose more decks.',
  lessonLink: 'Open the lesson',
  activeSpin: 'Active spin',
  resume: 'Resume',
  recentSpins: 'Recent spins',
  noSpins: 'No spins yet. Your spins show here after you tap Shoot this.',
  recentFailed: "Couldn't load your recent spins. Reload to try again.",
  timesUp: "Time's up",
  timesUpStatus: "Time's up.",
  signIn: 'Sign in',
  notFoundTitle: 'Spin not found',
  notFoundLead: "This spin doesn't exist or isn't available.",
  errorTitle: "Couldn't load this spin",
  errorLead: 'Something went wrong loading this spin. Try again, or go back to Spin.',
  tryAgain: 'Try again',
  backToSpin: 'Back to Spin',
  saveErrors: {
    rate_limited: "You've saved a lot of spins this hour. Wait a while, then tap Shoot this again.",
    invalid: "This prompt couldn't be saved. Spin again for a new one.",
    unauthenticated: "You're signed out. Sign in, then spin again.",
    forbidden: "Couldn't save this spin. Reload the page and try again.",
    server_error: "Couldn't save this spin. Try again in a moment.",
    no_owner: 'Sign in once while online to save spins on this phone. You can still go shoot this one.',
    store_failed: "Couldn't save this spin on this phone. Free up some space, then tap Shoot this again.",
  },
  saved: 'Saved',
  queued: "Saved on this phone. Syncs when you're back online.",
  offlineLeadNone: "Spin a built-in deck, then go shoot it. Your own decks appear when you're online.",
  offlineLeadOwn: 'Spin a deck, then go shoot it.',
} as const

export type ReelPhase = 'idle' | 'spinning' | 'landed'
export type Reel = { phase: ReelPhase; drawn: Drawn | null; motion: 'spin' | 'fade' }
export type SaveError = 'rate_limited' | 'invalid' | 'unauthenticated' | 'forbidden' | 'server_error' | 'no_owner' | 'store_failed'
export type SpinModel = {
  /** Chosen deck slugs of both kinds, in the order they were chosen (captions follow it). */
  chosen: readonly string[]
  twistOn: boolean
  timer: TimerChoice
  /** Client id of the landed draw; every Shoot this attempt reuses it so a retry stores one row. */
  id: string | null
  prompt: Reel
  twist: Reel
  save: { status: 'idle' } | { status: 'saving' } | { status: 'queued' } | { status: 'error'; error: SaveError }
  /** What the polite status region reads; set when a reel lands, null until then. */
  announce: 'both' | 'prompt' | 'twist' | null
  /** A draw found no Prompt left; cleared when the decks change. */
  nothingLeft: boolean
  /** The id source of a spin in flight: the id is minted when the prompt lands, not when Spin is pressed. */
  pendingId: (() => string) | null
}
export type SpinOpts = { random: () => number; reducedMotion: boolean; newId: () => string }
type DeckInfo = { slug: string; title: string; kind: 'prompt' | 'modifier' }

const IDLE: Reel = { phase: 'idle', drawn: null, motion: 'spin' }

export const initialSpinModel = (): SpinModel => ({
  chosen: [...DEFAULT_PROMPT_DECKS, ...DEFAULT_TWIST_DECKS],
  twistOn: false,
  timer: 'off',
  id: null,
  prompt: IDLE,
  twist: IDLE,
  save: { status: 'idle' },
  announce: null,
  nothingLeft: false,
  pendingId: null,
})

const busy = (m: SpinModel) => m.prompt.phase === 'spinning' || m.twist.phase === 'spinning' || m.save.status === 'saving'
const chosenOf = <T extends { slug: string; kind: DeckInfo['kind'] }>(m: SpinModel, decks: readonly T[], kind?: DeckInfo['kind']) =>
  decks.filter((d) => m.chosen.includes(d.slug) && (kind === undefined || d.kind === kind))

/** Why Spin is blocked, or null. A missing prompt deck wins over a missing twist deck. */
function blockReason(m: SpinModel, decks: readonly { slug: string; kind: DeckInfo['kind'] }[]): string | null {
  if (chosenOf(m, decks, 'prompt').length === 0) return chosenOf(m, decks, 'modifier').length > 0 ? SPIN_COPY.twistOnly : SPIN_COPY.noDecks
  if (m.twistOn && chosenOf(m, decks, 'modifier').length === 0) return SPIN_COPY.twistNoDeck
  return m.nothingLeft ? SPIN_COPY.nothingLeft : null
}

/** Chooses or unchooses a deck; a landed draw is never redrawn. Ignored while saving. */
export function toggleDeck(m: SpinModel, slug: string): SpinModel {
  if (m.save.status === 'saving') return m
  const chosen = m.chosen.includes(slug) ? m.chosen.filter((s) => s !== slug) : [...m.chosen, slug]
  return { ...m, chosen, nothingLeft: false }
}

export const setTimer = (m: SpinModel, timer: TimerChoice): SpinModel => (m.save.status === 'saving' ? m : { ...m, timer })

const landed = (drawn: Drawn, motion: Reel['motion']): Reel => ({ phase: 'landed', drawn, motion })
const spinning = (drawn: Drawn): Reel => ({ phase: 'spinning', drawn, motion: 'spin' })

/** Draws a prompt (and a twist when it is on). Reduced motion lands at once with a fade; otherwise the reels spin until `settle`. */
export function spin(m: SpinModel, decks: readonly DrawDeck[], o: SpinOpts): SpinModel {
  if (busy(m) || blockReason(m, decks) !== null) return m
  const pool = chosenOf(m, decks)
  const prompt = draw(pool, o)
  const twist = m.twistOn ? drawModifier(pool, o) : null
  const clear = { save: { status: 'idle' } } as const
  if (!prompt || (m.twistOn && !twist)) return { ...m, ...clear, nothingLeft: true }
  if (o.reducedMotion) {
    return {
      ...m, ...clear, nothingLeft: false, id: o.newId(), pendingId: null, announce: twist ? 'both' : 'prompt',
      prompt: landed(prompt, 'fade'), twist: twist ? landed(twist, 'fade') : IDLE,
    }
  }
  return {
    ...m, ...clear, nothingLeft: false, id: null, pendingId: o.newId, announce: null,
    prompt: spinning(prompt), twist: twist ? spinning(twist) : IDLE,
  }
}

/** Lands the reels that are spinning; the prompt landing mints the id and sets the announcement. */
export function settle(m: SpinModel): SpinModel {
  const promptSpun = m.prompt.phase === 'spinning'
  const twistSpun = m.twist.phase === 'spinning'
  if (!promptSpun && !twistSpun) return m
  return {
    ...m,
    id: promptSpun ? (m.pendingId?.() ?? m.id) : m.id,
    pendingId: null,
    announce: promptSpun ? (m.twistOn && m.twist.drawn ? 'both' : 'prompt') : 'twist',
    prompt: promptSpun ? { ...m.prompt, phase: 'landed' } : m.prompt,
    twist: twistSpun ? { ...m.twist, phase: 'landed' } : m.twist,
  }
}

/** Turns the twist on. After a landing it draws now (only the twist reel moves); before one the reel waits for Spin. */
export function addTwist(m: SpinModel, decks: readonly DrawDeck[], o: SpinOpts): SpinModel {
  if (m.twistOn || busy(m)) return m
  const on = { ...m, twistOn: true, save: { status: 'idle' } } as const
  if (m.prompt.phase !== 'landed') return on
  const drawn = drawModifier(chosenOf(m, decks), o)
  if (!drawn) return on
  return o.reducedMotion
    ? { ...on, twist: landed(drawn, 'fade'), announce: 'twist' }
    : { ...on, twist: spinning(drawn), announce: null }
}

/** Turns the twist off and drops its draw; the landed prompt stays. */
export function removeTwist(m: SpinModel): SpinModel {
  if (!m.twistOn || busy(m)) return m
  return { ...m, twistOn: false, twist: IDLE, save: { status: 'idle' }, announce: m.prompt.phase === 'landed' ? 'prompt' : null }
}

export const startSave = (m: SpinModel): SpinModel => (m.save.status === 'saving' ? m : { ...m, save: { status: 'saving' } })
export const saveFailed = (m: SpinModel, error: SaveError): SpinModel => ({ ...m, save: { status: 'error', error } })
/** The spin is saved on this device and syncs later (S7). The draw stays; Shoot this reads Saved and is off. */
export const saveQueued = (m: SpinModel): SpinModel => ({ ...m, save: { status: 'queued' } })

/** Where Shoot this goes: a network save, the device queue, or nowhere (offline page with no known account). */
export function shootPlan(c: { mode: 'warm' | 'offline'; onLine: boolean; owner: string | null }): 'fetch' | 'enqueue' | 'no_owner' {
  if (c.mode === 'offline') return c.owner === null ? 'no_owner' : 'enqueue'
  return c.onLine ? 'fetch' : 'enqueue'
}

/** What one Shoot this attempt came to. The caller navigates only on `saved`, so a navigation failure can never queue. */
export type ShootOutcome = { kind: 'saved'; id: string } | { kind: 'queued' } | { kind: 'error'; error: SaveError }

/**
 * Runs one Shoot this: saves over the network, or in the device queue when there is no connection. An answer from the
 * server is final (never queued); a lost connection queues the same body, and its id makes a replay store one row.
 */
export async function shootSpin<B extends { id: string }>(c: {
  mode: 'warm' | 'offline'
  onLine: boolean
  owner: string | null
  body: B
  post: (body: B) => Promise<{ status: number } | 'offline'>
  enqueue: (body: B) => Promise<void>
}): Promise<ShootOutcome> {
  const plan = shootPlan(c)
  if (plan === 'no_owner') return { kind: 'error', error: 'no_owner' }
  const queue = async (): Promise<ShootOutcome> => {
    try {
      await c.enqueue(c.body)
      return { kind: 'queued' }
    } catch {
      return { kind: 'error', error: 'store_failed' }
    }
  }
  if (plan === 'enqueue') return queue()
  const res = await c.post(c.body).catch(() => 'offline' as const)
  if (res === 'offline') return queue()
  return res.status >= 200 && res.status < 300 ? { kind: 'saved', id: c.body.id } : { kind: 'error', error: saveErrorFor(res) }
}

/** The offline page's line under its heading: it mentions own decks only while none are cached. */
export const offlineLead = (ownDeckCount: number): string => (ownDeckCount === 0 ? SPIN_COPY.offlineLeadNone : SPIN_COPY.offlineLeadOwn)

/** After a successful save: open the new spin, then refresh so the (app) layout re-reads spins for the upload sheet. */
export function finishSpinSave(router: { push: (href: string) => void; refresh: () => void }, spinId: string): void {
  router.push(`/spin/${spinId}`)
  router.refresh()
}

/** Maps the POST /api/spins outcome to the error the page shows; anything unexpected reads as a server error. */
export function saveErrorFor(r: { status: number }): SaveError {
  switch (r.status) {
    case 400: return 'invalid'
    case 401: return 'unauthenticated'
    case 403: return 'forbidden'
    case 429: return 'rate_limited'
    default: return 'server_error'
  }
}

/** The POST /api/spins body for the landed draw; null until one has landed. `now` is this attempt, so the timer starts at save. */
export function spinBody(m: SpinModel, c: { owner: string; now: Date; timeZone: string }): SpinBody | null {
  const { id, prompt, twist } = m
  if (id === null || prompt.phase !== 'landed' || !prompt.drawn) return null
  if (m.twistOn && (twist.phase !== 'landed' || !twist.drawn)) return null
  const ends = timerEndsAt(c.now, m.timer, c.timeZone)
  return {
    id,
    owner: c.owner,
    promptRef: prompt.drawn.ref,
    promptText: prompt.drawn.text,
    ...(m.twistOn && twist.drawn ? { modifierRef: twist.drawn.ref, modifierText: twist.drawn.text } : {}),
    spunAt: c.now.toISOString(),
    ...(ends ? { timerEndsAt: ends.toISOString() } : {}),
  }
}

const captionOf = (m: SpinModel, decks: readonly DeckInfo[], kind: DeckInfo['kind']) =>
  deckCaption(m.chosen.flatMap((slug) => decks.find((d) => d.slug === slug && d.kind === kind)?.title ?? []))

/** Everything the page shows that depends on the model: labels, captions, what is enabled, and why not. */
export function spinView(m: SpinModel, decks: readonly DeckInfo[], opts: { offline?: boolean } = {}) {
  const reason = blockReason(m, decks)
  const isLanded = m.prompt.phase === 'landed'
  const failure = m.save.status === 'error' ? m.save.error : null
  const p = m.prompt.drawn?.text
  const t = m.twist.drawn?.text
  const said = { both: `Your prompt: ${p}. Twist: ${t}.`, prompt: `Your prompt: ${p}.`, twist: `Twist: ${t}.` }
  return {
    spinLabel: isLanded ? SPIN_COPY.spinAgain : SPIN_COPY.spin,
    canSpin: reason === null && !busy(m),
    canShoot:
      isLanded && m.id !== null && !busy(m) && m.save.status !== 'queued' && failure !== 'invalid' && failure !== 'no_owner' &&
      (!m.twistOn || (m.twist.phase === 'landed' && chosenOf(m, decks, 'modifier').length > 0)),
    blockReason: reason,
    promptCaption: `Prompt · ${captionOf(m, decks, 'prompt')}`,
    twistCaption: m.twistOn ? `Twist · ${captionOf(m, decks, 'modifier')}` : null,
    announcement: m.announce ? said[m.announce] : '',
    // The lesson page is not cached, so the offline page has no link to it.
    lessonSlug: (!opts.offline && isLanded && m.prompt.drawn?.lessonSlug) || null,
    saveLabel: m.save.status === 'saving' ? SPIN_COPY.saving : m.save.status === 'queued' ? SPIN_COPY.saved : SPIN_COPY.shoot,
    queuedMessage: m.save.status === 'queued' ? SPIN_COPY.queued : null,
    errorMessage: failure ? SPIN_COPY.saveErrors[failure] : null,
  }
}

/** Lead line under the heading: the explanation on first use, a short nudge after. */
export const leadFor = (spinCount: number): string => (spinCount === 0 ? SPIN_COPY.leadFirst : SPIN_COPY.leadReturning)

/** One or two titles joined; three or more "A, B and n more"; none "No decks chosen". */
export function deckCaption(titles: readonly string[]): string {
  if (titles.length === 0) return 'No decks chosen'
  if (titles.length <= 2) return titles.join(', ')
  return `${titles[0]}, ${titles[1]} and ${titles.length - 2} more`
}

/** Landed text size class: up to 24 characters short, up to 60 medium, longer long. */
export const promptSize = (text: string): 'short' | 'medium' | 'long' => (text.length <= 24 ? 'short' : text.length <= 60 ? 'medium' : 'long')

/** Splits text around the first occurrence of `emphasis` (a lesson title) so only that part is italicised. */
export function promptParts(text: string, emphasis?: string): { text: string; em: boolean }[] {
  const at = emphasis ? text.indexOf(emphasis) : -1
  if (!emphasis || at < 0) return [{ text, em: false }]
  return [
    { text: text.slice(0, at), em: false },
    { text: emphasis, em: true },
    { text: text.slice(at + emphasis.length), em: false },
  ].filter((part) => part.text !== '')
}

/** The newest spin whose timer is still running at `now`: the card pinned above the reel. */
export function activeSpin<T extends { spun_at: string; timer_ends_at: string | null }>(spins: readonly T[], now: Date): T | null {
  const running = spins.filter((s) => timerState(s.timer_ends_at === null ? null : new Date(s.timer_ends_at), now).kind === 'running')
  return running.reduce<T | null>((best, s) => (best === null || Date.parse(s.spun_at) > Date.parse(best.spun_at) ? s : best), null)
}

/** "42:17 left", "3:12:05 left" (remaining time rounded up to the second), "Time's up", or null when untimed. */
export function countdownLabel(endsAt: Date | null, now: Date): string | null {
  const state = timerState(endsAt, now)
  if (state.kind === 'none') return null
  if (state.kind === 'ended') return SPIN_COPY.timesUp
  const secs = Math.ceil(state.msLeft / 1000)
  const [h, m, s] = [Math.floor(secs / 3600), Math.floor((secs % 3600) / 60), secs % 60]
  const two = (n: number) => String(n).padStart(2, '0')
  return `${h > 0 ? `${h}:${two(m)}` : m}:${two(s)} left`
}

/** Spins do not store the timer choice, so the label comes from the duration (open question 3). */
export function spinTimerLabel(spunAt: Date, endsAt: Date | null): '15 min' | '1 hour' | 'Today' | null {
  if (endsAt === null) return null
  const minutes = (endsAt.getTime() - spunAt.getTime()) / 60_000
  return minutes === 15 ? '15 min' : minutes === 60 ? '1 hour' : 'Today'
}

const dayNumber = (at: Date, timeZone: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(at).map((x) => [x.type, Number(x.value)]))
  return Date.UTC(p.year ?? 0, (p.month ?? 1) - 1, p.day ?? 1) / 86_400_000
}

/** Today, Yesterday, a weekday (2 to 6 days back), "12 October", or "12 October 2025", by the learner's calendar day. */
export function spinDateLabel(at: Date, now: Date, timeZone: string): string {
  const days = dayNumber(now, timeZone) - dayNumber(at, timeZone)
  if (days <= 0) return 'Today' // a future date is device clock skew (the DB allows 5 minutes)
  if (days === 1) return 'Yesterday'
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone, ...o }).format(at)
  if (days < 7) return fmt({ weekday: 'long' })
  const sameYear = fmt({ year: 'numeric' }) === new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric' }).format(now)
  return fmt(sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })
}

/** `/learn/<course>/<lesson>` for a lessons-deck ref whose lesson is still in the catalog; otherwise null. */
export function lessonHref(promptRef: string, lessonSlugs: ReadonlySet<string>): string | null {
  const ref = parsePromptRef(promptRef)
  if (ref?.kind !== 'builtin' || !ref.key.includes('--')) return null
  const lesson = ref.key.replaceAll('--', '/')
  return lessonSlugs.has(lesson) ? `/learn/${lesson}` : null
}
