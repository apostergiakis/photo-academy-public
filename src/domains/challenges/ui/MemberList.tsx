'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, UserMinus } from 'lucide-react'
import { BOARD_PAGE_COPY as C, removeErrorCopy, type ActionCopy } from '../domain/board-page-model'
import styles from './boards.module.css'

export type MemberRow = {
  userId: string
  /** "You", the display name or "Member N". */
  name: string
  creator: boolean
  /** "2 of 3", or null when the Shots could not be counted. */
  progress: string | null
}
type Result = { ok: true } | { ok: false; error: string }

/**
 * The creator's member list (design spec B6 §2.6, §3.5): a row per member, Remove with an inline confirm. `blocked` is the reason
 * while a swap is running on an open Board; every Remove then stays focusable but does nothing. Others see rows only.
 */
export function MemberList({ boardId, rows, canRemove, blocked, removeAction }: {
  boardId: string
  rows: readonly MemberRow[]
  canRemove: boolean
  blocked: string | null
  removeAction: (input: { boardId: string; userId: string }) => Promise<Result>
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ActionCopy | null>(null)
  const [status, setStatus] = useState('')
  const cancelButton = useRef<HTMLButtonElement>(null)
  const afterRemove = useRef<string | null>(null) // the element id to focus once the refreshed list arrives

  useEffect(() => {
    if (confirming) cancelButton.current?.focus() // the safe choice
  }, [confirming])

  useEffect(() => {
    const id = afterRemove.current
    if (id === null) return
    afterRemove.current = null
    document.getElementById(id)?.focus()
  }, [rows])

  async function remove(row: MemberRow) {
    if (pending) return
    setError(null)
    if (!navigator.onLine) return setError(removeErrorCopy('offline', row.name))
    setPending(true)
    try {
      const result = await removeAction({ boardId, userId: row.userId })
      if (result.ok) {
        const removable = rows.filter((r) => !r.creator)
        const at = removable.findIndex((r) => r.userId === row.userId)
        const next = removable[at + 1] ?? removable[at - 1]
        afterRemove.current = next ? `remove-${next.userId}` : 'members-title'
        setConfirming(null)
        setStatus('')
        requestAnimationFrame(() => setStatus(C.removedStatus(row.name)))
        router.refresh()
      } else {
        setError(removeErrorCopy(result.error, row.name))
        if (result.error === 'forbidden') router.refresh()
      }
    } catch {
      setError(removeErrorCopy(navigator.onLine ? 'server_error' : 'offline', row.name))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <p role="status" aria-atomic="true" className={styles.srOnly}>
        {status}
      </p>
      <ul className={styles.memberRows}>
        {rows.map((row) => {
          const sub = [row.creator ? 'Creator' : null, row.progress].filter(Boolean).join(' · ')
          const open = confirming === row.userId
          return (
            <li key={row.userId} className={styles.memberRow}>
              <div className={styles.memberRowTop}>
                <div>
                  <p className={styles.memberName}>{row.name}</p>
                  {sub && <p className={styles.memberSub}>{sub}</p>}
                </div>
                {canRemove && !row.creator && !open && (
                  <button
                    type="button"
                    id={`remove-${row.userId}`}
                    className={`${styles.btn} ${styles.ghost}`}
                    aria-label={`${C.remove} ${row.name}`}
                    aria-disabled={blocked ? true : undefined}
                    aria-describedby={blocked ? 'remove-blocked' : undefined}
                    onClick={() => {
                      if (blocked) return
                      setError(null)
                      setConfirming(row.userId)
                    }}
                  >
                    <UserMinus aria-hidden="true" size={18} strokeWidth={1.75} />
                    {C.remove}
                  </button>
                )}
              </div>
              {open && (
                <div className={styles.optionConfirm}>
                  <p>{C.removeConfirm(row.name)}</p>
                  <div className={styles.confirmRow}>
                    <button type="button" className={`${styles.btn} ${styles.primary} ${styles.inkPrimary}`} aria-disabled={pending || undefined} onClick={() => void remove(row)}>
                      {pending ? C.removing : C.remove}
                    </button>
                    <button
                      type="button"
                      ref={cancelButton}
                      className={`${styles.btn} ${styles.ghost}`}
                      aria-disabled={pending || undefined}
                      onClick={() => {
                        if (pending) return
                        setConfirming(null)
                        setError(null)
                        requestAnimationFrame(() => document.getElementById(`remove-${row.userId}`)?.focus())
                      }}
                    >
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
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
