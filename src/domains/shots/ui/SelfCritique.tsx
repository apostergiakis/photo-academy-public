'use client'

import { AlertCircle, Pencil, WifiOff } from 'lucide-react'
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from 'react'
import {
  afterSave, arrivedByHash, beforeSave, canSaveCritique, charactersLeftText, critiqueKeyAction, SELF_CRITIQUE_COPY as COPY, SELF_CRITIQUE_ID, SELF_CRITIQUE_MAX, type SaveSelfCritiqueResult,
} from '../domain/self-critique'
import styles from './shots-ui.module.css'

export type SelfCritiqueProps = { shotId: string; note: string | null; action: (shotId: string, text: string) => Promise<SaveSelfCritiqueResult> }

const noopSubscribe = () => () => {}

/** The owner's Self-critique editor in the lightbox details column. Drafts are not kept across navigation (spec P2 §4). */
export function SelfCritique({ shotId, note, action }: SelfCritiqueProps) {
  const [saved, setSaved] = useState(note)
  const [editing, setEditing] = useState<boolean | null>(null) // null: not chosen yet, so the hash decides
  const [draft, setDraft] = useState(note ?? '')
  const [error, setError] = useState<'failed' | 'offline' | null>(null)
  const [status, setStatus] = useState('')
  const [pending, startTransition] = useTransition()
  const area = useRef<HTMLTextAreaElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const focusNext = useRef<'area' | 'edit' | null>(null)
  const ids = { title: useId(), hint: useId(), count: useId(), alert: useId() }
  const left = SELF_CRITIQUE_MAX - draft.length

  // Runs after every render so focus lands once the element it targets exists.
  useEffect(() => {
    const target = focusNext.current === 'area' ? area.current : focusNext.current === 'edit' ? editButton.current : null
    focusNext.current = null
    if (!target) return
    target.focus()
    if (target === area.current) target.setSelectionRange(target.value.length, target.value.length)
  })

  // Arrival from the Posted row link: FocusFromHash only knows #shot-<uuid>, so the editor handles #self-critique itself.
  const arrived = useSyncExternalStore(noopSubscribe, () => arrivedByHash(window.location.hash), () => false)
  const open = saved === null || (editing ?? arrived)
  useEffect(() => {
    if (!arrived || !area.current) return
    area.current.focus()
    area.current.setSelectionRange(area.current.value.length, area.current.value.length)
    area.current.scrollIntoView({ block: 'center' })
  }, [arrived])

  const edit = () => {
    setDraft(saved ?? '')
    setError(null)
    setEditing(true)
    focusNext.current = 'area'
  }
  const cancel = () => {
    setEditing(false)
    setError(null)
    focusNext.current = 'edit'
  }

  function save() {
    const next = beforeSave({ pending, online: navigator.onLine, draft, saved })
    if (next === 'ignore') return
    if (next === 'offline') return setError('offline')
    setError(null)
    setStatus('') // so an identical message is announced again
    startTransition(async () => {
      let result: SaveSelfCritiqueResult
      try {
        result = await action(shotId, draft)
      } catch {
        result = { ok: false, error: 'failed' }
      }
      const after = afterSave(result, draft)
      if (!after.ok) return setError(after.error)
      setSaved(after.saved)
      setDraft(after.draft)
      setStatus(after.status)
      setEditing(after.editing)
      focusNext.current = after.focus === 'edit' ? 'edit' : 'area'
    })
  }

  return (
    <section aria-labelledby={ids.title} aria-busy={pending}>
      <h2 id={ids.title} className={styles.h2}>
        {COPY.heading}
      </h2>
      {open ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <label htmlFor={SELF_CRITIQUE_ID} className={styles.critiqueLabel}>
            {COPY.label}
          </label>
          <p id={ids.hint} className={styles.critiqueHint}>
            {COPY.hint}
          </p>
          <textarea
            ref={area}
            id={SELF_CRITIQUE_ID}
            className={styles.critiqueField}
            rows={3}
            maxLength={SELF_CRITIQUE_MAX}
            value={draft}
            readOnly={pending}
            enterKeyHint="done"
            aria-describedby={[ids.hint, ids.count, error ? ids.alert : null].filter(Boolean).join(' ')}
            onChange={(e) => {
              setDraft(e.target.value)
              const n = SELF_CRITIQUE_MAX - e.target.value.length
              if (n === 20) setStatus(COPY.nearLimit)
              else if (n === 0) setStatus(charactersLeftText(0))
            }}
            onKeyDown={(e) => {
              const act = critiqueKeyAction({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing })
              if (!act) return
              e.preventDefault() // Escape: the lightbox's EscapeTo skips a handled key, so the draft is not lost
              if (act === 'save') save()
              else if (saved !== null && !pending) cancel()
            }}
          />
          <div className={styles.critiqueFooter}>
            <span id={ids.count} className={left === 0 ? styles.critiqueCountFull : styles.critiqueCount}>
              {charactersLeftText(left)}
            </span>
            <div className={styles.critiqueButtons}>
              {saved !== null && (
                <button type="button" className={styles.critiqueCancel} disabled={pending} onClick={cancel}>
                  {COPY.cancel}
                </button>
              )}
              <button type="submit" className={styles.critiqueSave} disabled={pending || !canSaveCritique(draft, saved)}>
                {pending ? COPY.saving : COPY.save}
              </button>
            </div>
          </div>
          {error && (
            <p id={ids.alert} role="alert" className={styles.critiqueAlert}>
              {error === 'offline' ? <WifiOff aria-hidden="true" size={16} strokeWidth={1.75} /> : <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />}
              {error === 'offline' ? COPY.offline : COPY.error}
            </p>
          )}
        </form>
      ) : (
        <>
          <p className={styles.critiqueText}>{saved}</p>
          <button type="button" ref={editButton} className={styles.delete} aria-label={COPY.editName} onClick={edit}>
            <Pencil aria-hidden="true" size={18} strokeWidth={1.75} />
            {COPY.edit}
          </button>
        </>
      )}
      <p role="status" className={styles.srOnly}>
        {status}
      </p>
    </section>
  )
}
