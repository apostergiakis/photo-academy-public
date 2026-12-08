'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Dices, ImageOff, Lock, Pen, Plus, Shuffle } from 'lucide-react'
import {
  MEMBER_TARGETS_COPY as C, memberName, orderCards, swapConfirmLine, swapPanel, targetCard, targetErrorCopy,
  type PoolDeck, type TargetMember, type TargetResult, type TargetViewMode,
} from '../domain/member-targets-model'
import { BOARD_PAGE_COPY, progressLabel } from '../domain/board-page-model'
import styles from './boards.module.css'

type Actions = {
  draw: (input: { boardId: string; memberId: string }) => Promise<TargetResult>
  set: (input: { boardId: string; memberId: string; ref: string }) => Promise<TargetResult>
  start: (input: { boardId: string }) => Promise<TargetResult>
}
/** B6: the progress and frame slots; absent keeps the cards as B5 left them. `shots` maps a member to their board Shots' thumbs in posting order (null = unsigned); `shots: null` means the read failed. */
type Progress = { required: number; shots: Readonly<Record<string, readonly (string | null)[]>> | null }
type Props = {
  boardId: string
  /** Null = one shared target: the section is "Members" and cards carry only a name, progress and frames. */
  mode: TargetViewMode | null
  progress?: Progress
  viewerId: string
  ownerId: string
  members: readonly TargetMember[]
  swapStarted: boolean
  swapMemberId: string | null
  closed: boolean
  /** The Board's built-in Prompts, for the creator's editor (creator mode only; else empty). */
  pool: readonly PoolDeck[]
  actions: Actions
}
type Editor = { memberId: string; ref: string }

/** Clears a live region, then sets the text next frame, so the same text announced twice is read twice. */
function speak(set: (text: string) => void, text: string) {
  set('')
  requestAnimationFrame(() => set(text))
}

function ActionIcon({ label }: { label: string }) {
  const Icon = label === C.buttons.set || label === C.buttons.change ? Pen : label === C.buttons.spinAgain ? Shuffle : Dices
  return <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
}

/**
 * Separate-targets Boards: a card per member, the creator's inline editor and the Blind Swap panel (design spec B5). The model
 * decides what each viewer sees; this file wires events, focus and announcements. The server draws every spun target.
 */
