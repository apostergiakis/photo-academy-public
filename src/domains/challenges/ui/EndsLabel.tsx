'use client'

import { useSyncExternalStore } from 'react'

const noSubscribe = () => () => {}

function label(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).formatToParts(at)
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('weekday')} ${part('day')} ${part('month')}`
}

/**
 * "Ends Sat 23 Oct" in the device time zone. Before hydration the server paints the UTC date, so the two renders
 * cannot mismatch (the SpinWhen pattern).
 */
export function EndsLabel({ endsAt }: { endsAt: string }) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'
  return <>{`Ends ${label(new Date(endsAt), zone)}`}</>
}
