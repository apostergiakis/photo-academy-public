'use client'
import { AlertCircle, Undo2, UserMinus, X } from 'lucide-react'
import Link from 'next/link'
import { unstable_rethrow } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import {
  FRIENDS_PAGE_COPY as COPY,
  removeConfirmText,
  rowButtonName,
  rowName,
  rowResultMessage,
  type ClientFriend,
  type RowAction,
  type RowResult,
} from '../domain/friends-page-model'
import { useFriendsLive, useHydrated } from './FriendsLive'
import styles from './friends.module.css'

type RowServerAction = (formData: FormData) => Promise<{ result: RowResult }>
type Actions = { respond: RowServerAction; undo: RowServerAction; remove: RowServerAction }
type Leaving = { username: string; next: string | null; prev: string | null }

const HEADING = 'friends-title'
// React types a form action as returning void; before hydration the server action's result is simply not used.
const native = (server: RowServerAction) => server as unknown as (formData: FormData) => Promise<void>

/** One section's `<ul>`: a small form per button (works without JavaScript), pending labels, inline Remove confirm, focus moves. */
export function FriendRows({ rows, headingId, actions }: { rows: ClientFriend[]; headingId: string; actions: Actions }) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const leaving = useRef<Leaving | null>(null)
  const list = useRef<HTMLUListElement>(null)

  // After the refresh: focus the next row's first button, else the previous row's, else the h1. Never follows the row to
  // another section.
  useEffect(() => {
    const l = leaving.current
    if (!l) return
    leaving.current = null
    if (rows.some((r) => r.username === l.username)) return
    const first = (u: string | null) => list.current?.querySelector<HTMLElement>(`li[data-username="${u}"] button`)
    ;(first(l.next) ?? first(l.prev) ?? document.getElementById(HEADING))?.focus()
  }, [rows])
  // The last row of the section left: the list is gone, so the h1 takes focus.
  useEffect(
    () => () => {
      if (leaving.current) document.getElementById(HEADING)?.focus()
    },
    [],
  )

  const markLeaving = (username: string) => {
    const i = rows.findIndex((r) => r.username === username)
    leaving.current = { username, next: rows[i + 1]?.username ?? null, prev: rows[i - 1]?.username ?? null }
  }

  return (
    <ul aria-labelledby={headingId} className={styles.list} ref={list}>
      {rows.map((row) => (
        <Row
          key={row.username}
          row={row}
          actions={actions}
          confirming={confirming === row.username}
          setConfirming={(open) => setConfirming(open ? row.username : null)}
          markLeaving={markLeaving}
          clearLeaving={() => (leaving.current = null)}
        />
      ))}
    </ul>
  )
}

