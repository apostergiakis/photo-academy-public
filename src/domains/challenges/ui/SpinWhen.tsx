'use client'

import { useState, useSyncExternalStore } from 'react'
import { spinDateLabel, spinTimerLabel } from '../domain/spin-model'

const noSubscribe = () => () => {}
const UTC = 'UTC'
const clock = (at: Date, timeZone: string) => new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)

/**
 * A Spin's date in the device time zone ("Today · 15 min" in a list row, "Spun Today, 14:05" on its page).
 * Before hydration the server paints the absolute date in UTC, so the two renders cannot mismatch.
 */
export function SpinWhen({ spunAt, timerEndsAt, variant }: { spunAt: string; timerEndsAt: string | null; variant: 'row' | 'detail' }) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [now] = useState(() => new Date())
  const at = new Date(spunAt)
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone : UTC
  const date = hydrated
    ? spinDateLabel(at, now, zone)
    : new Intl.DateTimeFormat('en-GB', { timeZone: UTC, day: 'numeric', month: 'long', year: 'numeric' }).format(at)
  if (variant === 'detail') return <>{`Spun ${date}, ${clock(at, zone)}`}</>
  const timer = spinTimerLabel(at, timerEndsAt === null ? null : new Date(timerEndsAt))
  return <>{timer ? `${date} · ${timer}` : date}</>
}
