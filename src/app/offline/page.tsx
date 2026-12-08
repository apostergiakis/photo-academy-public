import type { Metadata } from 'next'
import { decksForDevice, loadBuiltinDecks, OfflineSpinView } from '@/domains/challenges'
import { loadCatalog } from '@/domains/learning'
import frame from '../login/page.module.css'
import styles from './page.module.css'

export const metadata: Metadata = { title: 'Offline · Photo Academy' }

// Reads no session: the service worker caches this page cookie-less and serves it at the URL that failed. The only data
// is the built-in decks (content files, the same for everyone); the learner's own decks come from IndexedDB, in the browser.
export default async function OfflinePage() {
  const { lessons } = await loadCatalog()
  const decks = decksForDevice(await loadBuiltinDecks(lessons), null, new Set(lessons.map((l) => l.slug)))
  return (
    <div className={`${frame.page} ${styles.page}`}>
      <header>
        <p className={frame.wordmark}>Photo Academy</p>
      </header>
      <main className={frame.column}>
        <h1 className={styles.title}>You&apos;re offline</h1>
        <p className={styles.lead}>This page needs a connection. Check your signal, then try again.</p>
        {/* A plain empty href is a full reload of the current URL, through the service worker; next/link would skip it. */}
        <a href="" className={styles.retry}>
          Try again
        </a>
        <OfflineSpinView decks={decks} lessonTitles={Object.fromEntries(lessons.map((l) => [l.slug, l.title]))} />
      </main>
    </div>
  )
}
