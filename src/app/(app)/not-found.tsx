import Link from 'next/link'
import styles from './page.module.css'

export default function NotFound() {
  return (
    <>
      {/* React 19 hoists this into <head>; `metadata` is not applied to not-found renders. */}
      <title>Page not found · Photo Academy</title>
      <h1>Page not found</h1>
      <p className={styles.lead}>There&apos;s nothing at this address.</p>
      <Link href="/learn" className={styles.link}>
        Go to Learn
      </Link>
    </>
  )
}
