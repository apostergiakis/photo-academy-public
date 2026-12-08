'use client'
import { createContext, useContext, useState, useSyncExternalStore } from 'react'

type Live = { message: string | null; setMessage: (message: string | null) => void }
// Outside a provider (a component rendered alone) setting a message does nothing.
const LiveContext = createContext<Live>({ message: null, setMessage: () => {} })
const noSubscribe = () => () => {}

/** Shares the page status line between the Add a friend form and the row lists. `''` means "a row action just started: show nothing". */
export function FriendsLive({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null)
  return <LiveContext value={{ message, setMessage }}>{children}</LiveContext>
}

export const useFriendsLive = () => useContext(LiveContext)

/** False on the server and until hydration; forms post to the server action itself until then. */
export const useHydrated = () => useSyncExternalStore(noSubscribe, () => true, () => false)
