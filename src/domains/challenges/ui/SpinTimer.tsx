'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Timer } from 'lucide-react'
import { countdownLabel } from '../domain/spin-model'
import { endAnnouncement, timerState } from '../domain/timer'
import styles from './spin.module.css'

/**
 * Live countdown readout. `initialNow` (the server's clock) keeps the first client render equal to the server's;
 * it ticks each second and again when the tab becomes visible. With `announces`, "Time's up." goes to this readout's
 * status region, and only when the client saw the timer running at mount (the page's one status region on /spin/[id];
 * the pinned card on /spin leaves it to SpinView's).
 */
export function SpinTimer({ endsAt, initialNow, announces, className, endedNote }: { endsAt: string; initialNow: string; announces: boolean; className?: string; /** B6: shown beside the readout once the timer has ended, on the client, without a reload. */ endedNote?: ReactNode }) {
  const end = new Date(endsAt)
  const [now, setNow] = useState(() => Date.parse(initialNow))
  const [runningAtMount, setRunningAtMount] = useState(false)
  const state = timerState(end, new Date(now))

  useEffect(() => {
    // Client clock, in a callback: the server-rendered state must not decide whether to announce.
    const first = setTimeout(() => {
      setRunningAtMount(timerState(new Date(endsAt), new Date()).kind === 'running')
      setNow(Date.now())
    }, 0)
    return () => clearTimeout(first)
  }, [endsAt])

  const ended = state.kind === 'ended'
  useEffect(() => {
    if (ended) return
    const tick = () => setNow(Date.now())
    const every = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(every)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [ended])

  return (
    <>
    <span className={className ?? styles.readout}>
      <Timer aria-hidden="true" size={18} strokeWidth={1.75} />
      <span role="timer">{countdownLabel(end, new Date(now))}</span>
      {announces && (
        <span role="status" className={styles.srOnly}>
          {endAnnouncement(runningAtMount, state, announces)}
        </span>
      )}
    </span>
    {ended && endedNote}
    </>
  )
}
