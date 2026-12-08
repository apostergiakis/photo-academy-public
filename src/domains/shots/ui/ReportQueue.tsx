'use client'

import { AlertCircle, Check, EyeOff, ImageOff, RotateCcw } from 'lucide-react'
import Link from 'next/link'
import { flushSync } from 'react-dom'
import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { ADMIN_REVIEW_COPY as COPY, reasonLines, reportsLabel, reviewMessage, type ReportQueueItem, type ResolveState, type ReviewAction, type ReviewState } from '../domain/admin-review'
import { dateLabel } from '../domain/lightbox-model'
import styles from './admin-review.module.css'
import dialogStyles from './shots-ui.module.css'

export type ReportQueueProps = {
  items: ReportQueueItem[]
  action: (prev: ResolveState, formData: FormData) => Promise<ResolveState>
  /** Test seam: render with the shared dialog already pointed at a Shot/action and/or a result already in state. */
  initial?: { confirm?: { shotId: string; action: ReviewAction }; state?: ReviewState }
}

const IDLE: ReviewState = { status: 'idle' }

/** The review queue: one row per reported Shot, one shared confirm dialog, and the status line. The state lives here, not per row, so the result survives its row unmounting. */
export function ReportQueue({ items, action, initial }: ReportQueueProps) {
  const [confirm, setConfirm] = useState(initial?.confirm ?? null)
  const [state, formAction, pending] = useActionState(
    async (_prev: ReviewState, formData: FormData): Promise<ReviewState> => {
      const result = await action({ status: 'idle' }, formData)
      if (result.status !== 'ok') return result
      return { status: 'ok', action: formData.get('action') === 'removed' ? 'removed' : 'restored' }
    },
    initial?.state ?? IDLE,
  )
  // The state an earlier Cancel dismissed: reopening the dialog must not show that stale error.
  const [dismissed, setDismissed] = useState<ReviewState | null>(null)
  const [offline, setOffline] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const alert = useRef<HTMLDivElement>(null)
  const status = useRef<HTMLParagraphElement>(null)
  const titleId = useId()
  const bodyId = useId()
  const privacyId = useId()

  const message = reviewMessage(offline ? { status: 'offline' } : state === dismissed ? IDLE : state)
  const dialogMessage = message?.where === 'dialog' ? message : null
  const current = reviewMessage(state)
  const statusMessage = current?.where === 'status' ? current : null
  const ok = state.status === 'ok'

  // ok: the dialog closes and the status line takes focus (the opening button is gone); a failure takes focus so it is announced.
  useEffect(() => {
    if (ok) {
      dialog.current?.close()
      status.current?.focus()
    } else if (dialogMessage) alert.current?.focus()
  }, [ok, dialogMessage, state])

  const close = () => dialog.current?.close()
  const open = (shotId: string, act: ReviewAction) => {
    setOffline(false)
    setDismissed(state)
    // Commit the new Shot and action before the dialog opens, so it is announced with the right title.
    flushSync(() => setConfirm({ shotId, action: act }))
    dialog.current?.showModal()
    cancel.current?.focus()
  }
  const removing = confirm?.action === 'removed'

  return (
    <>
      <p role="status" aria-atomic="true" tabIndex={-1} ref={status} className={styles.status}>
        {statusMessage && (
          <>
            <Check aria-hidden="true" size={16} strokeWidth={1.75} />
            {statusMessage.text}
          </>
        )}
      </p>
      {items.length === 0 ? (
        <div className={styles.empty}>
          <p>{COPY.empty}</p>
          <p className={styles.emptyNext}>{COPY.emptyNext}</p>
          <Link href="/me">{COPY.backToMe}</Link>
        </div>
      ) : (
        <ul aria-label={COPY.listLabel} className={styles.list}>
          {items.map((item) => {
            const date = dateLabel(item.firstReportedAt)
            const alt = `Reported shot, first reported ${date}`
            const headingId = `report-${item.shotId}-count`
            const firstId = `report-${item.shotId}-first`
            const describedBy = `${headingId} ${firstId}`
            return (
              <li key={item.shotId} aria-labelledby={headingId} className={styles.row}>
                <div className={styles.figure}>
                  {item.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
                    <img src={item.thumbUrl} alt={alt} loading="lazy" decoding="async" />
                  ) : (
                    <span className={dialogStyles.missing}>
                      <ImageOff aria-hidden="true" size={20} strokeWidth={1.75} />
                      <span aria-hidden="true">Image unavailable</span>
                      <span className={dialogStyles.srOnly}>{`${alt}, image unavailable`}</span>
                    </span>
                  )}
                </div>
                <div className={styles.details}>
                  <h2 id={headingId} className={styles.count}>{reportsLabel(item.reportCount)}</h2>
                  <p id={firstId} className={styles.first}>{`First reported ${date}`}</p>
                  <ul aria-label={COPY.reasonsLabel} className={styles.reasons}>
                    {reasonLines(item.reasons).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <div className={styles.actions}>
                    <button type="button" className={styles.action} aria-haspopup="dialog" aria-describedby={describedBy} onClick={() => open(item.shotId, 'restored')}>
                      <RotateCcw aria-hidden="true" size={18} strokeWidth={1.75} />
                      {COPY.restore}
                    </button>
                    <button type="button" className={styles.action} aria-haspopup="dialog" aria-describedby={describedBy} onClick={() => open(item.shotId, 'removed')}>
                      <EyeOff aria-hidden="true" size={18} strokeWidth={1.75} />
                      {COPY.remove}
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <dialog
        ref={dialog}
        className={dialogStyles.dialog}
        aria-labelledby={titleId}
        aria-describedby={`${bodyId} ${privacyId}`}
        aria-busy={pending}
        onCancel={(e) => pending && e.preventDefault()}
        onClick={(e) => e.target === e.currentTarget && !pending && close()}
      >
        <form
          action={formAction}
          className={dialogStyles.dialogBody}
          onSubmit={(e) => {
            if (!navigator.onLine) {
              e.preventDefault()
              setOffline(true)
            } else setOffline(false)
          }}
        >
          <h2 id={titleId}>{removing ? COPY.removeTitle : COPY.restoreTitle}</h2>
          <p id={bodyId}>{removing ? COPY.removeBody : COPY.restoreBody}</p>
          <p id={privacyId} className={dialogStyles.reportPrivacy}>{COPY.privacy}</p>
          {confirm && (
            <>
              <input type="hidden" name="shotId" value={confirm.shotId} />
              <input type="hidden" name="action" value={confirm.action} />
            </>
          )}
          {dialogMessage && (
            <div role="alert" tabIndex={-1} ref={alert} className={dialogStyles.dialogMessage}>
              <p className={dialogStyles.reportMessage}>
                <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
                {dialogMessage.text}
              </p>
              {dialogMessage.link && <Link href={dialogMessage.link.href}>{dialogMessage.link.label}</Link>}
            </div>
          )}
          <div className={dialogStyles.dialogActions}>
            <button type="button" ref={cancel} disabled={pending} className={dialogStyles.dialogCancel} onClick={close}>
              {COPY.cancel}
            </button>
            <button type="submit" disabled={pending} className={dialogStyles.dialogConfirm}>
              {pending ? (removing ? COPY.removePending : COPY.restorePending) : removing ? COPY.removeConfirm : COPY.restoreConfirm}
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}
