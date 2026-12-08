import { Flag } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ADMIN_REVIEW_COPY, meLinkLabel } from '../domain/admin-review'
import archive from './archive.module.css'
import styles from './admin-review.module.css'

/** Me, admin only: the Admin box with the link to the review queue; `children` are further rows after it (the route passes other contexts' links). `count` is the Shots awaiting review, or null when the count failed (the link still shows). */
export function ReviewReportsLink({ count, children }: { count: number | null; children?: ReactNode }) {
  return (
    <section aria-labelledby="me-admin" className={archive.box}>
      <h2 id="me-admin" className={archive.heading}>{ADMIN_REVIEW_COPY.adminHeading}</h2>
      <div className={styles.meRow}>
        <Link href="/admin/reports" className={styles.meLink}>
          <Flag aria-hidden="true" size={18} strokeWidth={1.75} />
          {meLinkLabel(count)}
        </Link>
        {count === 0 && <span className={styles.meNone}>{ADMIN_REVIEW_COPY.meNone}</span>}
      </div>
      {children}
    </section>
  )
}
