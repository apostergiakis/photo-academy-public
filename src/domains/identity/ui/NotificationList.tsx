'use client'
import { AlertCircle, ChevronRight, CheckCheck, Image as ImageIcon, UserCheck, UserPlus, Users } from 'lucide-react'
import Link from 'next/link'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useId, useRef, useSyncExternalStore } from 'react'
import { clearDeviceBadge, NOTIFICATION_LIST_COPY as C, relativeTime, type NotificationRowModel } from '../domain/notification-list'
import type { MarkAllState } from '../server/notifications'
import styles from './NotificationList.module.css'

type Action = (prev: MarkAllState, formData: FormData) => Promise<MarkAllState>
type FormState = MarkAllState | { status: 'offline' } // offline is client-only

const IDLE: MarkAllState = { status: 'idle' }
const ICONS = { friend_request: UserPlus, friend_accepted: UserCheck, board_invite: Users, board_shot: ImageIcon } as const
const noSubscribe = () => () => {}

/**
 * The /notifications page body: the rows (plain anchors to the open route, never next/link, so a prefetch cannot mark one read),
 * Mark all read and the empty state. `now` is the server's clock so the relative times match on hydration.
 */
export function NotificationList({ rows, now, action }: { rows: NotificationRowModel[]; now: Date; action: Action }) {
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  // Until hydration the form posts to the server action itself (works without JavaScript).
  const [serverState, serverFormAction] = useActionState(action, IDLE)
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData): Promise<FormState> => {
    if (!navigator.onLine) return { status: 'offline' }
    try {
      return await action(prev.status === 'offline' ? IDLE : prev, formData)
    } catch (error) {
      unstable_rethrow(error)
      return { status: 'offline' }
    }
  }, serverState)
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)

  // The learner has now seen what is new: clear the installed app's badge (spec 3.4).
  useEffect(() => {
    void clearDeviceBadge(navigator)
  }, [])
  // The button is gone once everything is read, so focus moves to the heading.
  useEffect(() => {
    if (state.status === 'done') heading.current?.focus()
  }, [state.status])

  const anyUnread = rows.some((r) => r.unread)
  const status = pending ? C.marking : state.status === 'done' ? C.markedAll : null
  const alert = pending ? null : state.status === 'offline' ? C.markOffline : state.status === 'error' ? C.markError : null

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <h1 id={headingId} ref={heading} tabIndex={-1} className={styles.title}>
          {C.heading}
        </h1>
        {anyUnread && (
          <form action={hydrated ? formAction : serverFormAction}>
            <button type="submit" aria-disabled={pending || undefined} className={styles.ghost}>
              <CheckCheck aria-hidden="true" size={18} strokeWidth={1.75} />
              {pending ? C.marking : C.markAll}
            </button>
          </form>
        )}
      </div>
      <p role="status" aria-atomic="true" className={styles.message}>
        {status}
      </p>
      <p role="alert" aria-atomic="true" className={`${styles.message} ${styles.error}`}>
        {alert && (
          <>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {alert}
          </>
        )}
      </p>

      {rows.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyLine}>{C.emptyLine}</p>
          <p className={styles.lead}>{C.emptyLead}</p>
          <Link href="/friends" className={styles.link}>
            {C.addFriend}
          </Link>
        </div>
      ) : (
        <ul aria-labelledby={headingId} className={styles.list}>
          {rows.map((row) => {
            const Icon = ICONS[row.kind]
            return (
              <li key={row.id} className={styles.row}>
                <span className={styles.dot} data-unread={row.unread} aria-hidden="true" />
                <Icon aria-hidden="true" size={20} strokeWidth={1.75} className={styles.icon} />
                <div className={styles.text}>
                  {/* Plain anchor on purpose: next/link would prefetch this GET, which marks the row read. */}
                  <a href={row.href} className={styles.sentence} data-unread={row.unread}>
                    {row.unread && <span className={styles.visuallyHidden}>{C.unread} </span>}
                    {row.sentence}
                  </a>
                  <time dateTime={row.createdAt} className={styles.time}>
                    {relativeTime(row.createdAt, now)}
                  </time>
                </div>
                <ChevronRight aria-hidden="true" size={20} strokeWidth={1.75} className={styles.chevron} />
              </li>
            )
          })}
        </ul>
      )}

      <Link href="/me#notifications" className={styles.link}>
        {C.settings}
      </Link>
    </div>
  )
}
