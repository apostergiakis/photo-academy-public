'use client'
import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { AlertCircle, CircleCheck, CircleX } from 'lucide-react'
import { GUESS_COPY as C, guessErrorCopy, type GuessError, type GuessResult, type GuessView } from '../domain/guess-model'
import styles from './guess.module.css'

export type GuessTechniqueProps = {
  shotId: string
  view: GuessView
  action: (input: { shotId: string; technique: string }) => Promise<GuessResult>
  /** The page's own-guess read failed: no fieldset, "Couldn't load your guess." and a Try again link. */
  loadFailed?: boolean
}

/** The Guess the technique section (design spec B8): the picker while open, the verdict once the stored guess exists. */
export function GuessTechnique({ shotId, view, action, loadFailed = false }: GuessTechniqueProps) {
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<GuessError | null>(null)
  const revealed = view.state === 'revealed'

  // The Submit button disappears on reveal, so focus goes to the heading (never <body>). A page that loads revealed does not move focus.
  const wasOpen = useRef(!revealed)
  useEffect(() => {
    if (revealed && wasOpen.current) heading.current?.focus()
    wasOpen.current = !revealed
  }, [revealed])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    setError(null)
    const technique = new FormData(e.currentTarget).get('technique')
    if (typeof technique !== 'string' || technique === '') {
      setError('nothing_picked')
      form.current?.querySelector('input')?.focus()
      return
    }
    if (!navigator.onLine) return setError('offline')
    setBusy(true)
    try {
      const result = await action({ shotId, technique })
      if (!result.ok) setError(result.error) // on ok the action's refresh() re-renders the page revealed
    } catch {
      setError('offline') // a failed fetch: the request never got an answer
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={headingId} className={styles.guess}>
      <h2 id={headingId} ref={heading} tabIndex={-1} className={styles.h2}>
        {C.heading}
      </h2>
      {loadFailed ? (
        <p className={styles.intro}>
          {C.loadFailed} <a href="">{C.tryAgain}</a>
        </p>
      ) : view.state === 'open' ? (
        <>
          <p className={styles.intro}>{C.intro}</p>
          <form ref={form} onSubmit={submit} noValidate>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>{C.legend}</legend>
              {view.options.map((o) => (
                <label key={o.slug} className={styles.option}>
                  <input type="radio" name="technique" value={o.slug} />
                  <span>{o.title}</span>
                </label>
              ))}
            </fieldset>
            <button type="submit" className={styles.submit} aria-disabled={busy || undefined}>
              {busy ? C.pending : C.submit}
            </button>
          </form>
        </>
      ) : null}
      {error && (
        <p role="alert" className={styles.alert}>
          <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
          <span>
            {guessErrorCopy(error)}
            {error === 'unauthenticated' && (
              <>
                {' '}
                <Link href="/login">{C.signIn}</Link>
              </>
            )}
          </span>
        </p>
      )}
      <div role="status">
        {view.state === 'revealed' && (
          <div className={styles.result}>
            <p className={styles.verdict}>
              {view.correct ? <CircleCheck aria-hidden="true" size={18} strokeWidth={1.75} /> : <CircleX aria-hidden="true" size={18} strokeWidth={1.75} />}
              {view.correct ? C.right : C.wrong}
            </p>
            <p className={styles.line}>{view.guessTitle === null ? C.removedGuess : `${C.guessLabel} ${view.guessTitle}`}</p>
            <p className={styles.line}>
              {C.answerLabel}{' '}
              {view.answer.map((a, i) => (
                <span key={a.slug}>
                  {i > 0 && ', '}
                  <Link href={`/learn/${a.slug}`}>{a.title}</Link>
                </span>
              ))}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