export function MemberTargets({ boardId, mode, progress, viewerId, ownerId, members, swapStarted, swapMemberId, closed, pool, actions }: Props) {
  const router = useRouter()
  const [status, setStatus] = useState('')
  const [live, setLive] = useState('') // the one persistent alert region: it exists empty, so a new error is announced
  const [busy, setBusy] = useState<readonly string[]>([])
  const [alerts, setAlerts] = useState<Readonly<Record<string, string>>>({})
  const [editor, setEditor] = useState<Editor | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [fresh, setFresh] = useState<string | null>(null)
  // What to focus and announce once the refreshed page arrives: the pressed button is gone or relabelled by then.
  const after = useRef<{ focus: string[]; announce: string | null } | null>(null)

  useEffect(() => {
    const next = after.current
    if (!next) return
    after.current = null
    const el = next.focus.map((id) => document.getElementById(id)).find((e) => e !== null)
    el?.focus()
    const text = members.find((m) => m.userId === next.announce)?.targetText
    if (next.announce && text) {
      speak(setStatus, next.announce === viewerId ? `Your target: ${text}.` : `Target for ${memberName(next.announce, viewerId, members)}: ${text}.`)
    }
  }, [members, swapStarted, swapMemberId, viewerId])

  const editorId = editor?.memberId
  useEffect(() => {
    if (editorId) document.getElementById(`editor-select-${editorId}`)?.focus()
  }, [editorId])

  const setAlert = (key: string, message: string) => {
    setAlerts((a) => ({ ...a, [key]: message }))
    if (message === '') setLive('')
    else speak(setLive, message)
  }

  async function run(key: string, alertKey: string, kind: 'target' | 'start', call: () => Promise<TargetResult>, onOk: () => void) {
    if (busy.includes(key)) return
    after.current = null // a stale focus/announce request must not fire on this press's refresh
    setAlert(alertKey, '') // errors clear on the next press of the same control
    if (!navigator.onLine) return setAlert(alertKey, targetErrorCopy('offline', kind))
    setBusy((b) => [...b, key])
    try {
      const result = await call()
      if (result.ok) onOk()
      else {
        setAlert(alertKey, targetErrorCopy(result.error, kind))
        if (result.error === 'locked' || result.error === 'not_allowed') router.refresh() // show the real state behind the message
      }
    } catch {
      setAlert(alertKey, targetErrorCopy(navigator.onLine ? 'thrown' : 'offline', kind))
    } finally {
      setBusy((b) => b.filter((k) => k !== key))
    }
  }

  const landed = (memberId: string, focus: string[]) => {
    after.current = { focus, announce: memberId }
    setFresh(memberId)
    router.refresh()
  }
  const draw = (memberId: string) =>
    run(`draw:${memberId}`, memberId, 'target', () => actions.draw({ boardId, memberId }), () => landed(memberId, [`target-${memberId}`]))
  const save = (e: Editor) =>
    run(`save:${e.memberId}`, e.memberId, 'target', () => actions.set({ boardId, memberId: e.memberId, ref: e.ref }), () => {
      setEditor(null)
      landed(e.memberId, [`target-${e.memberId}`])
    })
  const startSwap = () =>
    run('start', 'swap', 'start', () => actions.start({ boardId }), () => {
      setConfirming(false)
      speak(setStatus, C.swap.started)
      after.current = { focus: ['swap-spin', 'swap-panel'], announce: null }
      router.refresh()
    })
  const swapSpin = (memberId: string) =>
    run(`swap:${memberId}`, 'swap', 'target', () => actions.draw({ boardId, memberId }), () => {
      after.current = { focus: ['swap-done', 'swap-panel'], announce: null }
      router.refresh()
    })

  function closeEditor(memberId: string) {
    setEditor(null)
    document.getElementById(`action-${memberId}`)?.focus()
  }
  function saveEditor(e: Editor) {
    if (e.ref === '') {
      setAlert(e.memberId, C.editor.chooseFirst)
      return document.getElementById(`editor-select-${e.memberId}`)?.focus()
    }
    void save(e)
  }
  function openEditor(memberId: string, currentText: string | null) {
    setAlert(memberId, '')
    setEditor({ memberId, ref: pool.flatMap((d) => d.prompts).find((p) => p.text === currentText)?.ref ?? '' })
  }
  function pickRandom(memberId: string) {
    const all = pool.flatMap((d) => d.prompts)
    const picked = all[Math.min(Math.floor(Math.random() * all.length), all.length - 1)]
    if (!picked) return
    setAlert(memberId, '')
    setEditor({ memberId, ref: picked.ref })
    speak(setStatus, `Picked: ${picked.text}. Save to set it.`)
  }

  const panel = mode === 'swap' ? swapPanel({ viewerId, ownerId, members, swapStarted, swapMemberId, closed }) : null
  const swapBusy = busy.includes('start')

  return (
    <section aria-labelledby="targets-heading" className={styles.targets}>
      <h2 id="targets-heading">{mode === null ? BOARD_PAGE_COPY.membersHeading : C.heading}</h2>
      <p role="status" aria-atomic="true" className={styles.srOnly}>
        {status}
      </p>

      <p role="alert" className={styles.srOnly}>
        {live}
      </p>

      {panel && (
        <div id="swap-panel" tabIndex={-1} className={styles.swapPanel}>
          {panel.kind === 'done' ? (
            <p id="swap-done" tabIndex={-1}>
              {panel.line}
            </p>
          ) : (
            <p>{panel.line}</p>
          )}
          {panel.kind === 'start' &&
            (confirming ? (
              <div>
                <p>{swapConfirmLine(members.length)}</p>
                <div className={styles.confirmRow}>
                  <button type="button" className={`${styles.btn} ${styles.primary}`} aria-disabled={swapBusy || undefined} onClick={() => void startSwap()}>
                    {swapBusy ? C.swap.starting : C.swap.startNow}
                  </button>
                  <button
                    type="button"
                    id="swap-cancel"
                    className={`${styles.btn} ${styles.ghost}`}
                    aria-disabled={swapBusy || undefined}
                    onClick={() => {
                      if (swapBusy) return
                      setConfirming(false)
                      setAlert('swap', '')
                      document.getElementById('swap-start')?.focus()
                    }}
                  >
                    {C.editor.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  id="swap-start"
                  className={`${styles.btn} ${styles.ghost} ${styles.cardAction}`}
                  aria-disabled={panel.disabled || undefined}
                  aria-describedby={panel.reason ? 'swap-reason' : undefined}
                  onClick={() => {
                    if (panel.disabled) return
                    setConfirming(true)
                    requestAnimationFrame(() => document.getElementById('swap-cancel')?.focus())
                  }}
                >
                  <Shuffle aria-hidden="true" size={18} strokeWidth={1.75} />
                  {panel.button}
                </button>
                {panel.reason && (
                  <p id="swap-reason" className={styles.cardNote}>
                    {panel.reason}
                  </p>
                )}
              </>
            ))}
          {panel.kind === 'spin' && (
            <button
              type="button"
              id="swap-spin"
              className={`${styles.btn} ${styles.ghost} ${styles.cardAction}`}
              aria-disabled={busy.includes(`swap:${panel.memberId}`) || undefined}
              onClick={() => void swapSpin(panel.memberId)}
            >
              <Dices aria-hidden="true" size={18} strokeWidth={1.75} />
              {busy.includes(`swap:${panel.memberId}`) ? C.buttons.spinning : panel.button}
            </button>
          )}
          {alerts.swap && (
            <p className={styles.cardAlert}>
              <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
              {alerts.swap}
            </p>
          )}
        </div>
      )}

      <ul className={styles.cardList}>
        {orderCards(members, viewerId).map((m) => {
          const id = m.userId
          const own = id === viewerId
          const card =
            mode === null
              ? { name: memberName(id, viewerId, members), target: null, waiting: null, hint: null, how: null, action: null, locked: null }
              : targetCard({ mode, viewerId, ownerId, member: m, members, swapMemberId, swapStarted, closed })
          const thumbs = progress?.shots?.[id] ?? []
          const count = progress?.shots ? thumbs.length : null
          const progressText = progress && count !== null ? progressLabel(count, progress.required) : null
          const action = card.action
          const pending = busy.includes(`draw:${id}`)
          const HowIcon = mode === 'creator' ? Pen : Shuffle
          const open = editor?.memberId === id ? editor : null
          const saving = busy.includes(`save:${id}`)
          const forName = own ? 'you' : card.name
          return (
            <li key={id} className={`${styles.memberCard} ${own ? styles.you : ''}`}>
              <h3>{card.name}</h3>
              {card.target !== null ? (
                <p id={`target-${id}`} tabIndex={-1} className={`${styles.memberTarget} ${fresh === id ? styles.fresh : ''}`} onAnimationEnd={() => setFresh(null)}>
                  <span className={styles.srOnly}>{C.targetPrefix} </span>
                  {card.target}
                </p>
              ) : (
                card.waiting && <p className={styles.waiting}>{card.waiting}</p>
              )}
              {card.hint && <p className={styles.cardNote}>{card.hint}</p>}
              {card.how ? (
                <p className={styles.cardNote}>
                  <HowIcon aria-hidden="true" size={14} strokeWidth={1.75} />
                  {progressText ? `${card.how} · ${progressText}` : card.how}
                </p>
              ) : (
                progressText && <p className={styles.cardNote}>{progressText}</p>
              )}
              {card.locked && (
                <p className={styles.cardNote}>
                  <Lock aria-hidden="true" size={14} strokeWidth={1.75} />
                  {card.locked}
                </p>
              )}
              {progress && (
                <div className={styles.slots} style={{ gridTemplateColumns: `repeat(${Math.min(progress.required, 5)}, minmax(0, 1fr))` }}>
                  {Array.from({ length: progress.required }, (_, i) => {
                    const thumb = thumbs[i]
                    if (thumb !== undefined) {
                      return thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
                        <span key={i} aria-hidden="true" className={styles.frame}><img src={thumb} alt="" loading="lazy" decoding="async" /></span>
                      ) : (
                        <span key={i} aria-hidden="true" className={`${styles.frame} ${styles.frameMissing}`}><ImageOff size={14} strokeWidth={1.75} /></span>
                      )
                    }
                    // The viewer's first empty frame posts to this Board (an open Board only; a failed read shows dashed frames).
                    if (own && !closed && i === thumbs.length && progress.shots) {
                      return (
                        <Link key={i} href="?post" scroll={false} aria-label={`Add shot ${i + 1} of ${progress.required}`} className={`${styles.frame} ${styles.frameEmpty} ${styles.postFrame}`}>
                          <Plus aria-hidden="true" size={18} strokeWidth={1.75} />
                        </Link>
                      )
                    }
                    return <span key={i} aria-hidden="true" className={`${styles.frame} ${styles.frameEmpty}`} />
                  })}
                </div>
              )}
              {action && (
                <button
                  type="button"
                  id={`action-${id}`}
                  className={`${styles.btn} ${styles.ghost} ${styles.cardAction}`}
                  aria-label={pending ? undefined : action.name}
                  aria-disabled={pending || undefined}
                  onClick={() => (action.kind === 'draw' ? void draw(id) : openEditor(id, card.target))}
                >
                  <ActionIcon label={action.label} />
                  {pending ? C.buttons.spinning : action.label}
                </button>
              )}
              {open && (
                <div
                  className={styles.editor}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') return
                    e.stopPropagation()
                    closeEditor(id)
                  }}
                >
                  <label htmlFor={`editor-select-${id}`} className={styles.label}>
                    {own ? 'Your target' : `Target for ${card.name}`}
                  </label>
                  <select
                    id={`editor-select-${id}`}
                    className={`${styles.select} ${styles.editorSelect}`}
                    value={open.ref}
                    aria-disabled={saving || undefined}
                    aria-invalid={alerts[id] === C.editor.chooseFirst || undefined}
                    onChange={(e) => {
                      if (saving) return
                      setAlert(id, '')
                      setEditor({ memberId: id, ref: e.target.value })
                    }}
                  >
                    <option value="">{C.editor.choose}</option>
                    {pool.map((d) => (
                      <optgroup key={d.title} label={d.title}>
                        {d.prompts.map((p) => (
                          <option key={p.ref} value={p.ref}>
                            {p.text}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <div className={styles.editorRow}>
                    <button type="button" className={`${styles.btn} ${styles.ghost}`} aria-label={`Spin to pick for ${forName}`} aria-disabled={saving || undefined} onClick={() => !saving && pickRandom(id)}>
                      <Dices aria-hidden="true" size={18} strokeWidth={1.75} />
                      {C.buttons.spin}
                    </button>
                    <button type="button" className={`${styles.btn} ${styles.primary}`} aria-label={saving ? undefined : `Save target for ${forName}`} aria-disabled={saving || undefined} onClick={() => saveEditor(open)}>
                      {saving ? C.editor.saving : C.editor.save}
                    </button>
                    <button type="button" className={`${styles.btn} ${styles.ghost}`} aria-disabled={saving || undefined} onClick={() => !saving && closeEditor(id)}>
                      {C.editor.cancel}
                    </button>
                  </div>
                </div>
              )}
              {alerts[id] && (
                <p className={styles.cardAlert}>
                  <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
                  {alerts[id]}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
