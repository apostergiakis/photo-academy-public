'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, UserPlus } from 'lucide-react'
import { BOARD_COPY, joinErrorCopy } from '../domain/board-form-model'
import type { BoardError } from '../server/boards'
import styles from './boards.module.css'

type JoinAction = (code: unknown) => Promise<{ ok: true; boardId: string } | { ok: false; error: BoardError }>

/** The "Invite link not working" view: one generic message for every code that does not work (DL-0045). */
export function JoinInvalid({ focusHeading = false }: { focusHeading?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusHeading) heading.current?.focus()
  }, [focusHeading])
  const c = BOARD_COPY.join.invalid
  return (
    <div className={styles.join}>
      <h1 ref={heading} tabIndex={-1}>
        {c.heading}
      </h1>
      <p className={styles.privacy}>{c.lead}</p>
      <p>
        <Link href="/boards" className={`${styles.textLink}`}>
          {c.back}
        </Link>
      </p>
    </div>
  )
}

/** Join page body for a code the preview accepted: Join board, Not now, and the swap to the invalid view. */
export function JoinBoard({ code, name, join }: { code: string; name: string; join: JoinAction }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<BoardError | 'offline' | null>(null)
  const [invalid, setInvalid] = useState(false)
  const c = BOARD_COPY.join

  if (invalid) return <JoinInvalid focusHeading />

  async function onJoin() {
    if (pending) return
    if (!navigator.onLine) return setError('offline')
    setPending(true)
    setError(null)
    try {
      const result = await join(code)
      if (result.ok) return router.push(`/boards/${result.boardId}`)
      if (result.error === 'board_code_invalid') return setInvalid(true)
      setError(result.error)
    } catch {
      setError('offline')
    }
    setPending(false)
  }

  return (
    <div className={styles.join}>
      <h1>
        Join <em>{name}</em>?
      </h1>
      <p className={styles.privacy}>{c.lead}</p>
      <div className={styles.joinActions}>
        <button type="button" className={`${styles.btn} ${styles.primary} ${styles.full}`} aria-disabled={pending || undefined} onClick={onJoin}>
          <UserPlus aria-hidden="true" size={18} strokeWidth={1.75} />
          {pending ? c.joining : c.join}
        </button>
        <Link href="/boards" className={styles.textLink}>
          {c.notNow}
        </Link>
      </div>
      {error && (
        <p role="alert" className={styles.alert}>
          <AlertCircle aria-hidden="true" size={18} strokeWidth={1.75} />
          <span>
            {joinErrorCopy(error)}
            {error === 'unauthenticated' && (
              <>
                {' '}
                <Link href={`/login?next=${encodeURIComponent(`/boards/join/${code}`)}`}>{c.signIn}</Link>
              </>
            )}
          </span>
        </p>
      )}
    </div>
  )
}
