'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useState, useSyncExternalStore, type FormEvent } from 'react'
import { AlertCircle, Check, Dices, Layers, Pen, Shuffle } from 'lucide-react'
import {
  BOARD_COPY, BOARD_TEMPLATE_CHOICES, BOARD_TIMER_CHOICES, boardErrorCopy, endsRange, extraCreditIntent, fieldErrors, initialBoardForm, landTarget,
  poolHelper, setAssign, setChallenge, setExtraCredit, setGridSize, setTemplate, toggleDeck, validateBoardForm,
  type BoardAssign, type BoardField, type BoardFormTemplate, type FieldErrors,
} from '../domain/board-form-model'
import { poolSize, type BingoSize, type BoardRule } from '../domain/boards'
import { draw } from '../domain/draw'
import { MAX_BOARD_NAME_LENGTH, MAX_SHOTS_REQUIRED, MIN_SHOTS_REQUIRED } from '../domain/limits'
import type { SpinDeck } from '../domain/spin-decks'
import { deckCaption, type Reel } from '../domain/spin-model'
import type { BoardError } from '../server/boards'
import { Wheel } from './Wheel'
import styles from './boards.module.css'
import spin from './spin.module.css'

type CreateAction = (input: unknown) => Promise<{ ok: true; boardId: string } | { ok: false; error: BoardError; rules?: BoardRule[] }>
type Props = { decks: readonly SpinDeck[]; nowIso: string; create: CreateAction }

const noSubscribe = () => () => {}
const ASSIGN_CHOICES: readonly BoardAssign[] = ['spin', 'creator', 'self']
const DECOYS = 10
const FIELD_ORDER: readonly BoardField[] = ['name', 'grid', 'challenge', 'decks', 'target', 'shots', 'timer', 'ends']
const FIELD_ID: Record<BoardField, string> = {
  name: 'board-name', grid: 'board-grid', decks: 'board-decks', target: 'board-spin', shots: 'board-shots', timer: 'board-timer-0', ends: 'board-ends', challenge: 'board-challenge',
}
const TEMPLATE_COPY: Record<BoardFormTemplate, { title: string; line: string }> = {
  weekly: BOARD_COPY.form.weekly,
  plain: BOARD_COPY.form.plain,
  blind_swap: BOARD_COPY.form.blindSwap,
  bingo: BOARD_COPY.form.bingo,
}
const SIZE_CHOICES: readonly { size: BingoSize; copy: { title: string; line: string } }[] = [
  { size: 3, copy: BOARD_COPY.form.size3 },
  { size: 5, copy: BOARD_COPY.form.size5 },
]

/**
 * The New board form. The form's state is the pure model in `board-form-model.ts`; this file only wires events. The Ends
 * default depends on the device time zone, which the server cannot know, so the form remounts once when it is learned.
 */
export function BoardForm(props: Props) {
  const zone = useSyncExternalStore(noSubscribe, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => 'UTC')
  return <Form key={zone} zone={zone} {...props} />
}

