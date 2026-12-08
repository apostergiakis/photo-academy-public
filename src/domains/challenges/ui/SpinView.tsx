'use client'

import { useCallback, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, BookOpen, Camera, Check, Dices, Layers, Plus, Shuffle, X } from 'lucide-react'
import { idbDeckStore, lastOwner } from '../client/deck-cache'
import { enqueueSpin, idbSpinStore, postSpin } from '../client/spin-queue'
import { spinBodySchema } from '../domain/spin-body'
import type { SpinDeck } from '../domain/spin-decks'
import {
  addTwist, finishSpinSave, initialSpinModel, removeTwist, saveFailed, saveQueued, settle, setTimer, shootSpin, spin, spinBody, spinView, SPIN_COPY,
  startSave, toggleDeck,
} from '../domain/spin-model'
import type { SpinModel } from '../domain/spin-model'
import { DeckPicker } from './DeckPicker'
import { Wheel } from './Wheel'
import styles from './spin.module.css'

const DECOYS = 10

/** Random texts from the chosen decks of one kind: the prompts that scroll past before the reel lands. */
function decoysFor(m: SpinModel, decks: readonly SpinDeck[], kind: SpinDeck['kind']): string[] {
  const texts = decks.filter((d) => d.kind === kind && m.chosen.includes(d.slug)).flatMap((d) => d.prompts.map((p) => p.text))
  return texts.length === 0 ? [] : Array.from({ length: DECOYS }, () => texts[Math.floor(Math.random() * texts.length)] ?? '')
}

/**
 * The spinner: reels, twist, deck picker, timer and the Shoot this save. A draw stays on this device until Shoot this;
 * only that button calls POST /api/spins, and with no connection it saves the spin in the device queue instead (S7).
 * `offline` is the /offline page: no session, so the owner is the last one remembered on this device and nothing is
 * ever fetched. `children` (recent spins) render last.
 */
