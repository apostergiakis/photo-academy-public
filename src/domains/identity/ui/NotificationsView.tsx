// Client-only: uses hooks and has no 'use client' of its own, so import it only from a client component (NotificationsSection).
import { AlertCircle, Share } from 'lucide-react'
import Link from 'next/link'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useId, useOptimistic, useState } from 'react'
import {
  NOTIFICATIONS_COPY as C,
  notificationKindsMessage,
  parseNotificationPref,
  type NotificationKindKey,
  type NotificationPrefState,
  type PushDeviceState,
} from '../domain/notification-settings'
import styles from './NotificationsSection.module.css'

type Kinds = Record<NotificationKindKey, boolean>
type KindsAction = (prev: NotificationPrefState, formData: FormData) => Promise<NotificationPrefState>
type KindsState = NotificationPrefState | { status: 'offline' } // offline is client-only

export type NotificationsViewProps = {
  state: PushDeviceState
  busy: 'on' | 'off' | null
  blockedHelp: string
  iosStepsHidden: boolean
  /** null: the prefs read failed. */
  kinds: Kinds | null
  kindsAction: KindsAction
  showInstall: boolean
  status: string | null
  alert: string | null
  onTurnOn: () => void
  onTurnOff: () => void
  onToggleSteps: () => void
  onInstall: () => void
  onNotNow: () => void
}

const IDLE: NotificationPrefState = { status: 'idle' }
const KIND_ROWS = [
  { key: 'friends', label: C.friends, sub: C.friendsSub },
  { key: 'board_invites', label: C.boardInvites, sub: C.boardInvitesSub },
  { key: 'board_shots', label: C.boardShots, sub: C.boardShotsSub },
] as const

function Alert({ children, className }: { children: string | null; className: string }) {
  return (
    <p role="alert" aria-atomic="true" className={className}>
      {children && (
        <>
          <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
          {children}
        </>
      )}
    </p>
  )
}

/** The three kind switches with one shared status and alert pair. Optimistic; reverts on error or offline; focus stays on the pressed switch. */
function KindsGroup({ kinds, action }: { kinds: Kinds | null; action: KindsAction }) {
  const labelId = useId()
  const ids = [useId(), useId(), useId()]
  const [values, setValue] = useOptimistic<Kinds, { kind: NotificationKindKey; on: boolean }>(
    kinds ?? { friends: false, board_invites: false, board_shots: false },
    (current, next) => ({ ...current, [next.kind]: next.on }),
  )
  const [state, formAction, pending] = useActionState(async (prev: KindsState, formData: FormData): Promise<KindsState> => {
    const next = parseNotificationPref(formData)
    if (next) setValue(next)
    try {
      return await action(prev.status === 'offline' ? IDLE : prev, formData)
    } catch (error) {
      unstable_rethrow(error)
      return { status: 'offline' }
    }
  }, IDLE as KindsState)
  const [offline, setOffline] = useState(false)
  const { status, alert } = notificationKindsMessage(state.status === 'offline' ? IDLE : state, {
    pending,
    offline: offline || state.status === 'offline',
    loadError: kinds === null,
  })

  return (
    <div role="group" aria-labelledby={labelId} className={styles.kinds}>
      <p id={labelId} className={styles.kindsLabel}>
        {C.kindsLabel}
      </p>
      {KIND_ROWS.map(({ key, label, sub }, i) => {
        const labelEl = `${ids[i]}-label`
        const subEl = `${ids[i]}-sub`
        return (
          <form
            key={key}
            action={formAction}
            className={styles.row}
            onSubmit={(event) => {
              // preventDefault without a transition stops React from running the action.
              if (pending) return event.preventDefault()
              if (!navigator.onLine) {
                setOffline(true)
                return event.preventDefault()
              }
              setOffline(false)
            }}
          >
            <input type="hidden" name={key} value={String(!values[key])} />
            <div>
              <p id={labelEl} className={styles.label}>
                {label}
              </p>
              <p id={subEl} className={styles.sub}>
                {sub}
              </p>
            </div>
            <button
              type="submit"
              role="switch"
              aria-checked={values[key]}
              aria-labelledby={labelEl}
              aria-describedby={subEl}
              disabled={kinds === null}
              aria-disabled={pending || undefined}
              data-pending={pending}
              data-focus={key === 'friends' ? 'friends' : undefined}
              className={styles.switchButton}
            >
              <span className={styles.track}>
                <span className={styles.knob} />
              </span>
            </button>
          </form>
        )
      })}
      <p className={styles.hint}>{C.kindsHint}</p>
      <p role="status" aria-atomic="true" className={styles.message}>
        {status}
      </p>
      <Alert className={`${styles.message} ${styles.error}`}>{alert}</Alert>
    </div>
  )
}

