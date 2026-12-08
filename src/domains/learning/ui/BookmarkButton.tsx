'use client'

import { Component, useActionState, useState, type MouseEvent, type ReactNode } from 'react'
import { AlertCircle, Bookmark, BookmarkCheck } from 'lucide-react'
import type { BookmarkState } from '../domain/bookmarks'
import styles from './progress.module.css'

type Props = {
  lesson: string
  initiallyBookmarked: boolean
  /** The `toggleBookmark` server action; passed in because ui/ never imports server/. */
  action: (prev: BookmarkState, formData: FormData) => Promise<BookmarkState>
}

const OFFLINE = "You're offline. Try again when you're back online."

/** Catches a call that rejects after the onLine check and shows the offline line instead of reaching learn/error.tsx. */
class Boundary extends Component<{ initiallyBookmarked: boolean; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div>
        <button type="button" className={styles.bookmarkBtn} aria-pressed={this.props.initiallyBookmarked} onClick={() => this.setState({ failed: false })}>
          {this.props.initiallyBookmarked ? <BookmarkCheck aria-hidden="true" size={18} strokeWidth={1.75} /> : <Bookmark aria-hidden="true" size={18} strokeWidth={1.75} />}
          Bookmark
        </button>
        <p role="status" className={styles.markStatus}>
          {OFFLINE}
        </p>
      </div>
    )
  }
}

function Toggle({ lesson, initiallyBookmarked, action }: Props) {
  // The action goes straight to useActionState so the form still posts with JavaScript off.
  const [state, formAction, isPending] = useActionState(action, { status: 'idle' } satisfies BookmarkState)
  const [offline, setOffline] = useState(false)
  // No optimistic flip: the pressed state follows the server's answer, so aria-pressed never lies.
  const bookmarked = state.status === 'saved' ? true : state.status === 'removed' ? false : initiallyBookmarked
  const Icon = bookmarked ? BookmarkCheck : Bookmark

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (isPending) return e.preventDefault()
    const isOffline = !navigator.onLine
    setOffline(isOffline)
    if (isOffline) e.preventDefault()
  }

  const failed = !isPending && (offline || state.status === 'error')
  return (
    <form action={formAction} className={styles.bookmarkForm}>
      <input type="hidden" name="lesson" value={lesson} />
      <input type="hidden" name="bookmarked" value={String(!bookmarked)} />
      <button type="submit" className={styles.bookmarkBtn} aria-pressed={bookmarked} aria-disabled={isPending} data-pending={isPending} onClick={onClick}>
        <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
        Bookmark
      </button>
      <p role="status" className={styles.markStatus}>
        {!failed && state.status === 'saved' && <span className={styles.srOnly}>Lesson bookmarked.</span>}
        {!failed && state.status === 'removed' && <span className={styles.srOnly}>Bookmark removed.</span>}
        {failed && (
          <>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {offline ? OFFLINE : "Couldn't save the bookmark. Try again."}
          </>
        )}
      </p>
    </form>
  )
}

/** Lesson header Bookmark toggle: a real form with aria-pressed; aria-disabled while pending keeps focus on the button. */
export function BookmarkButton(props: Props) {
  return (
    <Boundary initiallyBookmarked={props.initiallyBookmarked}>
      <Toggle {...props} />
    </Boundary>
  )
}
