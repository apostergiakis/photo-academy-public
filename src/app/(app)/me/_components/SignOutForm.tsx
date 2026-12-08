'use client'

import { LogOut } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { clearDecks, clearOnSignOut, forgetOwner, idbDeckStore } from '@/domains/challenges/client'
import styles from '../../page.module.css'
import { createSubmitGuard } from './submit-guard'

// If form.submit() has not navigated by then, the page is still here: let the button work again.
const RESET_AFTER_MS = 5_000

/**
 * The Log out form. Before it posts it clears this device's cached own decks and remembered account, waiting at most
 * about a second so signing out never hangs. Without script the form posts as a plain form.
 */
export function SignOutForm() {
  const [guard] = useState(() => createSubmitGuard())

  // A page restored from the back/forward cache keeps its old state: the press that left it must not lock the button.
  useEffect(() => {
    const onShow = () => guard.reset()
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [guard])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!guard.tryStart()) return // a second press during the wait is ignored
    const form = e.currentTarget
    const store = idbDeckStore()
    await clearOnSignOut({ clearDecks: () => clearDecks(store), forgetOwner: () => forgetOwner(store) })
    form.submit() // the native submit skips this handler
    setTimeout(guard.reset, RESET_AFTER_MS)
  }

  return (
    <form method="post" action="/auth/logout" className={styles.logout} onSubmit={(e) => void onSubmit(e)}>
      <button type="submit" className={styles.button}>
        <LogOut aria-hidden="true" size={18} strokeWidth={1.75} />
        Log out
      </button>
    </form>
  )
}
