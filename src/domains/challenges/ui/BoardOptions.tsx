'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, ChevronRight, CircleStop, Ellipsis, Link as LinkIcon, LogOut, RefreshCw, Users } from 'lucide-react'
import { BOARD_PAGE_COPY as C, closeErrorCopy, leaveErrorCopy, type ActionCopy, type BoardActions } from '../domain/board-page-model'
import styles from './boards.module.css'

type Result = { ok: true } | { ok: false; error: string }
type Confirm = 'close' | 'leave'

/**
 * The Options disclosure under the board header (design spec B6 §2.3, §3.4, §4): the rows this viewer may use, with Close and
 * Leave confirming in place. The model decides which rows show; this file wires events, focus and the close announcement.
 */
export function BoardOptions({ boardId, boardName, closed, actions, closeAction, leaveAction, mute }: {
  boardId: string
  boardName: string
  closed: boolean
  actions: BoardActions
  closeAction: (boardId: string) => Promise<Result>
  leaveAction: (boardId: string) => Promise<Result>
  /** Slot between the navigation rows and Close / Leave. */
  mute?: ReactNode
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ActionCopy | null>(null)
  const [status, setStatus] = useState('')
  const optionsButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const closeRow = useRef<HTMLButtonElement>(null)
  const leaveRow = useRef<HTMLButtonElement>(null)
  const focusStatusOnClosed = useRef(false)

  // Once the refreshed page says "Closed", focus that status: the Close row it came from is gone.
  useEffect(() => {
    if (!closed || !focusStatusOnClosed.current) return
    focusStatusOnClosed.current = false
    document.getElementById('board-status')?.focus()
  }, [closed])

  useEffect(() => {
    if (confirm) cancelButton.current?.focus() // the safe choice
  }, [confirm])

  function collapse() {
    setOpen(false)
    setConfirm(null)
    setError(null)
    optionsButton.current?.focus()
  }

  function cancel() {
    const row = confirm === 'close' ? closeRow : leaveRow
    setConfirm(null)
    setError(null)
    requestAnimationFrame(() => row.current?.focus())
  }

  async function run(kind: Confirm) {
    if (pending) return
    const copy = kind === 'close' ? closeErrorCopy : leaveErrorCopy
    setError(null) // errors clear on the next press
    if (!navigator.onLine) return setError(copy('offline'))
    setPending(true)
    try {
      const result = await (kind === 'close' ? closeAction : leaveAction)(boardId)
      if (result.ok) {
        if (kind === 'close') {
          focusStatusOnClosed.current = true
          setOpen(false)
          setConfirm(null)
          setStatus('')
          requestAnimationFrame(() => setStatus(C.closedStatus))
          router.refresh()
        } else {
          router.push('/boards')
        }
      } else {
        setError(copy(result.error))
        if (result.error === 'forbidden' && kind === 'close') router.refresh() // show the real state
      }
    } catch {
      setError(copy(navigator.onLine ? 'server_error' : 'offline'))
    } finally {
      setPending(false)
    }
  }

  const leave = actions.leave
  const confirmBlock = (kind: Confirm) => (
    <div className={styles.optionConfirm}>
      <p>{kind === 'close' ? C.closeConfirm(boardName) : C.leaveConfirm(boardName)}</p>
      <div className={styles.confirmRow}>
        <button type="button" className={`${styles.btn} ${styles.primary} ${styles.inkPrimary}`} aria-disabled={pending || undefined} onClick={() => void run(kind)}>
          {pending ? (kind === 'close' ? C.closing : C.leaving) : kind === 'close' ? C.closeBoard : C.leaveBoard}
        </button>
        <button type="button" ref={cancelButton} className={`${styles.btn} ${styles.ghost}`} aria-disabled={pending || undefined} onClick={() => !pending && cancel()}>
          {C.cancel}
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.alert}>
          <AlertCircle aria-hidden="true" size={18} strokeWidth={1.75} />
          <span>
            {error.message}
            {error.link && (
              <>
                {' '}
                <Link href={error.link.href}>{error.link.label}</Link>
              </>
            )}
          </span>
        </p>
      )}
    </div>
  )

  return (
    <>
      <p role="status" aria-atomic="true" className={styles.srOnly}>
        {status}
      </p>
      <button type="button" ref={optionsButton} className={`${styles.btn} ${styles.ghost}`} aria-expanded={open} aria-controls="board-options" onClick={() => (open ? collapse() : setOpen(true))}>
        <Ellipsis aria-hidden="true" size={18} strokeWidth={1.75} />
        {C.options}
      </button>
      {open && (
        <div
          id="board-options"
          role="group"
          aria-label={C.optionsLabel}
          className={styles.optionsPanel}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.stopPropagation()
            collapse()
          }}
        >
          <ul className={styles.optionsList}>
            {actions.invite && (
              <li>
                <Link href={`/boards/${boardId}?invite`} scroll={false} className={styles.optionRow} onClick={() => setOpen(false)}>
                  <LinkIcon aria-hidden="true" size={18} strokeWidth={1.75} />
                  {C.inviteLink}
                  <ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />
                </Link>
              </li>
            )}
            {actions.regenerate && (
              <li>
                <Link href={`/boards/${boardId}?invite=regenerate`} scroll={false} className={styles.optionRow} onClick={() => setOpen(false)}>
                  <RefreshCw aria-hidden="true" size={18} strokeWidth={1.75} />
                  {C.regenerateLink}
                  <ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />
                </Link>
              </li>
            )}
            {actions.members && (
              <li>
                <Link href={`/boards/${boardId}/members`} className={styles.optionRow}>
                  <Users aria-hidden="true" size={18} strokeWidth={1.75} />
                  {C.members}
                  <ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />
                </Link>
              </li>
            )}
          </ul>
          {mute && (
            <>
              <hr className={styles.optionRule} />
              {mute}
            </>
          )}
          {(actions.close || leave.show) && <hr className={styles.optionRule} />}
          <ul className={styles.optionsList}>
            {actions.close && (
              <li>
                {confirm === 'close' ? (
                  confirmBlock('close')
                ) : (
                  <button type="button" ref={closeRow} className={styles.optionRow} onClick={() => (setError(null), setConfirm('close'))}>
                    <CircleStop aria-hidden="true" size={18} strokeWidth={1.75} />
                    {C.closeBoard}
                  </button>
                )}
              </li>
            )}
            {leave.show && (
              <li>
                {confirm === 'leave' ? (
                  confirmBlock('leave')
                ) : (
                  <>
                    <button
                      type="button"
                      ref={leaveRow}
                      className={styles.optionRow}
                      aria-disabled={leave.blocked ? true : undefined}
                      aria-describedby={leave.blocked ? 'leave-blocked' : undefined}
                      onClick={() => {
                        if (leave.blocked) return
                        setError(null)
                        setConfirm('leave')
                      }}
                    >
                      <LogOut aria-hidden="true" size={18} strokeWidth={1.75} />
                      {C.leaveBoard}
                    </button>
                    {leave.blocked && (
                      <p id="leave-blocked" className={styles.optionNote}>
                        {leave.blocked}
                      </p>
                    )}
                  </>
                )}
              </li>
            )}
          </ul>
        </div>
      )}
    </>
  )
}
