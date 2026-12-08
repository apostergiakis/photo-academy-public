'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Copy, Plus } from 'lucide-react'
import { DECK_COPY, fieldError, type DeckKind } from '../domain/deck-editor-model'
import { copyBuiltinDeck, createDeck } from '../server/deck-actions'
import { ActionErrorLine, useDeckAction } from './deck-action-ui'
import styles from './decks.module.css'

/** The New deck disclosure and its form. `capId` is the cap line's id when the owner is at the deck limit. */
export function NewDeckForm({ capId }: { capId?: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<DeckKind>('prompt')
  const [invalid, setInvalid] = useState<string | null>(null)
  const { error, setError, pending, run } = useDeckAction()
  const toggle = useRef<HTMLButtonElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const ids = { form: useId(), name: useId(), error: useId(), hint: useId() }

  useEffect(() => {
    if (open) nameInput.current?.focus()
  }, [open])

  function close() {
    setOpen(false)
    setName('')
    setKind('prompt')
    setInvalid(null)
    setError(null)
    toggle.current?.focus()
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (pending) return
    const message = fieldError(name, 'name')
    setInvalid(message)
    if (message) return nameInput.current?.focus()
    run(() => createDeck({ name, kind }), (res) => router.push(`/spin/decks/${res.id}`))
  }

  return (
    <>
      <button
        type="button"
        ref={toggle}
        className={`${styles.btn} ${styles.ghost}`}
        aria-expanded={open}
        aria-controls={ids.form}
        aria-disabled={capId ? true : undefined}
        aria-describedby={capId}
        onClick={() => !capId && setOpen((o) => !o)}
      >
        <Plus aria-hidden="true" size={18} strokeWidth={1.75} />
        {DECK_COPY.newDeck}
      </button>
      {open && (
        <form id={ids.form} className={styles.form} aria-busy={pending || undefined} noValidate onSubmit={onSubmit} onKeyDown={(e) => e.key === 'Escape' && close()}>
          <div className={styles.field}>
            <label htmlFor={ids.name} className={styles.label}>
              {DECK_COPY.deckName}
            </label>
            <input
              id={ids.name}
              ref={nameInput}
              className={styles.input}
              name="name"
              value={name}
              autoComplete="off"
              aria-invalid={invalid ? true : undefined}
              aria-describedby={invalid ? `${ids.error} ${ids.hint}` : ids.hint}
              onChange={(e) => setName(e.target.value)}
            />
            {invalid && (
              <p id={ids.error} className={styles.error}>
                {invalid}
              </p>
            )}
            <p id={ids.hint} className={styles.hint}>
              {DECK_COPY.deckNameHint}
            </p>
          </div>
          <fieldset className={styles.kinds}>
            <legend>{DECK_COPY.holds}</legend>
            {(['prompt', 'modifier'] as const).map((k) => (
              <label key={k} className={styles.kind}>
                <input type="radio" name="kind" value={k} checked={kind === k} aria-describedby={`${ids.form}-${k}`} onChange={() => setKind(k)} />
                <span>
                  {DECK_COPY.kindLabel(k)}
                  <span id={`${ids.form}-${k}`} className={styles.rowMeta}>
                    {DECK_COPY.kindHint(k)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className={styles.buttons}>
            <button type="submit" className={`${styles.btn} ${styles.primary}`} aria-disabled={pending || undefined}>
              {pending ? DECK_COPY.creating : DECK_COPY.createDeck}
            </button>
            <button type="button" className={styles.linkBtn} onClick={close}>
              {DECK_COPY.cancel}
            </button>
          </div>
          <ActionErrorLine error={error} target="deck" kind={kind} />
        </form>
      )}
    </>
  )
}

/** One built-in deck's Copy button; a one-button form with the slug in a hidden field. */
export function CopyDeckButton({ slug, title, capId }: { slug: string; title: string; capId?: string }) {
  const router = useRouter()
  const { error, pending, run } = useDeckAction()
  const blocked = pending || Boolean(capId)
  return (
    <form
      className={styles.copyForm}
      onSubmit={(e) => {
        e.preventDefault()
        if (!blocked) run(() => copyBuiltinDeck({ slug }), (res) => router.push(`/spin/decks/${res.id}`))
      }}
    >
      <input type="hidden" name="slug" value={slug} />
      <button
        type="submit"
        className={`${styles.btn} ${styles.ghost} ${styles.small}`}
        aria-label={pending ? DECK_COPY.copyingName(title) : DECK_COPY.copyName(title)}
        aria-disabled={blocked || undefined}
        aria-describedby={capId}
      >
        <Copy aria-hidden="true" size={16} strokeWidth={1.75} />
        {pending ? DECK_COPY.copying : DECK_COPY.copy}
      </button>
      <ActionErrorLine error={error} target="deck" kind="prompt" />
    </form>
  )
}

/** The status line after a delete; takes focus once so the result is read (spec §4). */
export function DeletedStatus() {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <p ref={ref} role="status" tabIndex={-1} className={styles.status}>
      {DECK_COPY.deletedStatus}
    </p>
  )
}
