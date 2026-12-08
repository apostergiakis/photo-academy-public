export type ReportReason = 'off_topic' | 'personal_or_private' | 'offensive' | 'other'
/** `offline` is client-only (never sent); the rest are what `reportShot` answers. */
export type ReportState = { status: 'idle' | 'reported' | 'already' | 'gone' | 'invalid' | 'unauthenticated' | 'error' | 'offline' }
export type ReportMessage = { tone: 'success' | 'error'; text: string; link: 'signIn' | 'backToEveryone' | null }

/** The closed set of report reasons (G4), in display order; the values are also the DB check constraint. */
export const REPORT_REASONS = [
  { value: 'off_topic', label: "It's off topic for this assignment" },
  { value: 'personal_or_private', label: 'It shows personal or private details' },
  { value: 'offensive', label: "It's offensive" },
  { value: 'other', label: 'Something else' },
] as const satisfies readonly { value: ReportReason; label: string }[]

/** Spec E3 §5.3 strings. */
export const REPORT_COPY = {
  report: 'Report',
  title: 'Report this shot?',
  legend: 'Why are you reporting it?',
  privacy: "Only the admin sees reports. The photographer isn't told who reported.",
  cancel: 'Cancel',
  confirm: 'Report shot',
  pending: 'Reporting…',
  done: "Reported. It's hidden while an admin looks.",
  already: "You've already reported this shot. An admin will look at it.",
  notAvailable: "This shot isn't on Everyone any more.",
  backToEveryone: 'Back to Everyone',
  invalid: 'Choose a reason, then report.',
  signedOut: "You're signed out. Sign in and try again.",
  signIn: 'Sign in',
  serverError: "Couldn't send the report. Try again.",
  offline: "You're offline. Try again when you're back online.",
} as const

/** The result line (success) or dialog message (error) for a state; depends on the status alone, never on server text. */
export function reportMessage(state: ReportState): ReportMessage | null {
  const c = REPORT_COPY
  switch (state.status) {
    case 'reported':
      return { tone: 'success', text: c.done, link: null }
    case 'already':
      return { tone: 'success', text: c.already, link: null }
    case 'gone':
      return { tone: 'error', text: c.notAvailable, link: 'backToEveryone' }
    case 'invalid':
      return { tone: 'error', text: c.invalid, link: null }
    case 'unauthenticated':
      return { tone: 'error', text: c.signedOut, link: 'signIn' }
    case 'error':
      return { tone: 'error', text: c.serverError, link: null }
    case 'offline':
      return { tone: 'error', text: c.offline, link: null }
    default:
      return null
  }
}
