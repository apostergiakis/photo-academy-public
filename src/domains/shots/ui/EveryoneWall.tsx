import { AlertCircle, ImageOff } from 'lucide-react'
import Link from 'next/link'
import { EVERYONE_COPY, settingsCaption } from '../domain/everyone'
import { shotDate, shotHref } from '../domain/walls'
import type { EveryoneShot } from '../server/everyone'
import styles from './shots-ui.module.css'

/** An empty state line, with a Show all link after a filtered-empty one. */
export function WallEmpty({ empty }: { empty: { text: string; showAllHref: string | null } }) {
  return (
    <p className={`${styles.empty} ${styles.gridState}`}>
      {empty.text}
      {empty.showAllHref && <Link href={empty.showAllHref}>{EVERYONE_COPY.showAll}</Link>}
    </p>
  )
}

/** The Everyone grid: thumbs named "Shot by a member, date" with a settings caption (no names, G2), or the empty state. */
export function EveryoneWall({ shots, fromHref, empty, helpId }: { shots: EveryoneShot[]; fromHref: string; empty: { text: string; showAllHref: string | null } | null; helpId: string }) {
  if (empty) return <WallEmpty empty={empty} />
  return (
    <ul aria-describedby={helpId} className={`${styles.grid} ${styles.grid4}`}>
      {shots.map((s) => {
        const name = `Shot by a member, ${shotDate(s)}`
        return (
          <li key={s.id}>
            <figure className={styles.wallFigure}>
              {/* fromHref is the wall plus its Everyone query, so Back returns to this tab, device filter included. */}
              <Link href={shotHref(s.id, fromHref)} id={`shot-${s.id}`} className={styles.thumb}>
                {s.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
                  <img src={s.thumbUrl} alt={name} loading="lazy" decoding="async" />
                ) : (
                  <span className={styles.missing}>
                    <ImageOff aria-hidden="true" size={20} strokeWidth={1.75} />
                    <span aria-hidden="true">Image unavailable</span>
                    <span className={styles.srOnly}>{name}, image unavailable</span>
                  </span>
                )}
              </Link>
              <figcaption className={styles.caption}>{settingsCaption({ device_type: s.deviceType, aperture: s.aperture, shutter: s.shutter, focal_mm: s.focalMm })}</figcaption>
            </figure>
          </li>
        )
      })}
    </ul>
  )
}

/** In place of the grid when `everyoneWall` throws; the rest of the page still renders. */
export function EveryoneError({ retryHref }: { retryHref: string }) {
  return (
    <p className={`${styles.empty} ${styles.gridState}`}>
      <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
      {EVERYONE_COPY.error}
      <Link href={retryHref}>{EVERYONE_COPY.retry}</Link>
    </p>
  )
}
