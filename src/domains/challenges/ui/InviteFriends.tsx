'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, Check, UserPlus } from 'lucide-react'
import {
  BOARD_INVITE_COPY as COPY,
  inviteButtonName,
  inviteRowName,
  settleInviteCall,
  settleInviteResult,
  sortInvitableFriends,
  type InviteCallResult,
  type InviteFriendRow,
  type InviteResult,
  type InviteSettlement,
} from '../domain/board-invite-model'
import styles from './boards.module.css'

type FriendAction = (boardId: unknown, username: unknown) => Promise<InviteCallResult>
type Kind = 'invite' | 'cancel'
type Plan = { username: string; want: Kind | null; leaveTo: string | null }

/**
 * The invite sheet's friends section (F4): the owner's accepted Friends A-Z with Invite or Invited + Cancel, then the help line.
 * No optimistic updates: a row changes when the server answers and `router.refresh()` re-reads the list.
 */
export function InviteFriends({ boardId, friends, invite, cancelInvite, onStatus, focusFallback }: {
  boardId: string
  /** Null when the route's read failed. */
  friends: readonly InviteFriendRow[] | null
  invite: FriendAction
  cancelInvite: FriendAction
  onStatus: (text: string) => void
  /** Where focus goes when the pressed row is gone and no row is left (Share or Copy). */
  focusFallback: () => void
}) {
  const router = useRouter()
  const list = useRef<HTMLUListElement>(null)
  const plan = useRef<Plan | null>(null)
  const rows = friends && sortInvitableFriends(friends)

  // After the refresh: Cancel after Invite, Invite after Cancel; a row that is gone hands focus to the next, else the previous.
  useEffect(() => {
    const p = plan.current
    if (!p) return
    plan.current = null
    const row = (u: string | null) => [...(list.current?.querySelectorAll<HTMLElement>('li') ?? [])].find((li) => li.dataset.username === u)
    const mine = row(p.username)
    const target = mine
      ? (p.want && mine.querySelector<HTMLElement>(`button[data-act="${p.want === 'invite' ? 'cancel' : 'invite'}"]`)) || mine.querySelector<HTMLElement>('button:not([disabled])')
      : row(p.leaveTo)?.querySelector<HTMLElement>('button:not([disabled])')
    if (target) target.focus()
    else if (!mine) focusFallback()
  }, [friends, focusFallback])

  // The sheet unmounts while an answer is pending (the Board closed or the swap started): the page takes focus at the h1,
  // unless focus already left the sheet (Close hands it to Invite).
  useEffect(
    () => () => {
      const a = document.activeElement
      if (plan.current && (!a || a === document.body)) document.querySelector('h1')?.focus()
    },
    [],
  )

  const settled = (username: string, kind: Kind, result: InviteResult) => {
    const s = settleInviteResult(kind, result, { subject: username, id: username, ids: rows?.map((r) => r.username) ?? [], boardId: null })
    if (s.status) onStatus(s.status)
    if (s.focus) plan.current = { username: s.focus.id, want: s.focus.want === 'invite' || s.focus.want === 'cancel' ? s.focus.want : null, leaveTo: s.focus.leaveTo }
    if (s.refresh) router.refresh() // the page decides again who may invite
    return s.alert
  }

  return (
    <>
      {rows === null && <p className={styles.friendsNote}>{COPY.loadFailed}</p>}
      {rows?.length === 0 && (
        <p className={styles.friendsNote}>
          <Link href="/friends" className={styles.inlineLink}>
            {COPY.emptyLink}
          </Link>
          {COPY.emptyRest}
        </p>
      )}
      {rows && rows.length > 0 && (
        <ul aria-labelledby="invite-title" className={styles.invList} ref={list}>
          {rows.map((f) => (
            <Row key={f.username} friend={f} boardId={boardId} actions={{ invite, cancel: cancelInvite }} onStatus={onStatus} settled={settled} />
          ))}
        </ul>
      )}
      <p id="invite-friends-help" className={styles.privacy}>
        {COPY.help}
      </p>
    </>
  )
}

function Row({ friend, boardId, actions, onStatus, settled }: {
  friend: InviteFriendRow
  boardId: string
  actions: Record<Kind, FriendAction>
  onStatus: (text: string) => void
  settled: (username: string, kind: Kind, result: InviteResult) => InviteSettlement['alert']
}) {
  const { username } = friend
  const [busy, setBusy] = useState<Kind | null>(null)
  const [error, setError] = useState<{ text: string; signIn: boolean } | null>(null)
  const rest = inviteRowName(friend).slice(username.length) // " · Display name", or nothing

  const submit = (kind: Kind) => async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const name = new FormData(event.currentTarget).get('username')
    setError(null)
    onStatus('') // so identical text announces again
    setBusy(kind)
    const { result } = await settleInviteCall(() => actions[kind](boardId, name), navigator.onLine)
    setBusy(null)
    setError(settled(username, kind, result))
  }

  const form = (kind: Kind, pending: string, label: string, className: string | undefined, icon?: React.ReactNode) => (
    <form onSubmit={submit(kind)} className={styles.invForm}>
      <input type="hidden" name="username" value={username} />
      <button
        type="submit"
        data-act={kind}
        className={`${styles.btn} ${className}`}
        aria-label={busy ? undefined : inviteButtonName(kind, username)}
        aria-describedby={kind === 'invite' ? 'invite-friends-help' : undefined}
        aria-disabled={busy ? true : undefined}
      >
        {icon}
        {busy === kind ? pending : label}
      </button>
    </form>
  )
  const invited = friend.state === 'invited'
  return (
    <li data-username={username} className={styles.invRow}>
      <div className={`${styles.invMain} ${invited ? styles.invStacked : ''}`}>
        <span className={styles.invName}>
          <span className={styles.invUser}>{username}</span>
          {rest && <span className={styles.invDisplay}>{rest}</span>}
        </span>
        {invited ? (
          <div className={styles.invPair}>
            <button type="button" disabled className={styles.invitedState} aria-label={inviteButtonName('invited', username)}>
              <Check aria-hidden="true" size={18} strokeWidth={1.75} />
              {COPY.invited}
            </button>
            {form('cancel', COPY.cancelling, COPY.cancel, styles.ghost)}
          </div>
        ) : (
          form('invite', COPY.inviting, COPY.invite, styles.primary, <UserPlus aria-hidden="true" size={18} strokeWidth={1.75} />)
        )}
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