function Row({
  row,
  actions,
  confirming,
  setConfirming,
  markLeaving,
  clearLeaving,
}: {
  row: ClientFriend
  actions: Actions
  confirming: boolean
  setConfirming: (open: boolean) => void
  markLeaving: (username: string) => void
  clearLeaving: () => void
}) {
  const { username } = row
  const rest = rowName(row).slice(username.length) // " · Display name", or nothing
  const live = useFriendsLive()
  const hydrated = useHydrated()
  const [busy, setBusy] = useState<RowAction | null>(null)
  const [error, setError] = useState<{ text: string; signIn: boolean } | null>(null)
  const removeButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (confirming) {
      wasOpen.current = true
      cancelButton.current?.focus() // the safe choice
    } else if (wasOpen.current) {
      wasOpen.current = false
      removeButton.current?.focus()
    }
  }, [confirming])

  const run = (kind: RowAction, server: RowServerAction) => async (formData: FormData) => {
    if (busy) return
    setError(null)
    live.setMessage('')
    let result: RowResult
    if (!navigator.onLine) result = 'offline'
    else {
      setBusy(kind)
      markLeaving(username)
      try {
        result = (await server(formData)).result
      } catch (e) {
        unstable_rethrow(e)
        result = 'offline'
      }
      setBusy(null)
    }
    const m = rowResultMessage(kind, result, username)
    if (m.kind === 'status') live.setMessage(m.text)
    else {
      clearLeaving()
      setError({ text: m.text, signIn: result === 'unauthenticated' })
    }
  }

  // Button label, or its pending label for the pressed one. The accessible name only carries the person while idle.
  const label = (kind: RowAction) => COPY.buttons[kind][busy === kind ? 'busy' : 'idle']
  const form = (kind: RowAction, server: RowServerAction, button: React.ReactNode, hidden?: [string, string]) => (
    <form
      action={hydrated ? run(kind, server) : native(server)}
      onSubmit={(event) => busy && event.preventDefault()}
      className={styles.actionForm}
    >
      <input type="hidden" name="username" value={username} />
      {hidden && <input type="hidden" name={hidden[0]} value={hidden[1]} />}
      {button}
    </form>
  )
  const button = (kind: RowAction, className: string | undefined, icon?: React.ReactNode, ref?: React.Ref<HTMLButtonElement>) => (
    <button
      type="submit"
      ref={ref}
      className={className}
      aria-label={busy ? undefined : rowButtonName(kind, username)}
      aria-disabled={busy ? true : undefined}
    >
      {icon}
      {label(kind)}
    </button>
  )
  const icon = (Icon: typeof X) => <Icon aria-hidden="true" size={18} strokeWidth={1.75} />

  let actionsEl: React.ReactNode
  if (row.state === 'incoming')
    actionsEl = (
      <div className={styles.pair}>
        {form('accept', actions.respond, button('accept', styles.primary), ['accept', 'true'])}
        {form('decline', actions.respond, button('decline', styles.ghost), ['accept', 'false'])}
      </div>
    )
  else if (row.state === 'declined') actionsEl = form('undo', actions.undo, button('undo', styles.ghost, icon(Undo2)))
  else if (row.state === 'requested') actionsEl = form('withdraw', actions.remove, button('withdraw', styles.ghost, icon(X)))
  else if (confirming) actionsEl = null
  else
    // Remove opens the confirm instead of posting (without JavaScript it posts straight away).
    actionsEl = (
      <form
        action={hydrated ? () => setConfirming(true) : native(actions.remove)}
        onSubmit={(event) => busy && event.preventDefault()}
        className={styles.actionForm}
      >
        <input type="hidden" name="username" value={username} />
        {button('remove', styles.ghost, icon(UserMinus), removeButton)}
      </form>
    )

  return (
    <li data-username={username} className={styles.row}>
      <div className={styles.rowMain}>
        <span className={styles.name}>
          {/* The username in Inter 500, the display name muted: two runs of one sentence. */}
          <span className={styles.username}>{username}</span>
          {rest && <span className={styles.display}>{rest}</span>}
        </span>
        {actionsEl}
      </div>
      {confirming && (
        <div
          className={styles.confirm}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !busy) setConfirming(false)
          }}
        >
          <p id={`friends-confirm-${username}`} className={styles.confirmText}>
            {removeConfirmText(username)}
          </p>
          <div className={styles.pair}>
            <form action={hydrated ? run('remove', actions.remove) : native(actions.remove)} onSubmit={(event) => busy && event.preventDefault()} className={styles.actionForm}>
              <input type="hidden" name="username" value={username} />
              <button
                type="submit"
                className={styles.ink}
                aria-label={busy ? undefined : rowButtonName('removeConfirm', username)}
                aria-describedby={`friends-confirm-${username}`}
                aria-disabled={busy ? true : undefined}
              >
                {busy === 'remove' ? COPY.buttons.remove.busy : COPY.removeFriend}
              </button>
            </form>
            <button type="button" ref={cancelButton} className={styles.ghost} aria-disabled={busy ? true : undefined} onClick={() => !busy && setConfirming(false)}>
              {COPY.cancel}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className={styles.message}>
          <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
          {error.text}
          {error.signIn && (
            <>
              {' '}
              <Link href="/login" className={styles.signIn}>
                {COPY.signIn}
              </Link>
            </>
          )}
        </p>
      )}
    </li>
  )
}
