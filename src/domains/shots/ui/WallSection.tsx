import Link from 'next/link'
import type { ReactNode } from 'react'
import { EVERYONE_COPY, type WallSection as Section } from '../domain/everyone'
import styles from './shots-ui.module.css'

export const WALL_HELP_ID = 'wall-help'

/** The assignment page's shots section: Everyone / My shots tabs and the device segment as plain links, then the grid. */
export function WallSection({ section, children }: { section: Section; children: ReactNode }) {
  return (
    <section id="wall" aria-labelledby="wall-heading">
      <h2 id="wall-heading" className={styles.srOnly}>
        {EVERYONE_COPY.sectionHeading}
      </h2>
      <div className={styles.tabs}>
        <nav aria-label={EVERYONE_COPY.tabsLabel}>
          <ul className={styles.tabList}>
            {section.tabs.map((t) => (
              <li key={t.key}>
                <Link href={t.href} aria-current={t.current ? 'page' : undefined} className={styles.tab}>
                  {t.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {section.segment && (
          <ul role="list" aria-label={EVERYONE_COPY.deviceLabel} className={styles.segment}>
            {section.segment.map((i) => (
              <li key={i.key}>
                <Link href={i.href} aria-current={i.current ? 'true' : undefined}>
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {section.help && (
        <p id={WALL_HELP_ID} className={styles.helpLine}>
          {section.help}
        </p>
      )}
      {children}
    </section>
  )
}

/** Static placeholder while a tab's grid loads. */
export function WallSkeleton() {
  return (
    <ul aria-hidden="true" className={`${styles.grid} ${styles.grid4}`}>
      {[0, 1, 2, 3].map((n) => (
        <li key={n} className={styles.skeleton} />
      ))}
    </ul>
  )
}
