import { z } from 'zod'
import { SHARING_COPY } from './sharing'

/** `shared` is the My shots "Shared only" checkbox (`?shared=1`); `pairWith` is the P3 pick-mode source, a uuid left absent when not in the URL. */
export type ArchiveFilters = {
  course: string | null
  assignment: string | null
  device: 'camera' | 'phone' | null
  shared?: boolean
  pairWith?: string | null
  /** B6: a Board id from the viewer's allowlist; left absent when not in the URL or not allowed. */
  board?: string | null
}
export type ArchiveOptions = { courses: string[]; assignments: string[]; /** B6: the viewer's Board ids; absent = member of none. */ boards?: string[] }

/** Spec L8 §5: archive and delete strings (the quota lines are in quota.ts). */
export const DELETE_COPY = {
  button: 'Delete shot',
  title: 'Delete this shot?',
  body: "It leaves My shots and every wall. Completed assignments stay completed. This can't be undone.",
  // Shared Shots only (E1): the extra sentence goes after the first.
  bodyShared: `It leaves My shots and every wall. ${SHARING_COPY.deleteShared} Completed assignments stay completed. This can't be undone.`,
  cancel: 'Cancel',
  pending: 'Deleting…',
  kept: "Couldn't delete this shot. It's still in My shots. Try again in a moment.",
  notFound: "This shot couldn't be found. It may already be deleted.",
  signedOut: "You're signed out. Sign in and try again.",
  offline: "You're offline. Try again when you're back online.",
  backToShots: 'Back to My shots',
  signIn: 'Sign in',
}

type Params = Record<string, string | string[] | undefined>

/** A single, non-empty string value from the URL; a repeated parameter or an empty "All ..." is absent. */
const one = (params: Params, key: string): string | null => {
  const v = params[key]
  return typeof v === 'string' && v.trim() !== '' ? v : null
}

/** URL search params to filters. Course and assignment must be in the catalog allowlists, device is camera or phone; anything else is dropped. */
export function parseArchiveFilters(searchParams: Params, options: ArchiveOptions): ArchiveFilters {
  const course = one(searchParams, 'course')
  const assignment = one(searchParams, 'assignment')
  const device = one(searchParams, 'device')
  const pairWith = z.uuid().safeParse(one(searchParams, 'pairWith'))
  const board = one(searchParams, 'board')
  return {
    ...(pairWith.success ? { pairWith: pairWith.data } : {}),
    ...(board !== null && options.boards?.includes(board) ? { board } : {}),
    course: course !== null && options.courses.includes(course) ? course : null,
    assignment: assignment !== null && options.assignments.includes(assignment) ? assignment : null,
    device: device === 'camera' || device === 'phone' ? device : null,
    shared: searchParams.shared === '1',
  }
}

/** `/shots` with the chosen filters as an encoded query; `/shots` alone clears them. */
export function archiveFilterHref(filters: Partial<ArchiveFilters>): string {
  const q = new URLSearchParams()
  for (const key of ['pairWith', 'course', 'assignment', 'board', 'device'] as const) {
    const v = filters[key]
    if (v) q.set(key, v)
  }
  if (filters.shared) q.set('shared', '1')
  const s = q.toString()
  return s ? `/shots?${s}` : '/shots'
}

/** "3 shots", "1 shot"; filtered: "1 of 3 shots", "1 of 1 shot". */
export function archiveCountLabel(shown: number, total: number, filtered: boolean): string {
  const noun = total === 1 ? 'shot' : 'shots'
  const t = total.toLocaleString('en-US')
  return filtered ? `${shown.toLocaleString('en-US')} of ${t} ${noun}` : `${t} ${noun}`
}

export type DeleteErrorCode = 'invalid' | 'not_found' | 'unauthenticated' | 'failed'
export type DeleteViewState = { status: 'idle' } | { status: 'error'; code: DeleteErrorCode; message: string }
export type DeleteView = { message: string | null; link: { label: string; href: string } | null }

/** The spec message for a delete failure code; `invalid` reads as not found. */
export const deleteMessage = (code: DeleteErrorCode): string =>
  code === 'failed' ? DELETE_COPY.kept : code === 'unauthenticated' ? DELETE_COPY.signedOut : DELETE_COPY.notFound

/** What the delete dialog shows for the action's state and the browser's online status; the UI switches on `code`, never on message text. */
export function deleteView(state: DeleteViewState, offline: boolean): DeleteView {
  if (offline) return { message: DELETE_COPY.offline, link: null }
  if (state.status === 'idle') return { message: null, link: null }
  const link =
    state.code === 'unauthenticated'
      ? { label: DELETE_COPY.signIn, href: '/login' }
      : state.code === 'failed'
        ? null
        : { label: DELETE_COPY.backToShots, href: '/shots' }
  return { message: state.message, link }
}

/** `/shots?pairWith=<id>` plus the chosen filters: the lightbox's "Pair with…" target. */
export const pairPickHref = (shotId: string, filters: Partial<ArchiveFilters> = {}): string => archiveFilterHref({ ...filters, pairWith: shotId })
