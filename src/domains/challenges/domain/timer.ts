import { TIMER_MAX_HOURS } from './limits'

export type TimerChoice = 'off' | '15m' | '1h' | 'today'
export type TimerState = { kind: 'none' } | { kind: 'running'; msLeft: number } | { kind: 'ended' }

const MINUTE = 60_000
const formatters = new Map<string, Intl.DateTimeFormat>()

/** The wall-clock fields of an instant in a zone, as the number of ms since the epoch they would be in UTC. */
function wallClock(ms: number, timeZone: string): number {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
    formatters.set(timeZone, f)
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]))
  return Date.UTC(p.year ?? 0, (p.month ?? 1) - 1, p.day ?? 1, p.hour, p.minute, p.second)
}

/** The instant a zone's wall clock reads `wall` (a UTC-style ms); two passes settle across a DST change. */
function fromWallClock(wall: number, timeZone: string): number {
  const offset = (t: number) => wallClock(t, timeZone) - Math.floor(t / 1000) * 1000
  const first = wall - offset(wall)
  return wall - offset(first)
}

/**
 * When a timer started at `spunAt` ends; null for 'off'. 'today' is the next local midnight in `timeZone`, capped at
 * TIMER_MAX_HOURS because the DB rejects longer timers (a 25 h fall-back day ends up to 1 h before midnight).
 */
export function timerEndsAt(spunAt: Date, choice: TimerChoice, timeZone: string): Date | null {
  const start = spunAt.getTime()
  if (choice === 'off') return null
  if (choice === '15m') return new Date(start + 15 * MINUTE)
  if (choice === '1h') return new Date(start + 60 * MINUTE)
  const localDay = Math.floor(wallClock(start, timeZone) / 86_400_000) * 86_400_000
  const midnight = fromWallClock(localDay + 86_400_000, timeZone)
  return new Date(Math.min(midnight, start + TIMER_MAX_HOURS * 60 * MINUTE))
}

/** Where a timer stands at `now`: none (untimed), running with the ms left, or ended (at or past the end). */
export function timerState(endsAt: Date | null, now: Date): TimerState {
  if (endsAt === null) return { kind: 'none' }
  const msLeft = endsAt.getTime() - now.getTime()
  return msLeft > 0 ? { kind: 'running', msLeft } : { kind: 'ended' }
}

/**
 * What the polite status region says about a timer: "Time's up." only for a readout that owns the region and watched
 * the timer run out. `runningAtMount` comes from the client clock, so a page that loads already ended stays silent.
 */
export function endAnnouncement(runningAtMount: boolean, state: TimerState, announces: boolean): string | null {
  return announces && runningAtMount && state.kind === 'ended' ? "Time's up." : null
}

/**
 * Whether a shot was taken outside its spin's timer window (DL-0033): t = takenAt ?? createdAt, flagged unless
 * spunAt <= t <= timerEndsAt (inclusive); a spin with no timer never flags. All values are ISO 8601 strings.
 */
export function outsideTime(
  shot: { takenAt: string | null; createdAt: string },
  spin: { spunAt: string; timerEndsAt: string | null },
): boolean {
  if (spin.timerEndsAt === null) return false
  const t = Date.parse(shot.takenAt ?? shot.createdAt)
  return t < Date.parse(spin.spunAt) || t > Date.parse(spin.timerEndsAt)
}
