import type { PairCandidate } from './pairs'

const DAY = 86_400_000

/** Spec P4 §5 strings. */
export const YEAR_AGO_COPY = {
  heading: 'A year ago',
  lead: "Shots from around this date last year. Take one again and see what's changed.",
  listLabel: 'Shots from a year ago',
  reshoot: 'Reshoot',
  reshootName: (name: string) => `Reshoot ${name}`,
  reshootThis: 'Reshoot this shot',
}

/** Most shots on the card. */
export const YEAR_AGO_LIMIT = 3

/** The Upload sheet URL for a reshoot: `?post&reshoot=<shotId>`. The only builder of that href. */
export const reshootHref = (shotId: string): string => `?post&reshoot=${shotId}`

// Midnight UTC of today's date last year; 29 Feb has no counterpart, so it maps to 28 Feb.
const dateLastYear = (now: Date): number => Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCMonth() === 1 && now.getUTCDate() === 29 ? 28 : now.getUTCDate())

/** The UTC range ±7 days around today's date last year (29 Feb → 28 Feb): `from` inclusive 00:00:00.000Z of day −7, `to` exclusive 00:00:00.000Z of day +8, both ISO strings. */
export function yearAgoWindow(now: Date): { from: string; to: string } {
  const day = dateLastYear(now)
  return { from: new Date(day - 7 * DAY).toISOString(), to: new Date(day + 8 * DAY).toISOString() }
}

/** Shots inside the window by taken_at ?? created_at, minus any that is already a "before" (G6), nearest to the date last year first (whole UTC days, ties newer first), at most YEAR_AGO_LIMIT. */
export function yearAgoShots<T extends PairCandidate>(shots: T[], pairs: { before: { id: string } }[], now: Date): T[] {
  const { from, to } = yearAgoWindow(now)
  const target = dateLastYear(now)
  const befores = new Set(pairs.map((p) => p.before.id))
  const at = (s: PairCandidate) => Date.parse(s.takenAt ?? s.createdAt)
  const distance = (s: PairCandidate) => Math.abs(Math.floor(at(s) / DAY) * DAY - target)
  return shots
    .filter((s) => at(s) >= Date.parse(from) && at(s) < Date.parse(to) && !befores.has(s.id))
    .sort((a, b) => distance(a) - distance(b) || at(b) - at(a))
    .slice(0, YEAR_AGO_LIMIT)
}