/** The Notifications box in Me. Presentational: the section owns detection and the click flows. */
export function NotificationsView(props: NotificationsViewProps) {
  const { state, busy, kinds, status, alert } = props
  const headingId = useId()
  const deviceStatus = busy === 'on' ? C.turningOn : busy === 'off' ? C.turningOff : status

  return (
    <section
      id="notifications"
      aria-labelledby={headingId}
      aria-busy={state === 'checking' ? true : undefined}
      className={styles.section}
    >
      <h2 id={headingId} tabIndex={-1} data-focus="heading" className={styles.heading}>
        {C.heading}
      </h2>

      {state === 'checking' && (
        <div aria-hidden="true">
          <div className={`${styles.bar} ${styles.barLine}`} />
          <div className={`${styles.bar} ${styles.barLead}`} />
          <div className={styles.barButton} />
        </div>
      )}

      {state === 'ios' && <IosGuide hidden={props.iosStepsHidden} onToggle={props.onToggleSteps} />}

      {state === 'unsupported' && (
        <>
          <p className={styles.line}>{C.unsupportedLine}</p>
          <p className={styles.lead}>{C.unsupportedLead}</p>
          <Link href="/notifications" className={styles.textLink}>
            {C.seeList}
          </Link>
        </>
      )}

      {state === 'blocked' && (
        <>
          <p className={styles.line}>{C.blockedLine}</p>
          <p className={styles.lead}>{props.blockedHelp}</p>
        </>
      )}

      {state === 'off' && (
        <>
          <p className={styles.line}>{C.offLine}</p>
          <p className={styles.lead}>{C.offLead}</p>
          <button
            type="button"
            data-focus="turn-on"
            aria-disabled={busy === 'on' || undefined}
            onClick={busy ? undefined : props.onTurnOn}
            className={styles.primary}
          >
            {busy === 'on' ? C.turningOn : C.turnOn}
          </button>
        </>
      )}

      {state === 'on' && (
        <>
          <p className={styles.line}>{C.onLine}</p>
          <p className={styles.lead}>{C.onLead}</p>
        </>
      )}

      <p role="status" aria-atomic="true" className={styles.message}>
        {deviceStatus}
      </p>
      <Alert className={`${styles.message} ${styles.error}`}>{busy ? null : alert}</Alert>

      {state === 'on' && (
        <>
          <KindsGroup kinds={kinds} action={props.kindsAction} />
          <button
            type="button"
            aria-disabled={busy === 'off' || undefined}
            onClick={busy ? undefined : props.onTurnOff}
            className={styles.ghost}
          >
            {busy === 'off' ? C.turningOff : C.turnOff}
          </button>
        </>
      )}

      {props.showInstall && state !== 'checking' && state !== 'ios' && (
        <div className={styles.install}>
          <p className={styles.line}>{C.installLine}</p>
          <div className={styles.installButtons}>
            <button type="button" onClick={props.onInstall} className={styles.ghost}>
              {C.installApp}
            </button>
            <button type="button" onClick={props.onNotNow} className={styles.textButton}>
              {C.notNow}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Step 1 names the Share button in the text and draws it right after the word, so the learner can match Safari's toolbar. Step numbers are CSS counters, so they stay out of the text. */
function IosGuide({ hidden, onToggle }: { hidden: boolean; onToggle: () => void }) {
  const [before = '', after = ''] = C.iosStep1.split('Share')
  return (
    <>
      {hidden ? (
        <p className={styles.line}>{C.iosHiddenLine}</p>
      ) : (
        <>
          <p className={styles.line}>{C.iosLine}</p>
          <p className={styles.lead}>{C.iosLead}</p>
          <ol className={styles.steps}>
            <li className={styles.step}>
              <span>
                {before}Share
                <Share aria-hidden="true" size={16} strokeWidth={1.75} className={styles.shareIcon} />
                {after}
              </span>
            </li>
            <li className={styles.step}>
              <span>{C.iosStep2}</span>
            </li>
          </ol>
          <p className={styles.lead}>{C.iosAfter}</p>
        </>
      )}
      <button type="button" data-focus="steps-toggle" onClick={onToggle} className={styles.textButton}>
        {hidden ? C.showSteps : C.hideSteps}
      </button>
    </>
  )
}
