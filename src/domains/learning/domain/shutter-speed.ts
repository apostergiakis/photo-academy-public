export type ShakeLevel = 'steady' | 'risk' | 'brace'
export type ShutterStop = { label: string; streak: number; shake: ShakeLevel; explanation: string }

// Taught values, not optics: each slower whole stop doubles the time the ball moves, so the streak doubles.
const STOPS = [
  ['1/1000', 'steady', 'Very fast: the ball looks frozen. Speeds like this stop very fast action.'],
  ['1/500', 'steady', 'Fast: the ball still looks sharp. A good start for fairly fast subjects.'],
  ['1/250', 'steady', 'Fast: about enough to stop a child on a bike.'],
  ['1/125', 'steady', 'Medium: the ball starts to stretch. Each slower step doubles the streak.'],
  ['1/60', 'risk', 'Medium: the streak is easy to see, and the still fence posts stay sharp.'],
  ['1/30', 'risk', 'Slow: at this speed even a person walking casually looks blurred.'],
  ['1/15', 'brace', 'Slow: the ball is a smear. Blur like this can show movement on purpose.'],
  ['1/8', 'brace', 'Very slow: a long smear, the look used for running water and traffic.'],
  ['1/4', 'brace', 'Very slow: the ball is a long streak, like the flow shot in your drill.'],
] as const

/** The nine shutter speeds of the demo, fast to slow. */
export const SHUTTER_STOPS: readonly ShutterStop[] = STOPS.map(([f, shake, explanation], i) => ({ label: `${f} s`, streak: 2 ** i, shake, explanation }))

/** Index of a schema label such as "1/125" in `SHUTTER_STOPS`; -1 when it is not a stop (the embed schema rules that out). */
export function shutterIndex(label: string): number {
  return SHUTTER_STOPS.findIndex((s) => s.label === `${label} s`)
}
