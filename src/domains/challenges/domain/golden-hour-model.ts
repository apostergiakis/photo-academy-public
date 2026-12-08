import { sunDay, type Interval, type SunDay } from './sun'

type Zone = { zone: string; lat: number; lon: number; label: string }
type Input = { exact: { lat: number; lon: number } | null; session: string | null; saved: string | null; browser: string | null }
type WindowName = 'Blue hour' | 'Golden hour'

export type Position =
  | { kind: 'exact' | 'session' | 'saved' | 'browser'; zone: string; label: string; lat: number; lon: number }
  | { kind: 'none' }
export type SunView = {
  next: string | null
  rows: { group: 'Morning' | 'Evening'; name: WindowName; value: string }[]
  polar: string | null
  position: string | null
  approx: boolean
}

export const SUN_COPY = {
  title: 'Golden and blue hour',
  approx: ' · approx.',
  noneToday: 'None today',
  noWindow: 'No golden or blue hour here today.',
  unknownZone: "Choose your timezone to see today's golden and blue hour.",
  polar: { day: "The sun doesn't set here today.", night: "The sun doesn't rise here today." },
  exact: 'Use my exact location',
  locating: 'Locating…',
  stopExact: 'Stop using my location',
  changeZone: 'Change timezone',
  zoneLabel: 'Timezone',
  chooseZone: 'Choose a timezone',
  save: 'Save as my home zone',
  saving: 'Saving…',
  isHome: 'This is your home zone.',
  clear: 'Clear home zone',
  clearing: 'Clearing…',
  done: 'Done',
  notice: {
    denied: 'Location is blocked for this site, so the times use your timezone.',
    unavailable: "Couldn't get your location, so the times use your timezone.",
  },
} as const

const SOURCES = ['session', 'saved', 'browser'] as const

/** Where the times are for: exact (in memory) > session pick > saved Home zone > browser zone > unknown. Unlisted names are skipped. */
export function resolvePosition(input: Input, lookup: (name: unknown) => Zone | null): Position {
  for (const kind of SOURCES) {
    const z = lookup(input[kind])
    if (!z) continue
    // Exact keeps the zone in effect for formatting; only the coordinates change.
    return input.exact ? { kind: 'exact', zone: z.zone, label: z.label, ...input.exact } : { kind, zone: z.zone, label: z.label, lat: z.lat, lon: z.lon }
  }
  return { kind: 'none' }
}

