'use client'
import { AlertCircle, BellOff } from 'lucide-react'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useId, useOptimistic, useState } from 'react'
import { BOARD_MUTE_COPY as C, boardMuteMessage, boardMuteSubtitle, type BoardMuteState } from '../domain/board-mute'
import styles from './BoardMuteSwitch.module.css'

type Action = (prev: BoardMuteState, formData: FormData) => Promise<BoardMuteState>
type SwitchState = BoardMuteState | { status: 'offline' } // offline is client-only

const IDLE: BoardMuteState = { status: 'idle' }

/** The Board Options "Mute notifications" row: optimistic, reverts on error or offline. `muted` is null when the read failed (switch disabled). */
export function BoardMuteSwitch({ boardId, muted, action }: { boardId: string; muted: boolean | null; action: Action }) {
  const labelId = useId()
  const helpId = useId()
  const [on, setOn] = useOptimistic(muted ?? false)
  const [state, formAction, pending] = useActionState(async (prev: SwitchState, formData: FormData): Promise<SwitchState> => {
    setOn(formData.get('muted') === 'true')
    try {
      return await action(prev.status === 'offline' ? IDLE : prev, formData)
    } catch (error) {
      unstable_rethrow(error)
      return { status: 'offline' }
    }
  }, IDLE as SwitchState)
  const [offline, setOffline] = useState(false)
  const { status, alert } = boardMuteMessage(state.status === 'offline' ? IDLE : state, {
    pending,
    offline: offline || state.status === 'offline',
    loadError: muted === null,
  })

  return (
    <div className={styles.wrap}>
      <form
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
        <input type="hidden" name="board_id" value={boardId} />
        <input type="hidden" name="muted" value={String(!on)} />
        <BellOff aria-hidden="true" size={18} strokeWidth={1.75} className={styles.icon} />
        <div className={styles.text}>
          <p id={labelId} className={styles.label}>
            {C.muteLabel}
          </p>
          <p id={helpId} className={styles.sub}>
            {boardMuteSubtitle(muted === null ? null : on)}
          </p>
        </div>
        <button
          type="submit"
          role="switch"
          aria-checked={on}
          aria-labelledby={labelId}
          aria-describedby={helpId}
          disabled={muted === null}
          aria-disabled={pending || undefined}
          data-pending={pending}
          className={styles.switchButton}
        >
          <span className={styles.track}>
            <span className={styles.knob} />
          </span>
        </button>
      </form>
      <p role="status" aria-atomic="true" className={styles.message}>
        {status}
      </p>
      <p role="alert" aria-atomic="true" className={`${styles.message} ${styles.error}`}>
        {alert && (
          <>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {alert}
          </>
        )}
      </p>
    </div>
  )
}
