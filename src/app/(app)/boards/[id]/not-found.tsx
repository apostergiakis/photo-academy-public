import Link from 'next/link'
import { BOARD_COPY } from '@/domains/challenges'
import styles from '../../page.module.css'

export default function NotFound() {
  const c = BOARD_COPY.board.notFound
  return (
    <>
      {/* React 19 hoists this into <head>; `metadata` is not applied to not-found renders. */}
      <title>{c.title}</title>
      <h1>{c.heading}</h1>
      <p className={styles.lead}>{c.lead}</p>
      <Link href="/boards" className={styles.link}>
        {c.back}
      </Link>
    </>
  )
}
