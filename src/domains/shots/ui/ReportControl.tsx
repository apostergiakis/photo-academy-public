'use client'

import { AlertCircle, Check, Flag } from 'lucide-react'
import Link from 'next/link'
import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { REPORT_COPY, REPORT_REASONS, reportMessage, type ReportState } from '../domain/report-reasons'
import styles from './shots-ui.module.css'

export type ReportAction = (prev: ReportState, formData: FormData) => Promise<ReportState>

/** The Report button, its native dialog (as DeleteShot) and the result line that replaces the button once reported. `backHref` is where "Back to Everyone" goes. */
export function ReportControl({ shotId, action, backHref = '/learn' }: { shotId: string; action: ReportAction; backHref?: string }) {
  const [state, formAction, pending] = useActionState(action, { status: 'idle' } satisfies ReportState)
  // The state an earlier Cancel dismissed: reopening the dialog must not show that stale error.
  const [dismissed, setDismissed] = useState<ReportState | null>(null)
  const [offline, setOffline] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const alert = useRef<HTMLDivElement>(null)
  const result = useRef<HTMLParagraphElement>(null)
  const titleId = useId()
  const bodyId = useId()
  const message = reportMessage(offline ? { status: 'offline' } : state === dismissed ? { status: 'idle' } : state)
  const done = message?.tone === 'success'

  // A new error takes focus so it is announced; the result line takes it when the button is replaced.
  useEffect(() => {
    if (done) result.current?.focus()
    else if (message) alert.current?.focus()
  }, [message, state, done])

  if (done && message) {
    return (
      <p role="status" aria-atomic="true" tabIndex={-1} ref={result} className={styles.reportResult}>
        <Check aria-hidden="true" size={16} strokeWidth={1.75} />
        {message.text}
      </p>
    )
  }

  const close = () => dialog.current?.close()
  return (
    <div className={styles.reportBlock}>
      <button
        type="button"
        className={styles.reportButton}
        aria-haspopup="dialog"
        onClick={() => {
          setOffline(false)
          setDismissed(state)
          dialog.current?.showModal()
          dialog.current?.querySelector('input')?.focus()
        }}
      >
        <Flag aria-hidden="true" size={18} strokeWidth={1.75} />
        {REPORT_COPY.report}
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        aria-busy={pending}
        onCancel={(e) => pending && e.preventDefault()}
        onClick={(e) => e.target === e.currentTarget && !pending && close()}
      >
        <form
          action={formAction}
          className={styles.dialogBody}
          onSubmit={(e) => {
            if (!navigator.onLine) {
              e.preventDefault()
              setOffline(true)
            } else setOffline(false)
          }}
        >
          <h2 id={titleId}>{REPORT_COPY.title}</h2>
          <input type="hidden" name="shotId" value={shotId} />
          <fieldset className={styles.reasons}>
            <legend>{REPORT_COPY.legend}</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r.value} className={styles.reason}>
                <input type="radio" name="reason" value={r.value} required />
                {r.label}
              </label>
            ))}
          </fieldset>
          <p id={bodyId} className={styles.reportPrivacy}>
            {REPORT_COPY.privacy}
          </p>
          {message && (
            <div role="alert" tabIndex={-1} ref={alert} className={styles.dialogMessage}>
              <p className={styles.reportMessage}>
                <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
                {message.text}
              </p>
              {message.link === 'signIn' && <Link href="/login">{REPORT_COPY.signIn}</Link>}
              {message.link === 'backToEveryone' && <Link href={backHref}>{REPORT_COPY.backToEveryone}</Link>}
            </div>
          )}
          <div className={styles.dialogActions}>
            <button type="button" disabled={pending} className={styles.dialogCancel} onClick={close}>
              {REPORT_COPY.cancel}
            </button>
            <button type="submit" disabled={pending} className={styles.dialogConfirm}>
              {pending ? REPORT_COPY.pending : REPORT_COPY.confirm}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
