export type PastSpinFrame = { kind: 'photo'; url: string } | { kind: 'missing' } | { kind: 'empty' }

/** The two mini frames of a past spin row: the first two thumbs (null = unsigned, shown missing), then dashed frames. */
export function pastSpinFrames(thumbUrls: readonly (string | null)[]): PastSpinFrame[] {
  return [0, 1].map((i): PastSpinFrame => {
    const url = thumbUrls[i]
    return url === undefined ? { kind: 'empty' } : url === null ? { kind: 'missing' } : { kind: 'photo', url }
  })
}

/** The count the row link appends to its name, after a comma ("" when the count is unknown). */
export function pastSpinCountText(count: number | null): string {
  if (count === null) return ''
  return count === 0 ? ', no shots yet' : `, ${count} ${count === 1 ? 'shot' : 'shots'}`
}

/** The row link's accessible name: the prompt plus the count in words. */
export const pastSpinName = (prompt: string, count: number | null): string => `${prompt}${pastSpinCountText(count)}`
