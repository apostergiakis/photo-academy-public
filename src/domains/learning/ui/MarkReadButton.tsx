'use client'

import { useActionState, useState, type MouseEvent } from 'react'
import { AlertCircle, Check } from 'lucide-react'
import type { MarkReadState } from '../domain/progress'
import styles from './progress.module.css'

type Props = {
  lesson: string
  initiallyRead: boolean
  /** The `markLessonRead` server action; passed in because ui/ never imports server/. */
  action: (prev: MarkReadState, formData: FormData) => Promise<MarkReadState>
}

/** "Mark as read" form for a lesson. aria-disabled (not disabled) in the pending and read states keeps focus on the button. */
export function MarkReadButton({ lesson, initiallyRead, action }: Props) {
  // The action goes straight to useActionState so the form still posts with JavaScript off.
  const [state, formAction, isPending] = useActionState(action, { status: initiallyRead ? 'read' : 'idle' } satisfies MarkReadState)
  const [offline, setOffline] = useState(false)
  const [wasRead] = useState(initiallyRead)
  const read = state.status === 'read'

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (read || isPending) return e.preventDefault()
    // No network: say so here instead of letting the action call reject into the error boundary.
    const isOffline = !navigator.onLine
    setOffline(isOffline)
    if (isOffline) e.preventDefault()
  }

  return (
    <form action={formAction} className={styles.markRead}>
      <input type="hidden" name="lesson" value={lesson} />
      <button type="submit" className={styles.markBtn} aria-disabled={read || isPending} data-read={read} data-pending={isPending} onClick={onClick}>
        {read ? (
          <>
            <Check aria-hidden="true" size={18} strokeWidth={1.75} />
            Read
          </>
        ) : isPending ? (
          'Saving…'
        ) : (
          'Mark as read'
        )}
      </button>
      <p role="status" className={styles.markStatus}>
        {read && !wasRead && <span className={styles.srOnly}>Lesson marked as read.</span>}
        {!read && !isPending && (offline || state.status === 'error') && (
          <>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {offline ? "You're offline. Try again when you're back online." : "Couldn't save that. Try again."}
          </>
        )}
      </p>
    </form>
  )
}
