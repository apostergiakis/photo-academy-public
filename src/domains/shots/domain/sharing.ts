export type SharingContext = 'assignment' | 'other'
export type ShareOutcome = { status: 'ok'; shared: boolean } | { status: 'not_found' | 'invalid' | 'unauthenticated' | 'server_error' | 'offline' }
export type ShareMessage = { tone: 'success' | 'error'; text: string; signIn: boolean }
export type ShareBadgeView = { kind: 'private' | 'shared' | 'hidden'; word: string; name: string; icon: 'Lock' | 'Globe' | 'EyeOff'; nextShared: boolean | null }

/** Spec E1 §5: every sharing string. The My shots and delete lines live here too (the archive and delete views import them). */
export const SHARING_COPY = {
  switchLabel: 'Share to Everyone',
  sheetSubtitle: 'Friends with a Photo Academy account can see it. Location is always removed.',
  lightboxHelp: 'Friends see the photo and its camera settings (aperture, shutter, ISO, focal length). Never your location.',
  hiddenLine: 'Hidden from Everyone after a report.',
  hiddenNext: 'An admin will look at it. You can keep it private or delete it.',
  badgePrivate: 'Private',
  badgeShared: 'Shared',
  badgeHidden: 'Hidden',
  namePrivate: 'Private. Share to Everyone',
  nameShared: 'Shared. Make private',
  nameHidden: 'Hidden from Everyone after a report',
  sharedAssignment: "Shared. Friends see it on this assignment's Everyone tab.",
  sharedOther: "Shared. Friends see it on its assignment's Everyone tab.",
  unshared: 'Removed from Everyone. Anyone who has it open right now may still see it for up to an hour.',
  dismiss: 'Dismiss',
  notFound: "This shot couldn't be found. It may have been deleted.",
  signedOut: "You're signed out. Sign in and try again.",
  signIn: 'Sign in',
  serverError: "Couldn't change sharing. Try again.",
  offline: "You're offline. Try again when you're back online.",
  filterLabel: 'Shared only',
  noneShared: 'None of your shots are shared yet. Tap Private on a shot to share it to Everyone.',
  deleteShared: 'It will also leave Everyone.',
} as const

/** The badge's word, accessible name, icon and the value a tap posts, from the Shot's flags; `is_hidden` wins over `is_shared`. */
export function shareBadgeView({ isShared, isHidden }: { isShared: boolean; isHidden: boolean }): ShareBadgeView {
  const c = SHARING_COPY
  if (isHidden) return { kind: 'hidden', word: c.badgeHidden, name: c.nameHidden, icon: 'EyeOff', nextShared: null }
  return isShared
    ? { kind: 'shared', word: c.badgeShared, name: c.nameShared, icon: 'Globe', nextShared: false }
    : { kind: 'private', word: c.badgePrivate, name: c.namePrivate, icon: 'Lock', nextShared: true }
}

/** The toast (walls, archive) or result line (lightbox) for an action outcome; `invalid` reads as not found. */
export function shareMessage(outcome: ShareOutcome, context: SharingContext): ShareMessage {
  const c = SHARING_COPY
  if (outcome.status === 'ok') {
    const text = outcome.shared ? (context === 'assignment' ? c.sharedAssignment : c.sharedOther) : c.unshared
    return { tone: 'success', text, signIn: false }
  }
  const text = {
    not_found: c.notFound,
    invalid: c.notFound,
    unauthenticated: c.signedOut,
    server_error: c.serverError,
    offline: c.offline,
  }[outcome.status]
  return { tone: 'error', text, signIn: outcome.status === 'unauthenticated' }
}

export type ToastClaim = { owner: string; dismissed: boolean }

/** Whether a badge shows its toast: not dismissed, and it is the badge that last claimed the page's one toast ('' = nobody yet, so a no-JS result shows). */
export function toastVisible({ owner, shotId, dismissed }: { owner: string; shotId: string; dismissed: boolean }): boolean {
  return !dismissed && (owner === '' || owner === shotId)
}

/** The state after a badge tap, online or offline: this badge owns the toast and its dismissal is cleared. */
export function claimToast(shotId: string): ToastClaim {
  return { owner: shotId, dismissed: false }
}

/** The Me "N shots shared · Show them" line (the UI draws the dot); no link at 0, and a failed count (null) never reads as 0. */
export function sharedCountLine(n: number | null): { text: string; link: { label: string; href: string } | null } {
  const href = '/shots?shared=1' // = archiveFilterHref({ shared: true }); archive.ts imports this file, so no import back
  if (n === null) return { text: "Couldn't count your shared shots.", link: { label: 'Show shared shots', href } }
  if (n === 0) return { text: 'No shots shared yet.', link: null }
  if (n === 1) return { text: '1 shot shared', link: { label: 'Show it', href } }
  return { text: `${n.toLocaleString('en-US')} shots shared`, link: { label: 'Show them', href } }
}
