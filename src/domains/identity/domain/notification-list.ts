import { notificationBody, type NotificationKind } from './notification-text'

/** Design spec N4 section 5: the strings of the /notifications page and the nav. */
export const NOTIFICATION_LIST_COPY = {
  title: 'Notifications · Photo Academy',
  heading: 'Notifications',
  markAll: 'Mark all read',
  marking: 'Marking…',
  markedAll: 'All notifications marked read.',
  markError: "Couldn't mark your notifications read. Try again.",
  markOffline: "You're offline, so nothing was marked read. Try again when you're connected.",
  unread: 'Unread:',
  emptyLine: 'Nothing here yet.',
  emptyLead: 'When someone sends you a friend request, invites you to a Board or posts a shot to one of your Boards, it shows up here.',
  addFriend: 'Add a friend',
  settings: 'Notification settings',
  errorHeading: "Couldn't load your notifications",
  errorLine: 'Check your connection, then try again.',
  retry: 'Try again',
  navLabel: 'Notifications',
  navUnread: ', unread',
} as const

/** A my_notifications() row; target_path and the rest stay in the database's hands. */
export type MyNotificationRow = {
  id: string
  kind: string
  actor_name: string | null
  board_name: string | null
  read_at: string | null
  created_at: string
}
export type NotificationRowModel = { id: string; kind: NotificationKind; sentence: string; href: string; unread: boolean; createdAt: string }

const KINDS: readonly string[] = ['friend_request', 'friend_accepted', 'board_invite', 'board_shot']
const isKind = (kind: string): kind is NotificationKind => KINDS.includes(kind)

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 || unit === 'min' ? '' : 's'} ago`

/** "Just now", "5 min ago", "2 days ago" and so on; a time in the future (clock skew) reads "Just now". */
export function relativeTime(createdAt: string, now: Date): string {
  const age = now.getTime() - new Date(createdAt).getTime()
  if (!(age >= MIN)) return 'Just now'
  if (age < HOUR) return plural(Math.floor(age / MIN), 'min')
  if (age < DAY) return plural(Math.floor(age / HOUR), 'hour')
  const days = Math.floor(age / DAY)
  if (days < 7) return plural(days, 'day')
  if (days < 35) return plural(Math.floor(days / 7), 'week')
  if (days < 365) return plural(Math.min(11, Math.floor(days / 30)), 'month')
  return plural(Math.floor(days / 365), 'year')
}

/** Maps rows to what the list shows. `href` comes from the id only: the row navigates through the open route, never a stored path. */
export function notificationRows(rows: readonly MyNotificationRow[]): NotificationRowModel[] {
  return rows.flatMap((row) =>
    isKind(row.kind)
      ? [
          {
            id: row.id,
            kind: row.kind,
            sentence: notificationBody({ kind: row.kind, actorName: row.actor_name ?? 'A member', boardName: row.board_name ?? 'a Board' }),
            href: `/notifications/open/${row.id}`,
            unread: row.read_at === null,
            createdAt: row.created_at,
          },
        ]
      : [],
  )
}

/** Clears the installed app's badge when the list opens (spec 3.4). Missing API, a rejection or a throw is harmless. */
export async function clearDeviceBadge(nav: { clearAppBadge?: unknown } | undefined): Promise<void> {
  try {
    if (typeof nav?.clearAppBadge === 'function') await nav.clearAppBadge()
  } catch {
    // not allowed or not supported: nothing to do
  }
}
