'use client'
import { AlertCircle } from 'lucide-react'
import { unstable_rethrow } from 'next/navigation'
import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import {
  ADMIN_USERS_COPY as COPY,
  DELETE_ACCOUNT_COPY,
  deleteBoardsLine,
  deleteShotsLine,
  type DeleteAccountState,
} from '../domain/admin-accounts'
import styles from './admin-users.module.css'
import login from './LoginForm.module.css'

type Boards = { status: 'counting' } | { status: 'loaded'; count: number } | { status: 'failed' }
type Props = {
  account: { userId: string; username: string }
  shotCount: number
  action: (prev: DeleteAccountState, formData: FormData) => Promise<DeleteAccountState>
  boardsCountAction: (userId: string) => Promise<{ status: 'loaded'; count: number } | { status: 'error' }>
  /** Cancel, Escape or a backdrop click closed the dialog. */
  onClose?: () => void
  /** The account was deleted. */
  onDone?: (username: string) => void
  /** TEST SEAM only (production never passes it): the Boards count, the typed value, a submit in flight or a result. */
  initial?: { boards?: Boards; typed?: string; pending?: boolean; state?: DeleteAccountState }
}

const IDLE: DeleteAccountState = { status: 'idle' }

/** The Delete account confirm (spec A4): a native modal that names what goes and needs the exact username typed. */
export function DeleteAccountDialog({ account, shotCount, action, boardsCountAction, onClose, onDone, initial }: Props) {
  const { userId, username } = account
  const id = `account-${userId}-delete`
  const [boards, setBoards] = useState<Boards>(initial?.boards ?? { status: 'counting' })
  const [typed, setTyped] = useState(initial?.typed ?? '')
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const alert = useRef<HTMLParagraphElement>(null)
  const alive = useRef(true)

  const [state, submit, isPending] = useActionState(async (_prev: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> => {
    // The server repeats this check; here it only saves a round trip.
    if (formData.get('confirm') !== username) return { status: 'error', code: 'mismatch', message: DELETE_ACCOUNT_COPY.mismatch }
    const offline: DeleteAccountState = { status: 'error', code: 'server_error', message: COPY.offline }
    if (!navigator.onLine) return offline
    try {
      const result = await action(IDLE, formData)
      if (result.status === 'done') onDone?.(result.username)
      return result
    } catch (error) {
      unstable_rethrow(error)
      return offline
    }
  }, initial?.state ?? IDLE)
  const pending = isPending || initial?.pending === true

  const count = () => {
    boardsCountAction(userId).then(
      (r) => alive.current && setBoards(r.status === 'loaded' ? r : { status: 'failed' }),
      () => alive.current && setBoards({ status: 'failed' }),
    )
  }

  // Opening is mounting: show the modal, focus the field (the button stays inactive until it matches), count the Boards.
  useEffect(() => {
    alive.current = true
    dialog.current?.showModal()
    input.current?.focus()
    count()
    return () => {
      alive.current = false // a late count for a closed dialog is dropped
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per open; the dialog remounts for another row
  }, [])

  useEffect(() => {
    if (state.status !== 'error') return
    if (state.code === 'mismatch') input.current?.focus()
    else alert.current?.focus()
  }, [state])

  const mismatch = state.status === 'error' && state.code === 'mismatch' ? state.message : ''
  const alertText = state.status === 'error' && !mismatch ? state.message : ''
  const reason = pending ? null : boards.status === 'counting' ? COPY.counting : boards.status === 'failed' ? COPY.countFailed : typed !== username ? COPY.typeToEnable : null
  const inactive = pending || reason !== null
  const close = () => {
    if (!pending) dialog.current?.close()
  }

  return (
    <dialog
      ref={dialog}
      id={`${id}-dialog`}
      className={styles.dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      aria-busy={pending || undefined}
      onCancel={(e) => pending && e.preventDefault()}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <form
        noValidate
        className={styles.dialogBody}
        onSubmit={(e) => {
          // Submitted by hand, not through action=, so React does not reset the typed value after a failure. Nothing is
          // sent while counting, after a failed count or mid-delete; a loaded mismatch stops at the client check.
          e.preventDefault()
          if (pending || boards.status !== 'loaded') return
          const formData = new FormData(e.currentTarget)
          startTransition(() => submit(formData))
        }}
      >
        <h2 id={`${id}-title`} className={styles.dialogTitle}>{`Delete ${username}?`}</h2>
        <div id={`${id}-body`}>
          <p>{COPY.deleteIntro}</p>
          <ul className={styles.dialogList}>
            <li>{deleteShotsLine(shotCount)}</li>
            <li>
              <p id={`${id}-boards`} role="status" tabIndex={-1} className={styles.boardsLine}>
                {boards.status === 'loaded' ? (
                  deleteBoardsLine(boards.count)
                ) : boards.status === 'failed' ? (
                  COPY.countFailed
                ) : (
                  <>
                    <span aria-hidden="true" className={styles.skeleton} />
                    <span className={styles.srOnly}>{COPY.counting}</span>
                  </>
                )}
              </p>
              {boards.status === 'failed' && (
                <button
                  type="button"
                  className={styles.ghost}
                  onClick={() => {
                    setBoards({ status: 'counting' })
                    document.getElementById(`${id}-boards`)?.focus()
                    count()
                  }}
                >
                  {COPY.countAgain}
                </button>
              )}
            </li>
          </ul>
          <p className={styles.dialogFinal}>{COPY.deleteFinal}</p>
        </div>
        <input type="hidden" name="userId" value={userId} />
        <div className={`${login.field} ${styles.dialogField}`}>
          <label htmlFor={`${id}-confirm`} className={login.label}>{`Type ${username} to confirm`}</label>
          <input
            ref={input}
            id={`${id}-confirm`}
            name="confirm"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            readOnly={pending}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-invalid={mismatch ? true : undefined}
            aria-describedby={mismatch ? `${id}-confirm-error` : undefined}
            className={login.input}
          />
          {mismatch && (
            <p id={`${id}-confirm-error`} className={`${login.error} ${styles.fieldError}`}>
              <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
              {mismatch}
            </p>
          )}
        </div>
        <p id={`${id}-alert`} ref={alert} role="alert" tabIndex={-1} className={styles.alert}>
          {alertText && (
            <>
              <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
              {alertText}
            </>
          )}
        </p>
        <p role="status" className={styles.pendingLine}>
          {pending && `Deleting ${username}'s photos, then the account. A large account can take a minute; keep this page open.`}
        </p>
        {reason && (
          <span id={`${id}-reason`} className={styles.srOnly}>
            {reason}
          </span>
        )}
        <div className={styles.dialogActions}>
          <button type="button" className={styles.ghost} aria-disabled={pending || undefined} onClick={close}>
            {COPY.cancel}
          </button>
          <button
            type="submit"
            className={styles.confirm}
            aria-disabled={inactive || undefined}
            aria-describedby={reason ? `${id}-reason` : undefined}
          >
            {pending ? COPY.deleting : COPY.deleteConfirm}
          </button>
        </div>
      </form>
    </dialog>
  )
}
