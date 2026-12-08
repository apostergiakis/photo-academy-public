import Link from 'next/link'
import { DECK_COPY } from '@/domains/challenges'
import styles from '../../../page.module.css'

export default function NotFound() {
  return (
    <>
      {/* React 19 hoists this into <head>; `metadata` is not applied to not-found renders. */}
      <title>{`${DECK_COPY.notFoundTitle} · Photo Academy`}</title>
      <h1>{DECK_COPY.notFoundTitle}</h1>
      <p className={styles.lead}>{DECK_COPY.notFoundLead}</p>
      <Link href="/spin/decks" className={styles.link}>
        {DECK_COPY.backToDecks}
      </Link>
    </>
  )
}
