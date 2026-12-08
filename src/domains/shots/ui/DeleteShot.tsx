'use client'

import { Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { DELETE_COPY, deleteView, type DeleteViewState } from '../domain/archive'
import styles from './shots-ui.module.css'

/** Delete shot button and its native confirm dialog (spec L8 §4); the action redirects to /shots on success. */
export function DeleteShot({ shotId, shared = false, action }: { shotId: string; shared?: boolean; action: (prev: DeleteViewState, formData: FormData) => Promise<DeleteViewState> }) {
  const [state, formAction, pending] = useActionState(action, { status: 'idle' })
  // The state an earlier Cancel dismissed: reopening the dialog must not show that stale error.
  const [dismissed, setDismissed] = useState<DeleteViewState | null>(null)
  const [offline, setOffline] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const alert = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const bodyId = useId()
  const { message, link } = deleteView(state === dismissed ? { status: 'idle' } : state, offline)

  // A new failure (or the offline message) takes focus so it is announced and reachable.
  useEffect(() => {
    if (message) alert.current?.focus()
  }, [message, state])

  const close = () => dialog.current?.close()
  return (
    <div className={styles.deleteBlock}>
      <button
        type="button"
        className={styles.delete}
        onClick={() => {
          setOffline(false)
          setDismissed(state)
          dialog.current?.showModal()
          cancel.current?.focus()
        }}
      >
        <Trash2 aria-hidden="true" size={18} strokeWidth={1.75} />
        {DELETE_COPY.button}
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
          <h2 id={titleId}>{DELETE_COPY.title}</h2>
          <p id={bodyId}>{shared ? DELETE_COPY.bodyShared : DELETE_COPY.body}</p>
          <input type="hidden" name="shotId" value={shotId} />
          {message && (
            <div role="alert" tabIndex={-1} ref={alert} className={styles.dialogMessage}>
              <p>{message}</p>
              {link && <Link href={link.href}>{link.label}</Link>}
            </div>
          )}
          <div className={styles.dialogActions}>
            <button type="button" ref={cancel} autoFocus disabled={pending} className={styles.dialogCancel} onClick={close}>
              {DELETE_COPY.cancel}
            </button>
            <button type="submit" disabled={pending} className={styles.dialogConfirm}>
              {pending ? DELETE_COPY.pending : DELETE_COPY.button}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
