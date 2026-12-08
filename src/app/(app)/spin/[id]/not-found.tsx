import Link from 'next/link'
import { SPIN_COPY } from '@/domains/challenges'
import styles from '../../page.module.css'

export default function NotFound() {
  return (
    <>
      {/* React 19 hoists this into <head>; `metadata` is not applied to not-found renders. */}
      <title>{`${SPIN_COPY.notFoundTitle} · Photo Academy`}</title>
      <h1>{SPIN_COPY.notFoundTitle}</h1>
      <p className={styles.lead}>{SPIN_COPY.notFoundLead}</p>
      <Link href="/spin" className={styles.link}>
        {SPIN_COPY.backToSpin}
      </Link>
    </>
  )
}
