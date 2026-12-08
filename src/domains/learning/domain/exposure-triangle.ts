export type Setting = 'aperture' | 'shutter' | 'iso'
export type Choice = { label: string; effect: string }
export type ExposureState = { a: number; s: number; i: number }
export type Note = { partner: Setting; label: string; clamped: boolean }

const choices = (rows: readonly (readonly [string, string])[]): readonly Choice[] => rows.map(([label, effect]) => ({ label, effect }))

// Whole stops in slider order. Effect words are taught values (spec V2 §11.4).
export const APERTURES = choices([
  ['f/4', 'shallowest depth of field'],
  ['f/5.6', 'shallow depth of field'],
  ['f/8', 'medium depth of field'],
  ['f/11', 'deep depth of field'],
  ['f/16', 'deeper depth of field'],
  ['f/22', 'deepest depth of field'],
])
export const SHUTTERS = choices([
  ['1/1000 s', 'freezes very fast action'],
  ['1/500 s', 'freezes fairly fast subjects'],
  ['1/250 s', 'stops a child on a bike'],
  ['1/125 s', 'fast subjects may blur'],
  ['1/60 s', 'moving subjects blur more'],
  ['1/30 s', 'a walking person blurs'],
  ['1/15 s', 'movement smears; brace the camera'],
])
export const ISOS = choices([
  ['ISO 100', 'least noise'],
  ['ISO 200', 'very little noise'],
  ['ISO 400', 'little noise'],
  ['ISO 800', 'some noise'],
  ['ISO 1600', 'more noise'],
  ['ISO 3200', 'a lot of noise'],
  ['ISO 6400', 'most noise'],
])
export const REFERENCE: ExposureState = { a: 2, s: 3, i: 2 }

/** Stops brighter (+) or darker (-) than f/8, 1/125 s, ISO 400. */
export function exposureOffset({ a, s, i }: ExposureState): number {
  return REFERENCE.a - a + (s - REFERENCE.s) + (i - REFERENCE.i)
}

const LISTS = { aperture: APERTURES, shutter: SHUTTERS, iso: ISOS } as const
const KEY = { aperture: 'a', shutter: 's', iso: 'i' } as const
// Aperture indexes run the other way round: a higher index lets in less light.
const SIGN = { aperture: -1, shutter: 1, iso: 1 } as const

/** Moves one setting; with a balance partner, the partner moves the opposite way to keep the brightness. */
export function moveSetting(
  state: ExposureState,
  setting: Setting,
  toIndex: number,
  balance: 'none' | Setting,
): { state: ExposureState; note: Note | null } {
  const next = { ...state, [KEY[setting]]: toIndex }
  if (balance === 'none' || balance === setting) return { state: next, note: null }
  // Brightness change of the move, in stops; the partner must change by the opposite amount.
  const stops = SIGN[setting] * (toIndex - state[KEY[setting]])
  const last = LISTS[balance].length - 1
  const want = state[KEY[balance]] - SIGN[balance] * stops
  const to = Math.min(last, Math.max(0, want))
  next[KEY[balance]] = to
  return { state: next, note: { partner: balance, label: LISTS[balance][to]?.label ?? '', clamped: to !== want } }
}

/** The meter sentence for an offset. */
export function meterSentence(offset: number): string {
  if (offset === 0) return 'Correct exposure.'
  const n = Math.abs(offset)
  const over = offset > 0
  const head = `${n} ${n === 1 ? 'stop' : 'stops'} ${over ? 'over' : 'under'}`
  if (n > 3) return `${head}: far too ${over ? 'bright' : 'dark'}, past the end of the meter.`
  const light = over ? ['twice', '4 times', '8 times'] : ['half', 'a quarter of', 'an eighth of']
  return `${head}: ${light[n - 1]} the light of a correct exposure.`
}

const NAME = { aperture: 'Aperture', shutter: 'Shutter speed', iso: 'ISO' } as const

/** What a balanced move tells the learner: the partner moved, or hit the end of its range. */
export function noteSentence({ partner, label, clamped }: Note): string {
  return clamped
    ? `${NAME[partner]} stopped at ${label}, the end of its range, so the brightness changed.`
    : `${NAME[partner]} moved to ${label} to keep the brightness.`
}

/** Meter marker x in the 320-unit meter: 40 units per stop from the centre, resting on the end tick beyond +-3. */
export function markerX(offset: number): number {
  return 160 + 40 * Math.max(-3, Math.min(3, offset))
}
