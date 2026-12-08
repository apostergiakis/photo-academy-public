export type RhythmWeeks = readonly [boolean, boolean, boolean, boolean]
export type RhythmResult = { weeks: RhythmWeeks; count: 0 | 1 | 2 | 3 | 4 }

const ZERO = 'Ready when you are'
const SOME = 'of the last 4 weeks'

export const RHYTHM_COPY: Record<string, string> = { zero: ZERO, some: SOME, hiddenSuffix: ', My shots', upNext: 'Up next: ' }

const WEEK_MS = 7 * 86_400_000

/** Rolling 7-day windows ending at `now`, oldest first; a window is filled when any timestamp falls in (now-7(k+1)d, now-7kd]. */
export function rhythm(createdAts: readonly string[], now: Date): RhythmResult {
  const filled = [false, false, false, false]
  for (const s of createdAts) {
    const t = Date.parse(s)
    if (Number.isNaN(t)) continue
    // A future timestamp (clock skew) counts as this week; exactly 28 days old is outside.
    const k = Math.floor(Math.max(0, now.getTime() - t) / WEEK_MS)
    if (k < 4) filled[k] = true
  }
  const weeks = [filled[3], filled[2], filled[1], filled[0]] as unknown as RhythmWeeks
  return { weeks, count: filled.filter(Boolean).length as RhythmResult['count'] }
}

/** The line's text: "N of the last 4 weeks", or the zero line. */
export function rhythmLabel(count: number): string {
  return count === 0 ? ZERO : `${count} ${SOME}`
}