export function SpinView({
  owner,
  decks,
  lessonTitles,
  offline = false,
  ownDecksFailed,
  children,
}: {
  owner: string | null
  decks: readonly SpinDeck[]
  lessonTitles: Readonly<Record<string, string>>
  offline?: boolean
  /** True when the learner's own decks could not be loaded: the picker says so and shows built-ins only. */
  ownDecksFailed?: boolean
  children?: ReactNode
}) {
  const router = useRouter()
  const [model, setModel] = useState(initialSpinModel)
  const [decoys, setDecoys] = useState<{ prompt: string[]; twist: string[] }>({ prompt: [], twist: [] })
  const [pickerOpen, setPickerOpen] = useState(false)
  const decksButton = useRef<HTMLButtonElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const removeButton = useRef<HTMLButtonElement>(null)
  const view = spinView(model, decks, { offline })
  const saving = model.save.status === 'saving'
  const busy = !view.canSpin && view.blockReason === null // spinning or saving, not blocked by the decks
  const reasonId = 'spin-reason'
  const queuedId = 'spin-queued'

  // Focus follows the control that replaces the one just pressed; the frame lets React render it first.
  const focusLater = (ref: { current: HTMLElement | null }) => requestAnimationFrame(() => ref.current?.focus())
  const options = () => ({ random: Math.random, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches, newId: () => crypto.randomUUID() })

  function onSpin() {
    if (!view.canSpin) return
    const next = spin(model, decks, options())
    setDecoys({ prompt: decoysFor(next, decks, 'prompt'), twist: decoysFor(next, decks, 'modifier') })
    setModel(next)
  }

  function onAddTwist() {
    if (busy) return
    const next = addTwist(model, decks, options())
    setDecoys((d) => ({ ...d, twist: decoysFor(next, decks, 'modifier') }))
    setModel(next)
    focusLater(removeButton)
  }

  function onRemoveTwist() {
    if (busy) return
    setModel(removeTwist(model))
    focusLater(addButton)
  }

  function closePicker() {
    setPickerOpen(false)
    decksButton.current?.focus()
  }

  async function onShoot() {
    if (!view.canShoot) return
    // The offline page has no session: the account is whoever last signed in here (null until someone has).
    const who = offline ? await lastOwner(idbDeckStore()).catch(() => null) : owner
    if (who === null) return setModel(saveFailed(model, 'no_owner'))
    const body = spinBody(model, { owner: who, now: new Date(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    if (!body || !spinBodySchema.safeParse(body).success) return setModel(saveFailed(model, 'invalid'))
    const onLine = navigator.onLine
    if (!offline && onLine) setModel(startSave(model))
    // Queuing never navigates: /spin/<id> is not cached. The same id goes to the server later, so a request that did
    // arrive before the connection dropped still stores one row.
    const out = await shootSpin({
      mode: offline ? 'offline' : 'warm',
      onLine,
      owner: who,
      body,
      post: postSpin,
      enqueue: (b) => enqueueSpin(idbSpinStore(), b, Date.now()),
    })
    if (out.kind === 'saved') return finishSpinSave(router, out.id)
    setModel((m) => (out.kind === 'queued' ? saveQueued(m) : saveFailed(m, out.error)))
  }

  const promptEmphasis = model.prompt.drawn?.lessonSlug ? lessonTitles[model.prompt.drawn.lessonSlug] : undefined
  // The last reel to stop lands the model: the twist trails the prompt by 250 ms.
  const settleModel = useCallback(() => setModel(settle), [])
  const twistLast = model.twist.phase === 'spinning'
  const disabledProps = (disabled: boolean, describe = false) => ({
    'aria-disabled': disabled || undefined,
    'aria-describedby': disabled && describe && view.blockReason ? reasonId : undefined,
  })

  return (
    <div className={styles.page}>
      <p role="status" aria-atomic="true" className={styles.srOnly}>
        {view.announcement}
      </p>

      <div className={`${styles.reels} ${model.twistOn ? styles.reelsTwist : ''}`}>
        <Wheel
          label="Prompt reel"
          kind="prompt"
          caption={view.promptCaption}
          idleText={SPIN_COPY.idlePrompt}
          reel={model.prompt}
          decoys={decoys.prompt}
          emphasis={promptEmphasis}
          onSettled={twistLast ? undefined : settleModel}
        />
        {model.twistOn && (
          <Wheel
            label="Twist reel"
            kind="twist"
            caption={view.twistCaption ?? ''}
            idleText={SPIN_COPY.idleTwist}
            reel={model.twist}
            decoys={decoys.twist}
            delay={model.prompt.phase === 'spinning' ? 250 : 0}
            onSettled={settleModel}
          >
            <button type="button" ref={removeButton} className={styles.remove} aria-label={SPIN_COPY.removeTwist} {...disabledProps(busy)} onClick={onRemoveTwist}>
              <X aria-hidden="true" size={18} strokeWidth={1.75} />
            </button>
          </Wheel>
        )}
      </div>

      {view.lessonSlug && (
        <Link href={`/learn/${view.lessonSlug}`} className={styles.lessonLink}>
          <BookOpen aria-hidden="true" size={18} strokeWidth={1.75} />
          {SPIN_COPY.lessonLink}
        </Link>
      )}

      <div className={styles.controls}>
        {!model.twistOn && (
          <button type="button" ref={addButton} className={`${styles.chip} ${styles.chipDashed}`} {...disabledProps(busy)} onClick={onAddTwist}>
            <Plus aria-hidden="true" size={16} strokeWidth={1.75} />
            {SPIN_COPY.addTwist}
            <span className={styles.hint}> · {SPIN_COPY.addTwistHint}</span>
          </button>
        )}
        <button
          type="button"
          ref={decksButton}
          className={styles.chip}
          aria-expanded={pickerOpen}
          aria-controls="deck-picker"
          onClick={() => setPickerOpen((o) => !o)}
        >
          <Layers aria-hidden="true" size={16} strokeWidth={1.75} />
          {SPIN_COPY.changeDecks}
        </button>
      </div>

      {pickerOpen && (
        <div id="deck-picker" className={styles.picker} onKeyDown={(e) => e.key === 'Escape' && closePicker()}>
          <DeckPicker decks={decks} chosen={model.chosen} disabled={saving} ownDecksFailed={ownDecksFailed} onToggle={(slug) => setModel(toggleDeck(model, slug))} onDone={closePicker} />
          {view.blockReason && <p className={styles.reason}>{view.blockReason}</p>}
        </div>
      )}

      <div className={styles.timerActions}>
        <fieldset className={styles.timer} disabled={saving}>
          <legend>{SPIN_COPY.timer}</legend>
          <div className={styles.timerChips}>
            {SPIN_COPY.timerChips.map(([value, label]) => (
              <span key={value} style={{ display: 'contents' }}>
                <input
                  type="radio"
                  name="timer"
                  id={`timer-${value}`}
                  checked={model.timer === value}
                  onChange={() => setModel(setTimer(model, value))}
                />
                <label htmlFor={`timer-${value}`} className={styles.chipLabel}>
                  <Check aria-hidden="true" size={14} strokeWidth={1.75} className={styles.check} />
                  {label}
                </label>
              </span>
            ))}
          </div>
        </fieldset>

        <div className={`${styles.actions} ${model.prompt.phase === 'idle' ? styles.actionsIdle : ''}`} aria-busy={saving || undefined}>
          {model.prompt.phase !== 'idle' ? (
            <>
              <button type="button" className={`${styles.btn} ${styles.ghost} ${styles.againIcon}`} {...disabledProps(!view.canSpin, true)} onClick={onSpin}>
                <Shuffle aria-hidden="true" size={18} strokeWidth={1.75} />
                <span className={styles.againText}>{view.spinLabel}</span>
              </button>
              <button
                type="button"
                className={`${styles.btn} ${view.queuedMessage ? styles.saved : styles.primary}`}
                {...disabledProps(!view.canShoot, true)}
                aria-describedby={view.queuedMessage ? queuedId : view.canShoot ? undefined : view.blockReason ? reasonId : undefined}
                onClick={onShoot}
              >
                {view.queuedMessage ? <Check aria-hidden="true" size={18} strokeWidth={1.75} /> : <Camera aria-hidden="true" size={18} strokeWidth={1.75} />}
                {view.saveLabel}
              </button>
            </>
          ) : (
            <button type="button" className={`${styles.btn} ${styles.primary}`} {...disabledProps(!view.canSpin, true)} onClick={onSpin}>
              <Dices aria-hidden="true" size={18} strokeWidth={1.75} />
              {view.spinLabel}
            </button>
          )}
        </div>
      </div>

      {view.blockReason && (
        <p id={reasonId} className={styles.reason}>
          {view.blockReason}
        </p>
      )}
      {/* Present before its text is set, so the polite status is announced when the spin is saved. */}
      <p id={queuedId} role="status" className={styles.queued}>
        {view.queuedMessage && (
          <>
            <Check aria-hidden="true" size={18} strokeWidth={1.75} />
            <span>{view.queuedMessage}</span>
          </>
        )}
      </p>
      {view.errorMessage && (
        <p role="alert" className={styles.alert}>
          <AlertCircle aria-hidden="true" size={18} strokeWidth={1.75} />
          <span>
            {view.errorMessage}
            {model.save.status === 'error' && model.save.error === 'unauthenticated' && (
              <>
                {' '}
                <Link href="/login">{SPIN_COPY.signIn}</Link>
              </>
            )}
          </span>
        </p>
      )}

      {children}
    </div>
  )
}
