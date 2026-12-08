import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import styles from './learn.module.css'

/** One tappable Learn row: marker, title link stretched over the row (so link text stays the title), meta, optional action, chevron. */
export function ListRow({
  as: Tag = 'div',
  href,
  title,
  marker,
  meta,
  action,
  children,
}: {
  as?: 'li' | 'div'
  href: string
  title: string
  marker: ReactNode
  meta: ReactNode
  action?: { label: string; href: string; title?: string }
  children?: ReactNode
}) {
  return (
    <Tag className={styles.row}>
      {marker}
      <div className={styles.rowText}>
        <Link href={href} className={styles.rowLink}>
          {title}
        </Link>
        <span className={styles.meta}>{meta}</span>
        {children}
      </div>
      {action && (
        <Link href={action.href} className={styles.rowAction}>
          {action.label}
          <span className={styles.srOnly}>{`: ${action.title ?? title}`}</span>
        </Link>
      )}
      <ChevronRight aria-hidden="true" size={20} strokeWidth={1.75} className={styles.chevron} />
    </Tag>
  )
}
