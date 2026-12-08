import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import type { Crumb } from '../domain/page-model'
import styles from './learn.module.css'

/** Breadcrumb trail; the last item is the current page. Below 768 px only the last two items show. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className={styles.crumbs}>
      <ol>
        {crumbs.map((c, i) => (
          <li key={c.label + i} className={i < crumbs.length - 2 ? styles.crumbHideable : undefined}>
            {i > 0 && <ChevronRight aria-hidden="true" size={12} strokeWidth={1.75} />}
            {c.href ? (
              <Link href={c.href}>{c.label}</Link>
            ) : (
              <span aria-current="page">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
