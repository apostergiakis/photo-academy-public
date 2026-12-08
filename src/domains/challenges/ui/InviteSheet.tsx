'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AlertCircle, Check, Copy, RefreshCw, Share, X } from 'lucide-react'
import { BOARD_COPY, regenerateErrorCopy } from '../domain/board-form-model'
import { BOARD_INVITE_COPY, type InviteCallResult, type InviteFriendRow } from '../domain/board-invite-model'
import type { BoardError } from '../server/boards'
import { InviteFriends } from './InviteFriends'
import styles from './boards.module.css'

type RegenerateAction = (boardId: unknown) => Promise<{ ok: true; code: string } | { ok: false; error: BoardError }>

type FriendAction = (boardId: unknown, username: unknown) => Promise<InviteCallResult>

const noSubscribe = () => () => {}
const COPIED_MS = 2000

/**
 * Invite friends and the invite link in a modal sheet (`?invite`, creator of an open Board only: the page decides). The friends
 * lead (F4); Share uses the Web Share API where it exists, Copy everywhere. The Board code is never named; the screen says "invite link".
 */
export function InviteSheet({ boardId, code: initialCode, regenerate, friends, invite, cancelInvite, confirmFirst = false }: {
  boardId: string
  code: string
  regenerate: RegenerateAction
  /** F4: the creator's Friends who can be invited, or null when the page's read failed (the link still works). */
  friends: readonly InviteFriendRow[] | null
  invite: FriendAction
  cancelInvite: FriendAction
  /** B6: `?invite=regenerate` opens with the regenerate confirm expanded and focus on Cancel. */
  confirmFirst?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const dialog = useRef<HTMLDialogElement>(null)
  const urlText = useRef<HTMLParagraphElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const regenButton = useRef<HTMLButtonElement>(null)
  const [code, setCode] = useState(initialCode)
  const [status, setStatus] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirming, setConfirming] = useState(confirmFirst)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<BoardError | 'offline' | null>(null)
  // The origin and Web Share exist only in the browser; the server render shows the path alone.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => '')
  const canShare = useSyncExternalStore(noSubscribe, () => typeof navigator.share === 'function', () => false)
  const url = `${origin}/boards/join/${code}`
  const c = BOARD_COPY.sheet

  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal() // modal: the page behind is inert and focus stays inside
  }, [])

  // Initial focus: Invite of the first invitable friend, else Share when the browser has it, else Copy (showModal alone would land on Close).
  useEffect(() => {
    const firstInvite = dialog.current?.querySelector<HTMLElement>('button[data-act="invite"]')
    ;(firstInvite ?? primary.current)?.focus()
  }, [canShare])
  const focusLink = useCallback(() => primary.current?.focus(), [])

  useEffect(() => {
    if (confirmFirst) cancel.current?.focus() // the safe choice, after the primary focus above
  }, [confirmFirst])

  // Closing drops `?invite`; focus goes to Invite, which is also where the sheet opened from (or the page it opened on).
  // The modal dialog makes the page inert, so it closes first: focusing Invite while it is open would fall back to <body>.
  // Escape (`cancel`, default prevented), Close and the backdrop all route here; the dialog's own `close` event does not, so no re-entry.
  const close = useCallback(() => {
    dialog.current?.close()
    document.getElementById('board-invite')?.focus()
    router.replace(pathname)
  }, [router, pathname])

  async function onCopy() {
    if (pending) return
    try {
      await navigator.clipboard.writeText(url)
      setStatus(c.status.copied)
      setCopied(true)
      setTimeout(() => setCopied(false), COPIED_MS)
    } catch {
      const text = urlText.current
      if (text) window.getSelection()?.selectAllChildren(text)
      setStatus(c.status.copyFailed)
    }
  }

  async function onShare() {
    if (pending) return
    try {
      await navigator.share({ url }) // the link only: no board name in the payload
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setStatus(c.status.shareFailed)
    }
  }

  async function onRegenerate() {
    if (pending) return
    if (!navigator.onLine) return setError('offline')
    setPending(true)
    setError(null)
    try {
      const result = await regenerate(boardId)
      if (result.ok) {
        setCode(result.code)
        setConfirming(false)
        setStatus(c.status.regenerated)
        requestAnimationFrame(() => primary.current?.focus())
      } else {
        setError(result.error)
      }
    } catch {
      setError('offline')
    }
    setPending(false)
  }

  const disabled = pending || undefined
  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby="invite-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className={styles.sheetBody}>
        <p role="status" aria-atomic="true" className={styles.srOnly}>
          {status}
        </p>
        <div className={styles.dialogHeader}>
          <h2 id="invite-title">
            {BOARD_INVITE_COPY.titleLead} <em>{BOARD_INVITE_COPY.titleEm}</em>
          </h2>
          <button type="button" className={styles.close} aria-label={c.close} onClick={close}>
            <X aria-hidden="true" size={20} strokeWidth={1.75} />
          </button>
        </div>
        <InviteFriends boardId={boardId} friends={friends} invite={invite} cancelInvite={cancelInvite} onStatus={setStatus} focusFallback={focusLink} />
        <section aria-labelledby="invite-link-heading" className={styles.linkBlock}>
          <h3 id="invite-link-heading">{BOARD_INVITE_COPY.linkHeading}</h3>
          <p id="invite-url" ref={urlText} className={styles.url}>
            {url}
          </p>
          <div className={styles.shareRow}>
            {canShare && (
              <button type="button" ref={primary} className={`${styles.btn} ${styles.primary}`} aria-describedby="invite-url" aria-disabled={disabled} onClick={onShare}>
                <Share aria-hidden="true" size={18} strokeWidth={1.75} />
                {c.share}
              </button>
            )}
            <button
              type="button"
              ref={canShare ? undefined : primary}
              className={`${styles.btn} ${canShare ? styles.ghost : styles.primary}`}
              aria-describedby="invite-url"
              aria-disabled={disabled}
              onClick={onCopy}
            >
              {copied ? <Check aria-hidden="true" size={18} strokeWidth={1.75} /> : <Copy aria-hidden="true" size={18} strokeWidth={1.75} />}
              {copied ? c.copied : c.copy}
            </button>
          </div>
          <p className={styles.privacy}>{c.privacy}</p>
          <div className={styles.regen}>
            {confirming ? (
              <div className={styles.confirm}>
                <p>{c.confirm}</p>
                <div className={styles.confirmRow}>
                  <button type="button" className={`${styles.btn} ${styles.ghost}`} aria-disabled={disabled} onClick={onRegenerate}>
                    {pending ? c.regenerating : c.confirmAction}
                  </button>
                  <button
                    type="button"
                    ref={cancel}
                    className={`${styles.btn} ${styles.ghost}`}
                    onClick={() => {
                      setConfirming(false)
                      requestAnimationFrame(() => regenButton.current?.focus())
                    }}
                  >
                    {c.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                ref={regenButton}
                className={styles.textLink}
                onClick={() => {
                  setConfirming(true)
                  requestAnimationFrame(() => cancel.current?.focus()) // the safe choice
                }}
              >
                <RefreshCw aria-hidden="true" size={16} strokeWidth={1.75} />
                {c.regenerate}
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className={styles.alert}>
              <AlertCircle aria-hidden="true" size={18} strokeWidth={1.75} />
              <span>
                {regenerateErrorCopy(error)}
                {error === 'unauthenticated' && (
                  <>
                    {' '}
                    <Link href="/login">{c.signIn}</Link>
                  </>
                )}
              </span>
            </p>
          )}
        </section>
      </div>
    </dialog>
  )
}
