'use client'

import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { atPromptLimit, DECK_COPY, deckErrorMessage, fieldError, focusAfterRemove, type DeckKind } from '../domain/deck-editor-model'
import { addPrompt, deleteDeck, editPrompt, removePrompt, renameDeck } from '../server/deck-actions'
import { ActionErrorLine, useDeckAction } from './deck-action-ui'
import styles from './decks.module.css'

export type DeckEditorProps = {
  deck: { id: string; name: string; kind: DeckKind; prompts: { id: string; text: string }[] }
}

type Prompt = DeckEditorProps['deck']['prompts'][number]

/** A labelled text input with its hint and field error linked by aria-describedby (error first). */
function TextField({ label, hint, error, ...input }: { label: string; hint?: string; error: string | null } & ComponentProps<'input'>) {
  const id = useId()
  const describedBy = [error && `${id}-e`, hint && `${id}-h`].filter(Boolean).join(' ') || undefined
  return (
    <div className={styles.field}>
      <label htmlFor={input.id ?? id} className={styles.label}>
        {label}
      </label>
      <input id={id} className={styles.input} autoComplete="off" aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
      {error && (
        <p id={`${id}-e`} className={styles.error}>
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-h`} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  )
}

/** Client editor for `/spin/decks/[id]`: h1, meta, rename, prompts, delete. The page owns breadcrumbs. */
export function DeckEditor({ deck }: DeckEditorProps) {
  const router = useRouter()
  const { kind, prompts } = deck
  const [status, setStatus] = useState('')
  const [name, setName] = useState(deck.name)
  const [nameInvalid, setNameInvalid] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [textInvalid, setTextInvalid] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const rename = useDeckAction()
  const add = useDeckAction()
  const del = useDeckAction()
  const pendingFocus = useRef<string | null>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)
  const confirmId = useId()

  // Focus moves wait for the render that makes the target exist (a refresh after remove, the row back after edit).
  useEffect(() => {
    if (!pendingFocus.current) return
    document.getElementById(pendingFocus.current)?.focus()
    pendingFocus.current = null
  }, [prompts, editingId])
  useEffect(() => {
    if (confirming) keepButton.current?.focus()
  }, [confirming])

  function onRename(e: FormEvent) {
    e.preventDefault()
    const message = fieldError(name, 'name')
    setNameInvalid(message)
    if (message) return
    rename.run(() => renameDeck({ deckId: deck.id, name }), () => {
      setStatus(DECK_COPY.nameSaved)
      router.refresh()
    })
  }

  function onAdd(e: FormEvent) {
    e.preventDefault()
    const message = fieldError(text, 'prompt', kind)
    setTextInvalid(message)
    if (message) return
    const added = text.trim()
    add.run(() => addPrompt({ deckId: deck.id, text }), () => {
      setText('')
      setStatus(DECK_COPY.added(added))
      router.refresh()
    })
  }

  function onDelete() {
    del.run(() => deleteDeck({ deckId: deck.id }), () => router.push('/spin/decks?deleted=1'))
  }

  function closeConfirm() {
    setConfirming(false)
    deleteButton.current?.focus()
  }

  return (
    <>
      <h1>{deck.name}</h1>
      <p className={styles.meta}>{DECK_COPY.deckMeta(kind, prompts.length)}</p>
      <p role="status" className={styles.srOnly}>
        {status}
      </p>

      <form className={styles.form} noValidate onSubmit={onRename}>
        <TextField label={DECK_COPY.deckName} error={nameInvalid} value={name} onChange={(e) => setName(e.target.value)} />
        <div className={styles.buttons}>
          <button type="submit" className={`${styles.btn} ${styles.ghost}`} aria-disabled={rename.pending || undefined}>
            {rename.pending ? DECK_COPY.saving : DECK_COPY.saveName}
          </button>
        </div>
        <ActionErrorLine error={rename.error} target="deck" kind={kind} />
      </form>

      <section aria-labelledby="items-h" className={styles.section}>
        <h2 id="items-h">{DECK_COPY.itemsHeading(kind)}</h2>
        {atPromptLimit(prompts.length) ? (
          <p className={styles.line}>{deckErrorMessage('limit_reached', 'prompt', kind)}</p>
        ) : (
          <form className={styles.form} noValidate onSubmit={onAdd}>
            <TextField
              id="deck-add"
              label={DECK_COPY.addLabel(kind)}
              hint={DECK_COPY.addHint(kind)}
              error={textInvalid}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className={styles.buttons}>
              <button type="submit" className={`${styles.btn} ${styles.primary}`} aria-disabled={add.pending || undefined}>
                {add.pending ? DECK_COPY.adding : DECK_COPY.add}
              </button>
            </div>
            <ActionErrorLine error={add.error} target="prompt" kind={kind} />
          </form>
        )}
        {prompts.length === 0 ? (
          <p className={styles.line}>{DECK_COPY.editorEmpty(kind)}</p>
        ) : (
          <ol className={styles.list}>
            {prompts.map((p) => (
              <PromptRow
                key={p.id}
                prompt={p}
                kind={kind}
                editing={editingId === p.id}
                onEdit={() => setEditingId(p.id)}
                onClose={() => {
                  pendingFocus.current = `edit-${p.id}`
                  setEditingId(null)
                }}
                onSaved={() => router.refresh()}
                onRemoved={() => {
                  const next = focusAfterRemove(prompts.map((x) => x.id), p.id)
                  pendingFocus.current = next === 'add' ? 'deck-add' : `edit-${next}`
                  setStatus(DECK_COPY.removed(p.text))
                  router.refresh()
                }}
              />
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="delete-h" className={styles.section}>
        <h2 id="delete-h">{DECK_COPY.deleteSection}</h2>
        <p className={styles.line}>{DECK_COPY.deleteHelp}</p>
        <div className={styles.form}>
          <div className={styles.buttons}>
            <button
              type="button"
              ref={deleteButton}
              className={`${styles.btn} ${styles.ghost}`}
              aria-expanded={confirming}
              onClick={() => setConfirming(true)}
            >
              <Trash2 aria-hidden="true" size={18} strokeWidth={1.75} />
              {DECK_COPY.deleteDeck}
            </button>
          </div>
        </div>
        {confirming && (
          <div role="group" aria-labelledby={confirmId} className={styles.confirm} onKeyDown={(e) => e.key === 'Escape' && closeConfirm()}>
            <p id={confirmId}>{DECK_COPY.deleteConfirm(deck.name, prompts.length, kind)}</p>
            <div className={styles.buttons}>
              <button type="button" className={`${styles.btn} ${styles.primary}`} aria-disabled={del.pending || undefined} onClick={onDelete}>
                {del.pending ? DECK_COPY.deleting : DECK_COPY.deleteDeck}
              </button>
              <button type="button" ref={keepButton} className={`${styles.btn} ${styles.ghost}`} aria-describedby={confirmId} onClick={closeConfirm}>
                {DECK_COPY.keepDeck}
              </button>
            </div>
            <ActionErrorLine error={del.error} target="deck" kind={kind} />
          </div>
        )}
      </section>
    </>
  )
}

function PromptRow({
  prompt, kind, editing, onEdit, onClose, onSaved, onRemoved,
}: {
  prompt: Prompt
  kind: DeckKind
  editing: boolean
  onEdit: () => void
  onClose: () => void
  onSaved: () => void
  onRemoved: () => void
}) {
  const remove = useDeckAction()
  if (editing) return <EditRow prompt={prompt} kind={kind} onClose={onClose} onSaved={onSaved} />
  return (
    <li>
      <span className={styles.promptText}>{prompt.text}</span>
      <span className={styles.rowActions}>
        <button type="button" id={`edit-${prompt.id}`} className={`${styles.btn} ${styles.ghost} ${styles.small} ${styles.iconBtn}`} aria-label={DECK_COPY.editName(prompt.text)} onClick={onEdit}>
          <Pencil aria-hidden="true" size={18} strokeWidth={1.75} />
          <span className={styles.btnText}>{DECK_COPY.edit}</span>
        </button>
        <button
          type="button"
          className={`${styles.btn} ${styles.ghost} ${styles.small} ${styles.iconBtn}`}
          aria-label={DECK_COPY.removeName(prompt.text)}
          aria-disabled={remove.pending || undefined}
          onClick={() => remove.run(() => removePrompt({ promptId: prompt.id }), onRemoved)}
        >
          <Trash2 aria-hidden="true" size={18} strokeWidth={1.75} />
          <span className={styles.btnText}>{remove.pending ? DECK_COPY.removing : DECK_COPY.remove}</span>
        </button>
      </span>
      {remove.error && <ActionErrorLine error={remove.error} target="prompt" kind={kind} />}
    </li>
  )
}

/** The inline edit form of one row; mounted only while editing so it starts from the saved text. */
function EditRow({ prompt, kind, onClose, onSaved }: { prompt: Prompt; kind: DeckKind; onClose: () => void; onSaved: () => void }) {
  const [value, setValue] = useState(prompt.text)
  const [invalid, setInvalid] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const save = useDeckAction()

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const message = fieldError(value, 'prompt', kind)
    setInvalid(message)
    if (message) return
    save.run(() => editPrompt({ promptId: prompt.id, text: value }), () => {
      onSaved()
      onClose()
    })
  }

  return (
    <li>
      <form className={styles.editRow} noValidate onSubmit={onSubmit} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <TextField ref={input} label={DECK_COPY.editName(prompt.text)} error={invalid} value={value} onChange={(e) => setValue(e.target.value)} />
        <div className={styles.buttons}>
          <button type="submit" className={`${styles.btn} ${styles.primary}`} aria-disabled={save.pending || undefined}>
            {save.pending ? DECK_COPY.saving : DECK_COPY.save}
          </button>
          <button type="button" className={`${styles.btn} ${styles.ghost}`} onClick={onClose}>
            {DECK_COPY.cancel}
          </button>
        </div>
        <ActionErrorLine error={save.error} target="prompt" kind={kind} />
      </form>
    </li>
  )
}
