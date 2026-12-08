import { REPORT_REASONS } from './report-reasons'

export type ReviewAction = 'restored' | 'removed'
/** One Shot with open Reports, as `reportQueue` returns it; `firstReportedAt` is the oldest open Report's `created_at`. */
export type ReportQueueItem = {
  shotId: string
  thumbUrl: string | null
  reasons: { reason: string; count: number }[]
  reportCount: number
  firstReportedAt: string
}
/** What `resolveShotReports` answers; `ok` carries nothing, the client knows which action it sent. */
export type ResolveState = { status: 'idle' | 'not_admin' | 'gone' | 'invalid' | 'error' } | { status: 'ok' }
/** What the dialog and status line react to: the action's result (ok carries the action taken) plus the client-only offline. */
export type ReviewState =
  | { status: 'idle' | 'not_admin' | 'gone' | 'invalid' | 'error' | 'offline' }
  | { status: 'ok'; action: ReviewAction }
export type ReviewMessage = { tone: 'success' | 'error'; text: string; link: { label: string; href: string } | null; where: 'status' | 'dialog' }

/** Spec E4 §5 strings. */
export const ADMIN_REVIEW_COPY = {
  adminHeading: 'Admin',
  meLinkPlain: 'Review reports',
  meNone: 'No open reports',
  title: 'Review reports',
  lead: 'Reported shots are hidden from Everyone until you decide. You see the reasons, never who reported.',
  listLabel: 'Reported shots',
  reasonsLabel: 'Reasons',
  restore: 'Restore',
  remove: 'Remove from Everyone',
  empty: 'No open reports.',
  emptyNext: 'When a member reports a shot, it shows here.',
  backToMe: 'Back to Me',
  restored: "Shot restored. It's back on Everyone.",
  removed: 'Shot removed from Everyone. The photographer still has it in My shots.',
  restoreTitle: 'Restore this shot?',
  restoreBody: 'It goes back on Everyone for every member, and its reports are closed.',
  removeTitle: 'Remove this shot from Everyone?',
  removeBody: 'It stays off Everyone and its reports are closed. The photographer keeps it in My shots and can still delete it. Nothing is deleted.',
  privacy: "The photographer isn't told who reported.",
  cancel: 'Cancel',
  restoreConfirm: 'Restore shot',
  removeConfirm: 'Remove from Everyone',
  restorePending: 'Restoring…',
  removePending: 'Removing…',
  gone: "This shot is no longer shared, so there's nothing to review.",
  updateList: 'Update the list',
  notAllowed: "Couldn't review this shot. Reload the page and try again.",
  serverError: "Couldn't save your decision. Try again.",
  offline: "You're offline. Try again when you're back online.",
  errorTitle: "Couldn't load reports",
  errorLine: 'Something went wrong loading the reports. Try again, or go back to Me.',
  retry: 'Try again',
} as const

const QUEUE_HREF = '/admin/reports'

/** The status line (success) or dialog message (error) for a state; depends on the status alone, never on server text. */
export function reviewMessage(state: ReviewState): ReviewMessage | null {
  const c = ADMIN_REVIEW_COPY
  const error = (text: string, link: ReviewMessage['link'] = null): ReviewMessage => ({ tone: 'error', text, link, where: 'dialog' })
  switch (state.status) {
    case 'ok':
      return { tone: 'success', text: state.action === 'removed' ? c.removed : c.restored, link: null, where: 'status' }
    case 'gone':
      return error(c.gone, { label: c.updateList, href: QUEUE_HREF })
    case 'not_admin':
    case 'invalid':
      return error(c.notAllowed)
    case 'error':
      return error(c.serverError)
    case 'offline':
      return error(c.offline)
    default:
      return null
  }
}

/** "1 shot to review" / "n shots to review". */
export const shotsToReview = (n: number) => `${n} ${n === 1 ? 'shot' : 'shots'} to review`
/** "1 report" / "n reports". */
export const reportsLabel = (n: number) => `${n} ${n === 1 ? 'report' : 'reports'}`

/** "label · count" per reason with at least one Report, in REPORT_REASONS order; a reason with no label is left out. */
export function reasonLines(reasons: { reason: string; count: number }[]): string[] {
  return REPORT_REASONS.flatMap((r) => {
    const count = reasons.find((x) => x.reason === r.value)?.count ?? 0
    return count > 0 ? [`${r.label} · ${count}`] : []
  })
}

/** The Me link text: "Review reports (N)" for N of 1 or more, else plain (none open, or the count failed: null). */
export const meLinkLabel = (count: number | null) => (count !== null && count > 0 ? `${ADMIN_REVIEW_COPY.meLinkPlain} (${count})` : ADMIN_REVIEW_COPY.meLinkPlain)
