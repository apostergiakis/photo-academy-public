'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { AlertCircle } from 'lucide-react'
import { DECK_COPY, deckErrorMessage, type DeckKind } from '../domain/deck-editor-model'
import type { DeckError } from '../domain/own-decks'
import styles from './decks.module.css'

export type ActionError = DeckError | 'offline'

/** Runs one server action with a pending flag and a mapped error; offline never sends. */
export function useDeckAction() {
  const [error, setError] = useState<ActionError | null>(null)
  const [pending, start] = useTransition()
  function run<T extends { ok: true }>(call: () => Promise<T | { ok: false; error: DeckError }>, onOk: (res: T) => void) {
    if (pending) return
    if (!navigator.onLine) return setError('offline')
    start(async () => {
      try {
        const res = await call()
        if (res.ok) {
          setError(null)
          onOk(res)
        } else setError(res.error)
      } catch {
        setError('server_error') // a thrown action (network drop) reads like any other save failure
      }
    })
  }
  return { error, setError, pending, run }
}

/** The role="alert" line under a form's buttons; sign-in and back links where the recovery is a page. */
export function ActionErrorLine({ error, target, kind }: { error: ActionError | null; target: 'deck' | 'prompt'; kind: DeckKind }) {
  if (!error) return null
  return (
    <p role="alert" className={styles.alert}>
      <AlertCircle aria-hidden="true" size={18} strokeWidth={1.75} />
      <span>
        {deckErrorMessage(error, target, kind)}
        {error === 'unauthenticated' && (
          <>
            {' '}
            <Link href="/login">{DECK_COPY.signIn}</Link>
          </>
        )}
        {error === 'not_found' && target === 'deck' && (
          <>
            {' '}
            <Link href="/spin/decks">{DECK_COPY.backToDecks}</Link>
          </>
        )}
      </span>
    </p>
  )
}
