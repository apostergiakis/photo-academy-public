'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircle, Check } from 'lucide-react'
import {
  BOARD_INVITE_COPY as COPY,
  inviteButtonName,
  inviteRowText,
  settleInviteCall,
  settleInviteResult,
  sortBoardInvites,
  type BoardInviteRowData,
  type InviteCallResult,
  type InviteSettlement,
  type InviteResult,
} from '../domain/board-invite-model'
import styles from './boards.module.css'

type BoardAction = (boardId: unknown) => Promise<InviteCallResult>
type Kind = 'join' | 'decline'
type Message = { text: string; stale: boolean }

const unavailable: BoardAction = async () => ({ ok: false, error: 'server_error' })

/**
 * The /boards page status line (always in the DOM, so a row can leave with its message kept) and, with at least one invite,
 * the Invites section: Join (opens the Board) and Decline per row, newest first. No optimistic updates; the row leaves on refresh.
 */
export function BoardInvites({ invites, accept = unavailable, decline = unavailable }: {
  invites: readonly BoardInviteRowData[]
  /** The page passes acceptBoardInviteAction and declineBoardInviteAction; absent means the buttons report a server error. */
  accept?: BoardAction
  decline?: BoardAction
}) {
  const router = useRouter()
  const list = useRef<HTMLUListElement>(null)
  const leaving = useRef<{ boardId: string; next: string | null } | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const rows = sortBoardInvites(invites)

  // After the refresh a row that left hands focus to the next invite's Join, else the previous one's, else the h1.
  useEffect(() => {
    const l = leaving.current
    if (!l) return
    leaving.current = null
    if (invites.some((i) => i.boardId === l.boardId)) return
    const next = [...(list.current?.querySelectorAll<HTMLElement>('li') ?? [])].find((li) => li.dataset.board === l.next)
    ;(next?.querySelector<HTMLElement>('button') ?? document.getElementById('boards-title'))?.focus()
  }, [invites])

  const settled = (invite: BoardInviteRowData, kind: Kind, result: InviteResult, boardId: string | null) => {
    const s = settleInviteResult(kind, result, { subject: invite.boardName, id: invite.boardId, ids: rows.map((r) => r.boardId), boardId })
    if (s.navigateTo) router.push(s.navigateTo) // the Board page announces itself
    if (s.status) setMessage({ text: s.status, stale: result !== 'ok' })
    if (s.focus) leaving.current = { boardId: s.focus.id, next: s.focus.leaveTo }
    if (s.refresh) router.refresh()
    return s.alert
  }

  return (
    <>
      <p role="status" aria-atomic="true" id="boards-status" className={styles.pageStatus}>
        {message && (
          <>
            {message.stale ? <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} /> : <Check aria-hidden="true" size={16} strokeWidth={1.75} />}
            {message.text}
          </>
        )}
      </p>
      {rows.length > 0 && (
        <section aria-labelledby="board-invites-heading" className={styles.invites}>
          <h2 id="board-invites-heading">{COPY.invitesHeading}</h2>
          <ul aria-labelledby="board-invites-heading" className={`${styles.list} ${styles.listUnderHeading}`} ref={list}>
            {rows.map((invite) => (
              <Row key={invite.boardId} invite={invite} actions={{ join: accept, decline }} clear={() => setMessage(null)} settled={settled} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function Row({ invite, actions, clear, settled }: {
  invite: BoardInviteRowData
  actions: Record<Kind, BoardAction>
  clear: () => void
  settled: (invite: BoardInviteRowData, kind: Kind, result: InviteResult, boardId: string | null) => InviteSettlement['alert']
}) {
  const [busy, setBusy] = useState<Kind | null>(null)
  const [error, setError] = useState<{ text: string; signIn: boolean } | null>(null)
  const text = inviteRowText(invite)

  const submit = (kind: Kind) => async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const id = new FormData(event.currentTarget).get('board_id')
    setError(null)
    clear()
    setBusy(kind)
    const { result, boardId } = await settleInviteCall(() => actions[kind](id), navigator.onLine)
    setBusy(null)
    setError(settled(invite, kind, result, boardId))
  }

  // Both buttons of the row are disabled while either is pending; the pressed one shows its pending label.
  const form = (kind: Kind, pending: string, label: string, className: string | undefined): ReactNode => (
    <form onSubmit={submit(kind)} className={styles.invForm}>
      <input type="hidden" name="board_id" value={invite.boardId} />
      <button
        type="submit"
        className={`${styles.btn} ${className}`}
        aria-label={busy ? undefined : inviteButtonName(kind, invite.boardName)}
        aria-disabled={busy ? true : undefined}
      >
        {busy === kind ? pending : label}
      </button>
    </form>
  )
  return (
    <li data-board={invite.boardId} className={styles.invRow}>
      <div className={`${styles.invMain} ${styles.invStacked}`}>
        <p className={styles.invText}>
          <span className={styles.invBoard}>{invite.boardName}</span>
          <span className={styles.invFrom}>{text.slice(invite.boardName.length)}</span>
        </p>
        <div className={styles.invPair}>
          {form('join', COPY.joining, COPY.join, styles.primary)}
          {form('decline', COPY.declining, COPY.decline, styles.ghost)}
        </div>
      </div>
      {error && (
        <p role="alert" className={`${styles.alert} ${styles.rowAlert}`}>
          <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
          <span>
            {error.text}
            {error.signIn && (
              <>
                {' '}
                <Link href="/login" className={styles.inlineLink}>
                  {COPY.signIn}
                </Link>
              </>
            )}
          </span>
        </p>
      )}
    </li>
  )
}
