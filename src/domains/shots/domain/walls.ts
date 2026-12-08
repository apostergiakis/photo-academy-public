import { dateLabel } from './lightbox-model'

export type WallShot = {
  id: string
  createdAt: string
  takenAt: string | null
  /** Absent reads as private and visible; the wall queries always select them. */
  isShared?: boolean
  isHidden?: boolean
  /** The shot's link slugs as the wall query returned them. */
  assignmentSlugs: string[]
  thumbUrl: string | null
}

/** The Private / Shared / Hidden flags a wall thumbnail's badge takes. */
export const shareOf = (s: Pick<WallShot, 'isShared' | 'isHidden'>) => ({ shared: s.isShared ?? false, hidden: s.isHidden ?? false })

/** Spec §5 date for a wall shot: taken_at, else created_at, "12 October 2026". */
export const shotDate = (shot: Pick<WallShot, 'takenAt' | 'createdAt'>) => dateLabel(shot.takenAt ?? shot.createdAt)
/** "Shot n of M, date" (n is 1-based). */
export const slotName = (n: number, required: number, date: string) => `Shot ${n} of ${required}, ${date}`
/** "Shot n, date" (n is 1-based and continues from M + 1). */
export const extraName = (n: number, date: string) => `Shot ${n}, ${date}`
/** "<Assignment title>, date". */
export const lessonThumbName = (title: string, date: string) => `${title}, ${date}`

/** Title of the first slug found in `titleBySlug` (this lesson's assignments only), else `fallback`. */
export function wallShotTitle(slugs: string[], titleBySlug: ReadonlyMap<string, string>, fallback: string): string {
  for (const slug of slugs) {
    const title = titleBySlug.get(slug)
    if (title !== undefined) return title
  }
  return fallback
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Lightbox URL for a shot; the wall it was opened from travels encoded, so it cannot add query parameters. */
export const shotHref = (id: string, wallHref: string) => `/shots/${id}?from=${encodeURIComponent(wallHref)}`

/** Slot n holds shot n (posting order); shots past `required` are extras; progress is capped at `required`. */
export function fillSlots(
  shots: WallShot[],
  required: number,
): { slots: (WallShot | null)[]; extras: WallShot[]; progressLabel: string } {
  const slots = Array.from({ length: required }, (_, i) => shots[i] ?? null)
  const filled = Math.min(shots.length, required)
  return {
    slots,
    extras: shots.slice(required),
    progressLabel: `${filled} of ${required} ${required === 1 ? 'shot' : 'shots'}`,
  }
}

/** Union of two walls: one entry per id (link slugs unioned), ordered by createdAt then id. */
export function mergeWall(a: WallShot[], b: WallShot[]): WallShot[] {
  const byId = new Map<string, WallShot>()
  for (const s of [...a, ...b]) {
    const seen = byId.get(s.id)
    byId.set(s.id, seen ? { ...seen, assignmentSlugs: [...new Set([...seen.assignmentSlugs, ...s.assignmentSlugs])] } : s)
  }
  return [...byId.values()].sort((x, y) => cmp(x.createdAt, y.createdAt) || cmp(x.id, y.id))
}

/** Strings of the spin wall (design spec S5 §5). */
export const SPIN_WALL_COPY = {
  heading: 'Your shots',
  listName: 'Shots on this spin',
  post: 'Post shots',
  postName: 'Post shots to this spin',
  empty: 'No shots yet. Go shoot it, then post your shots here.',
  failed: "Couldn't load your shots for this spin. Reload to try again.",
  outside: 'Outside time',
  outsideNote: 'Outside time means the photo was taken before this spin or after its timer ended. It stays on this spin.',
} as const

export type SpinFrame =
  | { kind: 'shot'; id: string; thumbUrl: string | null; name: string; outside: boolean; shot: WallShot }
  | { kind: 'post' }
  | { kind: 'empty' }

/** The spin wall's grid: one frame per shot in the order given, a Post shots frame, then decorative frames up to 3 items; `anyOutside` drives the note. */
export function spinWallLayout(shots: WallShot[], isOutside: (s: WallShot) => boolean): { frames: SpinFrame[]; anyOutside: boolean } {
  const filled = shots.map((shot, i): SpinFrame => {
    const outside = isOutside(shot)
    const name = extraName(i + 1, shotDate(shot))
    return { kind: 'shot', id: shot.id, thumbUrl: shot.thumbUrl, name: outside ? `${name}, outside time` : name, outside, shot }
  })
  const padding = Array.from({ length: Math.max(0, 3 - filled.length - 1) }, (): SpinFrame => ({ kind: 'empty' }))
  return { frames: [...filled, { kind: 'post' }, ...padding], anyOutside: filled.some((f) => f.kind === 'shot' && f.outside) }
}