function Form({ decks, nowIso, create, zone }: Props & { zone: string }) {
  const router = useRouter()
  const [now] = useState(() => new Date(nowIso))
  const [form, setForm] = useState(() => initialBoardForm('weekly', now, zone))
  const [spinning, setSpinning] = useState(false)
  const [motion, setMotion] = useState<Reel['motion']>('spin')
  const [decoys, setDecoys] = useState<string[]>([])
  const [cleared, setCleared] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [errors, setErrors] = useState<{ fields: FieldErrors; alert: string | null; signIn: boolean }>({ fields: {}, alert: null, signIn: false })
  const [pending, setPending] = useState(false)
  const f = BOARD_COPY.form

  const chosenDecks = decks.filter((d) => form.chosen.includes(d.slug))
  const noDecks = form.chosen.length === 0
  const bingo = form.template === 'bingo'
  const pool = poolSize(chosenDecks)
  const busy = spinning || pending
  const reel: Reel = form.target
    ? { phase: spinning ? 'spinning' : 'landed', drawn: form.target, motion }
    : { phase: 'idle', drawn: null, motion: 'spin' }
  const caption = `Target · ${deckCaption(form.chosen.flatMap((slug) => decks.find((d) => d.slug === slug)?.title ?? []))}`
  const range = endsRange(now, zone)
  const settle = useCallback(() => setSpinning(false), [])

  const edit = (field: BoardField, next: typeof form) => {
    setForm(next)
    setErrors((e) => ({ ...e, fields: { ...e.fields, [field]: undefined } }))
  }
  const focusFirst = (fields: FieldErrors) => {
    const first = FIELD_ORDER.find((name) => fields[name])
    if (first) document.getElementById(FIELD_ID[first])?.focus()
  }

  function onSpin() {
    if (noDecks || busy) return
    const drawn = draw(chosenDecks, { random: Math.random })
    if (!drawn) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setDecoys(
      Array.from({ length: DECOYS }, () => {
        const texts = chosenDecks.flatMap((d) => d.prompts.map((p) => p.text))
        return texts[Math.floor(Math.random() * texts.length)] ?? ''
      }),
    )
    setMotion(still ? 'fade' : 'spin')
    setSpinning(!still)
    setCleared(false)
    edit('target', landTarget(form, drawn))
  }

  function onToggleDeck(slug: string) {
    const next = toggleDeck(form, slug)
    if (form.target && !next.target) setCleared(true)
    edit('decks', next)
  }

  function closePicker() {
    setPickerOpen(false)
    document.getElementById(FIELD_ID.decks)?.focus()
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const checked = validateBoardForm(form, new Date(), zone, pool)
    if (!checked.ok) {
      setErrors({ fields: checked.fields, alert: checked.alert, signIn: false })
      return focusFirst(checked.fields)
    }
    const fail = (alert: string, signIn = false) => setErrors({ fields: {}, alert, signIn })
    if (!navigator.onLine) return fail(boardErrorCopy('offline'))
    setErrors({ fields: {}, alert: null, signIn: false })
    setPending(true)
    const s = checked.settings
    try {
      const result = await create({
        name: s.name,
        template: s.template,
        targetMode: s.targetMode,
        assignMode: s.assignMode,
        sharedTarget: s.sharedTarget ? { ref: s.sharedTarget.ref } : null, // the ref only: the server stores its own text
        extraCredit: extraCreditIntent(form),
        deckRefs: s.deckRefs,
        gridSize: s.gridSize,
        shotsRequired: s.shotsRequired,
        timerMinutes: s.timerMinutes,
        endsAt: s.endsAt?.toISOString() ?? null,
      })
      if (result.ok) return router.push(`/boards/${result.boardId}?invite`) // stays pending while the page changes
      const rules = result.rules ? fieldErrors(result.rules, new Date(), zone) : null
      if (rules && Object.keys(rules.fields).length > 0) {
        setErrors({ fields: rules.fields, alert: rules.alert, signIn: false })
        if (rules.fields.target) setForm((prev) => ({ ...prev, target: null }))
        focusFirst(rules.fields)
      } else {
        fail(rules?.alert ?? boardErrorCopy(result.error), result.error === 'unauthenticated')
      }
    } catch {
      fail(boardErrorCopy('offline'))
    }
    setPending(false)
  }

  const announcement = form.target && !spinning ? `Your target: ${form.target.text}.` : cleared ? f.targetCleared : ''
  const describe = (field: BoardField, helper?: string) => [errors.fields[field] && `${FIELD_ID[field]}-error`, helper].filter(Boolean).join(' ') || undefined
  const invalid = (field: BoardField) => (errors.fields[field] ? true : undefined)
  const fieldError = (field: BoardField) =>
    errors.fields[field] && (
      <p id={`${FIELD_ID[field]}-error`} className={styles.fieldError}>
        <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
        {errors.fields[field]}
      </p>
    )

  return (
    <form className={styles.form} aria-labelledby="board-form-title" aria-busy={pending || undefined} noValidate onSubmit={onSubmit}>
      <p role="status" aria-atomic="true" className={styles.srOnly}>
        {announcement}
      </p>

      <fieldset className={styles.fieldGroup}>
        <legend className={styles.legend}>{f.template}</legend>
        <div className={styles.templates}>
          {BOARD_TEMPLATE_CHOICES.map((t) => (
            <label key={t} className={styles.card}>
              <input type="radio" name="template" value={t} checked={form.template === t} disabled={pending} onChange={() => setForm(setTemplate(form, t, now, zone))} />
              <span>
                <span className={styles.cardTitle}>{TEMPLATE_COPY[t].title}</span>
                <span className={styles.cardLine}>{TEMPLATE_COPY[t].line}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="board-name" className={styles.label}>
          {f.name}
        </label>
        <input
          id="board-name"
          type="text"
          className={styles.input}
          maxLength={MAX_BOARD_NAME_LENGTH}
          autoComplete="off"
          value={form.name}
          readOnly={pending}
          aria-invalid={invalid('name')}
          aria-describedby={describe('name')}
          onChange={(e) => edit('name', { ...form, name: e.target.value })}
        />
        {fieldError('name')}
      </div>

      {bingo ? (
        <fieldset className={styles.fieldGroup} disabled={pending} aria-describedby={describe('grid')}>
          <legend className={styles.legend}>{f.cardSize}</legend>
          <div className={styles.sizes}>
            {SIZE_CHOICES.map(({ size, copy }) => (
              <label key={size} className={styles.card}>
                <input
                  type="radio"
                  name="grid"
                  id={form.gridSize === size ? FIELD_ID.grid : undefined}
                  checked={form.gridSize === size}
                  aria-invalid={form.gridSize === size ? invalid('grid') : undefined}
                  onChange={() => edit('grid', setGridSize(form, size))}
                />
                <span>
                  <span className={styles.cardTitle}>{copy.title}</span>
                  <span className={styles.cardLine}>{copy.line}</span>
                </span>
              </label>
            ))}
          </div>
          {fieldError('grid')}
        </fieldset>
      ) : form.template === 'blind_swap' ? (
        <div>
          <span className={styles.label}>{f.challenge}</span>
          <p className={styles.challengeValue}>{f.separate.title}</p>
          <p className={styles.helper}>{f.blindSwapChallengeHelper}</p>
        </div>
      ) : (
        <fieldset className={styles.fieldGroup} disabled={pending} aria-describedby={describe('challenge')}>
          <legend className={styles.legend}>{f.challenge}</legend>
          <div className={styles.stack}>
            <label className={styles.card}>
              <input
                type="radio"
                name="challenge"
                id={form.challenge === 'same' ? FIELD_ID.challenge : undefined}
                checked={form.challenge === 'same'}
                onChange={() => edit('challenge', setChallenge(form, 'same'))}
              />
              <span>
                <span className={styles.cardTitle}>{f.challengeValue}</span>
                <span className={styles.cardLine}>{f.challengeLine}</span>
              </span>
            </label>
            <div className={styles.cardBox}>
              <label className={styles.cardRow}>
                <input
                  type="radio"
                  name="challenge"
                  id={form.challenge === 'separate' ? FIELD_ID.challenge : undefined}
                  checked={form.challenge === 'separate'}
                  onChange={() => edit('challenge', setChallenge(form, 'separate'))}
                />
                <span>
                  <span className={styles.cardTitle}>{f.separate.title}</span>
                  <span className={styles.cardLine}>{f.separate.line}</span>
                </span>
              </label>
              {form.challenge === 'separate' && (
                <fieldset className={styles.sub} aria-describedby="board-assign-helper">
                  <legend className={styles.legend}>{f.assignLegend}</legend>
                  <div className={styles.opts}>
                    {ASSIGN_CHOICES.map((a) => (
                      <label key={a} className={styles.opt}>
                        <input type="radio" name="assign" className={styles.srOnly} checked={form.assign === a} onChange={() => setForm(setAssign(form, a))} />
                        {a === 'creator' ? <Pen aria-hidden="true" size={16} strokeWidth={1.75} /> : <Shuffle aria-hidden="true" size={16} strokeWidth={1.75} />}
                        {f.assign[a].label}
                        {form.assign === a && <Check aria-hidden="true" size={16} strokeWidth={1.75} className={styles.optCheck} />}
                      </label>
                    ))}
                  </div>
                  <p id="board-assign-helper" className={styles.helper}>
                    {f.assign[form.assign].helper}
                  </p>
                </fieldset>
              )}
            </div>
          </div>
          {fieldError('challenge')}
        </fieldset>
      )}

      <div>
        <span className={styles.label}>{f.decks}</span>
        <div className={styles.deckLine}>
          <p className={styles.deckCaption}>{deckCaption(form.chosen.flatMap((slug) => decks.find((d) => d.slug === slug)?.title ?? []))}</p>
          <button
            type="button"
            id={FIELD_ID.decks}
            className={spin.chip}
            aria-expanded={pickerOpen}
            aria-controls="board-deck-picker"
            aria-describedby={describe('decks')}
            onClick={() => setPickerOpen((o) => !o)}
          >
            <Layers aria-hidden="true" size={16} strokeWidth={1.75} />
            {f.changeDecks}
          </button>
        </div>
        {fieldError('decks')}
        {bingo && (
          <p className={styles.helper}>{poolHelper(pool, form.gridSize)}</p>
        )}
        {pickerOpen && (
          <div id="board-deck-picker" className={spin.picker} onKeyDown={(e) => e.key === 'Escape' && closePicker()}>
            <fieldset disabled={busy}>
              <legend>{f.promptDecks}</legend>
              <div className={spin.decks}>
                {decks.map((d) => (
                  <label key={d.slug} className={spin.deck}>
                    <input type="checkbox" checked={form.chosen.includes(d.slug)} aria-describedby={`board-deck-${d.slug}`} onChange={() => onToggleDeck(d.slug)} />
                    <span>
                      <span className={spin.deckTitle}>{d.title}</span>
                      <span id={`board-deck-${d.slug}`} className={spin.deckSummary}>
                        {d.summary}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <button type="button" className={`${spin.btn} ${spin.ghost} ${spin.pickerDone}`} onClick={closePicker}>
              {f.done}
            </button>
          </div>
        )}
      </div>

      {!bingo && form.template !== 'blind_swap' && form.challenge === 'same' && (
        <div>
          <Wheel label={f.targetReel} kind="prompt" caption={caption} idleText={f.idleTarget} reel={reel} decoys={decoys} onSettled={spinning ? settle : undefined} />
          <div className={styles.spinRow}>
            <button
              type="button"
              id={FIELD_ID.target}
              className={`${styles.btn} ${styles.ghost}`}
              aria-disabled={noDecks || busy || undefined}
              aria-describedby={noDecks ? 'board-spin-reason' : describe('target', 'board-target-helper')}
              onClick={onSpin}
            >
              {form.target ? <Shuffle aria-hidden="true" size={18} strokeWidth={1.75} /> : <Dices aria-hidden="true" size={18} strokeWidth={1.75} />}
              {form.target ? f.spinAgain : f.spin}
            </button>
          </div>
          {noDecks ? (
            <p id="board-spin-reason" className={styles.helper}>
              {f.noDecks}
            </p>
          ) : (
            <p id="board-target-helper" className={styles.helper}>
              {cleared && !form.target ? f.targetCleared : f.targetHelper}
            </p>
          )}
          {fieldError('target')}
        </div>
      )}

      {!bingo && (
      <div>
        <label htmlFor="board-shots" className={styles.label}>
          {f.shots}
        </label>
        <select
          id="board-shots"
          className={styles.select}
          value={form.shotsRequired}
          disabled={pending}
          aria-invalid={invalid('shots')}
          aria-describedby={describe('shots')}
          onChange={(e) => edit('shots', { ...form, shotsRequired: Number(e.target.value) })}
        >
          {Array.from({ length: MAX_SHOTS_REQUIRED - MIN_SHOTS_REQUIRED + 1 }, (_, i) => MIN_SHOTS_REQUIRED + i).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        {fieldError('shots')}
      </div>
      )}

      <fieldset className={styles.fieldGroup} disabled={pending} aria-describedby={describe('timer', 'board-timer-helper')}>
        <legend className={styles.legend}>{f.timer}</legend>
        <div className={spin.timerChips}>
          {BOARD_TIMER_CHOICES.map((choice, i) => (
            <span key={choice.label} style={{ display: 'contents' }}>
              <input
                type="radio"
                name="timer"
                id={`board-timer-${i}`}
                checked={form.timerMinutes === choice.minutes}
                onChange={() => edit('timer', { ...form, timerMinutes: choice.minutes })}
              />
              <label htmlFor={`board-timer-${i}`} className={spin.chipLabel}>
                <Check aria-hidden="true" size={14} strokeWidth={1.75} className={spin.check} />
                {choice.label}
              </label>
            </span>
          ))}
        </div>
        <p id="board-timer-helper" className={styles.helper}>
          {f.timerHelper}
        </p>
        {fieldError('timer')}
      </fieldset>

      <div>
        <label htmlFor="board-ends" className={styles.label}>
          {f.ends}
        </label>
        <input
          id="board-ends"
          type="date"
          className={`${styles.input} ${styles.date}`}
          min={range.min}
          max={range.max}
          value={form.endsDate}
          readOnly={pending}
          aria-invalid={invalid('ends')}
          aria-describedby={describe('ends', 'board-ends-helper')}
          onChange={(e) => edit('ends', { ...form, endsDate: e.target.value })}
        />
        <p id="board-ends-helper" className={styles.helper}>
          {form.template === 'weekly' ? f.endsWeekly : f.endsPlain}
        </p>
        {fieldError('ends')}
      </div>

      {form.template === 'weekly' && (
        <div>
          <div className={styles.switchRow}>
            <label htmlFor="board-extra-credit" className={styles.switchLabel}>
              {f.extraCredit.label}
            </label>
            <span className={styles.switchWrap}>
              <input
                id="board-extra-credit"
                type="checkbox"
                role="switch"
                className={styles.switchInput}
                checked={form.extraCredit}
                disabled={pending}
                aria-describedby="board-extra-credit-helper"
                onChange={(e) => setForm(setExtraCredit(form, e.target.checked))}
              />
              <span className={styles.track} aria-hidden="true">
                <span className={styles.knob} />
              </span>
            </span>
          </div>
          <p id="board-extra-credit-helper" className={styles.helper}>
            {f.extraCredit.helper}
          </p>
        </div>
      )}

      {errors.alert && (
        <p role="alert" className={styles.alert} style={{ margin: 0 }}>
          <AlertCircle aria-hidden="true" size={18} strokeWidth={1.75} />
          <span>
            {errors.alert}
            {errors.signIn && (
              <>
                {' '}
                <Link href="/login">{f.signIn}</Link>
              </>
            )}
          </span>
        </p>
      )}
      <button type="submit" className={`${styles.btn} ${styles.primary} ${styles.full}`} aria-disabled={busy || undefined}>
        {pending ? f.creating : f.submit}
      </button>
    </form>
  )
}
