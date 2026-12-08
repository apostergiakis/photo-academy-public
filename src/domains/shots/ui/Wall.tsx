import { useId } from 'react'
import type { SharingContext } from '../domain/sharing'
import { ThumbGrid, type WallItem } from './ThumbGrid'
import styles from './shots-ui.module.css'

export type { WallItem }
export type WallProps = { title: string; items: WallItem[]; wallHref: string; emptyText?: string; columns?: 4; shareContext?: SharingContext }

/** A titled grid (`columns={4}` widens to four columns from 1440px) of the viewer's shot thumbs, each a link to its lightbox; `emptyText` shows when there are none. */
export function Wall({ title, items, wallHref, emptyText, columns, shareContext }: WallProps) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.h2}>
        {title}
      </h2>
      {items.length === 0 ? (
        emptyText && <p className={styles.empty}>{emptyText}</p>
      ) : (
        <ThumbGrid items={items} wallHref={wallHref} columns={columns} shareContext={shareContext} />
      )}
    </section>
  )
}