const formatters = new Map<string, Intl.DateTimeFormat>()
function format(zone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = zone + JSON.stringify(options)
  let f = formatters.get(key)
  if (!f) formatters.set(key, (f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', ...options })))
  return f
}
const hm = (d: Date, zone: string) => format(zone, { hour: '2-digit', minute: '2-digit' }).format(d)

/** Today's civil date in a zone, so the windows are the ones for the learner's local day. */
function civilDate(now: Date, zone: string) {
  const p = Object.fromEntries(format(zone, { year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now).map((x) => [x.type, Number(x.value)]))
  return { year: p.year ?? 1970, month: p.month ?? 1, day: p.day ?? 1 }
}

/**
 * The sun day whose solar noon falls on the civil date in the zone. sunDay anchors on the date at the longitude, which is a
 * day off for zones more than 12 h from their longitude (Apia, Kiritimati), so try the neighbouring dates too.
 */
function zonedSunDay(date: { year: number; month: number; day: number }, p: { zone: string; lat: number; lon: number }): SunDay {
  for (const k of [0, -1, 1]) {
    const t = new Date(Date.UTC(date.year, date.month - 1, date.day + k))
    const day = sunDay({ year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }, p.lat, p.lon)
    const c = civilDate(day.solarNoon, p.zone)
    if (c.year === date.year && c.month === date.month && c.day === date.day) return day
  }
  return sunDay(date, p.lat, p.lon)
}

const POSITION_LINE = {
  browser: "from your browser's timezone",
  saved: 'your home zone',
  session: 'picked for this visit',
} as const

/** What the card shows at `now` for a position: the next window, the four rows, a polar note and the position line. */
export function sunView(p: Position, now: Date): SunView {
  if (p.kind === 'none') return { next: SUN_COPY.unknownZone, rows: [], polar: null, position: null, approx: true }
  const approx = p.kind !== 'exact'
  const sfx = approx ? SUN_COPY.approx : ''
  const date = civilDate(now, p.zone)
  const today = zonedSunDay(date, p)
  const range = (w: Interval) => `${hm(w.start, p.zone)}–${hm(w.end, p.zone)}`
  const windows = (d: SunDay): [WindowName, Interval | null][] => [
    ['Blue hour', d.blueMorning], ['Golden hour', d.goldenMorning], ['Golden hour', d.goldenEvening], ['Blue hour', d.blueEvening],
  ]
  const rows = windows(today).map(([name, w], i) => ({
    group: i < 2 ? ('Morning' as const) : ('Evening' as const),
    name,
    value: w ? range(w) : SUN_COPY.noneToday,
  }))

  const todays = windows(today).filter((x): x is [WindowName, Interval] => x[1] !== null)
  const upcoming = todays.find(([, w]) => w.end.getTime() > now.getTime()) // an end instant is exclusive
  let next: string
  if (upcoming) {
    const [name, w] = upcoming
    next = w.start.getTime() <= now.getTime() ? `${name} now, until ${hm(w.end, p.zone)}${sfx}` : `${name} ${range(w)}${sfx}`
  } else if (todays.length === 0) {
    next = SUN_COPY.noWindow
  } else {
    // Day over: name tomorrow's first window (the civil date + 1, via UTC so month ends roll over).
    const t = new Date(Date.UTC(date.year, date.month - 1, date.day + 1))
    const first = windows(zonedSunDay({ year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }, p)).find((x): x is [WindowName, Interval] => x[1] !== null)
    next = first ? `${first[0]} tomorrow ${range(first[1])}${sfx}` : SUN_COPY.noWindow
  }

  const position = p.kind === 'exact' ? `For your location, rounded to about 10 km. Not saved. Times in ${p.label} time.` : `Approx. for ${p.label}, ${POSITION_LINE[p.kind]}.`
  return { next, rows, polar: today.polar ? SUN_COPY.polar[today.polar] : null, position, approx }
}

/** Which notice a geolocation error code gets: 1 is denied, anything else unavailable. */
export function locationNotice(code: 1 | 2 | 3): 'denied' | 'unavailable' {
  return code === 1 ? 'denied' : 'unavailable'
}

/** The polite status line after a zone change, exact location, save or clear. */
export function statusFor(event: 'zone' | 'exact' | 'saved' | 'cleared', p: Position): string {
  const label = p.kind === 'none' ? 'your timezone' : p.label
  if (event === 'zone') return `Times updated for ${label}.`
  if (event === 'exact') return 'Times updated for your location.'
  if (event === 'saved') return `Saved. ${label} is your home zone.`
  return p.kind === 'none' ? "Home zone cleared. Choose a timezone to see today's times." : "Home zone cleared. Times follow your browser's timezone."
}

/** The alert for a failed save or clear; null when it worked. */
export function alertFor(r: 'saved' | 'cleared' | 'error' | 'offline', op: 'save' | 'clear'): string | null {
  if (r === 'error') return `Couldn't ${op} your home zone. Try again.`
  if (r === 'offline') return `You're offline, so your home zone wasn't ${op === 'save' ? 'saved' : 'cleared'}. Times still work. Try again when you're connected.`
  return null
}

/** Save is for a picked zone that is not already the Home zone. */
export function canSave(selected: string | null, saved: string | null): boolean {
  return selected !== null && selected !== saved
}

export type CardState = {
  saved: string | null
  session: string | null // this visit only; nothing is stored
  exact: { lat: number; lon: number } | null
  panel: boolean | null // null: open only while the zone is unknown
  pending: 'locating' | 'saving' | 'clearing' | null
  requestId: number // the latest location, zone, save or clear action wins
  notice: 'denied' | 'unavailable' | null
  alert: 'saved' | 'cleared' | 'error' | 'offline' | null
  alertOp: 'save' | 'clear' | null // which action the alert is about
  note: 'zone' | 'exact' | 'saved' | 'cleared' | null // the last confirmation; the status line is derived from it
}
export type CardEvent =
  | { type: 'exactRequested' }
  | { type: 'exactResult'; requestId: number; result: { status: 'ok'; lat: number; lon: number } | { status: 'denied' | 'unavailable' } }
  | { type: 'exactStopped' }
  | { type: 'zonePicked'; zone: string }
  | { type: 'saveStarted' }
  | { type: 'saveDone'; requestId: number; zone: string }
  | { type: 'saveFailed'; requestId: number; online: boolean }
  | { type: 'clearStarted' }
  | { type: 'clearDone'; requestId: number }
  | { type: 'clearFailed'; requestId: number; online: boolean }
  | { type: 'panelToggled'; open: boolean }
export const initialCardState: CardState = { saved: null, session: null, exact: null, panel: null, pending: null, requestId: 0, notice: null, alert: null, alertOp: null, note: null }

/** The card's interaction state machine: a result applies only if it is still the latest request (latest wins). */
export function cardReducer(state: CardState, event: CardEvent): CardState {
  const fail = (online: boolean, alertOp: 'save' | 'clear') => ({ ...state, alertOp, pending: null, alert: online ? ('error' as const) : ('offline' as const) })
  switch (event.type) {
    case 'exactRequested':
      return { ...state, pending: 'locating', alert: null, requestId: state.requestId + 1 }
    case 'exactResult':
      if (event.requestId !== state.requestId) return state
      return event.result.status === 'ok'
        ? { ...state, pending: null, exact: { lat: event.result.lat, lon: event.result.lon }, notice: null, note: 'exact' }
        : { ...state, pending: null, notice: event.result.status, note: null }
    case 'exactStopped':
      return state.exact ? { ...state, exact: null, notice: null, note: 'zone' } : state
    case 'zonePicked':
      return { ...state, requestId: state.requestId + 1, pending: state.pending === 'locating' ? null : state.pending, session: event.zone, exact: null, alert: null, panel: true, notice: null, note: 'zone' }
    case 'saveStarted':
      return { ...state, pending: 'saving', alert: null, requestId: state.requestId + 1 }
    case 'saveDone':
      // A zone picked while the save was in flight is newer than this one and stays.
      return { ...state, saved: event.zone, session: event.requestId === state.requestId ? null : state.session, pending: null, notice: null, note: 'saved' }
    case 'clearStarted':
      return { ...state, pending: 'clearing', alert: null, requestId: state.requestId + 1 }
    case 'clearDone': {
      const latest = event.requestId === state.requestId
      return { ...state, saved: null, session: latest ? null : state.session, exact: null, pending: null, notice: null, note: 'cleared' }
    }
    case 'saveFailed':
      return fail(event.online, 'save')
    case 'clearFailed':
      return fail(event.online, 'clear')
    case 'panelToggled':
      return { ...state, panel: event.open }
  }
}
