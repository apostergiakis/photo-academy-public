import Link from 'next/link'
import { ImageOff, Lightbulb } from 'lucide-react'
import { REACTION_COPY } from '../domain/reactions'
import type { SharingContext } from '../domain/sharing'
import { shotHref } from '../domain/walls'
import { ShareBadge } from './ShareBadge'
import shareStyles from './share.module.css'
import styles from './shots-ui.module.css'

/** `share` is set only on the viewer's own Shots: it adds the Private / Shared badge. */
export type WallItem = { id: string; thumbUrl: string | null; name: string; share?: { shared: boolean; hidden: boolean }; /** Own Shot has any Reaction: a yes/no flag, never a count. */ feedback?: true; /** Set when the same Shot already carries `shot-<id>` on the page (My shots under the frame slots). */ duplicate?: true; /** B6: a ready lightbox href (a board wall's `from=board:<id>`), instead of the encoded wall path. */ href?: string; /** B6: a caption under the thumb, outside the link (the member's name). */ caption?: string }

/** One thumbnail link to a shot's lightbox (back to `wallHref`), with the "Image unavailable" frame when the URL did not sign. */
export function ThumbLink({ item, wallHref }: { item: Pick<WallItem, 'id' | 'thumbUrl' | 'name' | 'duplicate' | 'feedback' | 'href'>; wallHref: string }) {
  return (
    <Link href={item.href ?? shotHref(item.id, wallHref)} id={item.duplicate ? undefined : `shot-${item.id}`} className={styles.thumb}>
      {item.thumbUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
        <img src={item.thumbUrl} alt={item.name} loading="lazy" decoding="async" />
      ) : (
        <span className={styles.missing}>
          <ImageOff aria-hidden="true" size={20} strokeWidth={1.75} />
          <span aria-hidden="true">Image unavailable</span>
          <span className={styles.srOnly}>{item.name}, image unavailable</span>
        </span>
      )}
      {item.feedback && (
        <>
          <span aria-hidden="true" className={`${shareStyles.pill} ${styles.feedbackMark}`}>
            <Lightbulb aria-hidden="true" size={14} strokeWidth={1.75} />
            {REACTION_COPY.marker}
          </span>
          <span className={styles.srOnly}>{REACTION_COPY.markerName}</span>
        </>
      )}
    </Link>
  )
}

/** The thumb list shared by walls and the archive: each thumb links to its lightbox (back to `wallHref`); `columns={4}` widens to four from 1440px. */
export function ThumbGrid({ items, wallHref, columns, label, shareContext = 'other' }: { items: WallItem[]; wallHref: string; columns?: 4; label?: string; shareContext?: SharingContext }) {
  return (
    <ul aria-label={label} className={columns === 4 ? `${styles.grid} ${styles.grid4}` : styles.grid}>
      {items.map((s) => (
        <li key={s.id}>
          {s.caption !== undefined ? (
            <figure className={styles.wallFigure}>
              <ThumbLink item={s} wallHref={wallHref} />
              <figcaption className={styles.caption}>{s.caption}</figcaption>
            </figure>
          ) : (
            <ThumbLink item={s} wallHref={wallHref} />
          )}
          {s.share && <ShareBadge shotId={s.id} shared={s.share.shared} hidden={s.share.hidden} context={shareContext} />}
        </li>
      ))}
    </ul>
  )
}
