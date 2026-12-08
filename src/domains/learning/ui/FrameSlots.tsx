import Link from 'next/link'
import type { ReactNode } from 'react'
import { Camera, ImageOff } from 'lucide-react'
import styles from './learn.module.css'

type EmptySlot = { label: string; srLabel: string }
/** A shot in its frame: `src` is the signed thumb, null when signing failed (the slot stays a link). `badge` is rendered by the route after the link, never inside it. */
type FilledSlot = { href: string; id: string; src: string | null; name: string; badge?: ReactNode }

export type FrameSlot = EmptySlot | FilledSlot

/**
 * Frame slots: a decorative strip (`small`) or a labelled list (`large`) of empty slots and links to the learner's shots.
 * With `postHref`, the first empty large slot links to the upload sheet.
 */
export function FrameSlots({ size, slots, count, postHref }: { size: 'small'; slots?: never; count: number; postHref?: never } | { size: 'large'; slots: FrameSlot[]; count?: never; postHref?: string }) {
  if (size === 'small') {
    return (
      <div aria-hidden="true" className={styles.slotStrip}>
        {Array.from({ length: count }, (_, i) => (
          <span key={i} className={styles.slotSmall} />
        ))}
      </div>
    )
  }
  const addAt = postHref ? slots.findIndex((s) => !('href' in s)) : -1
  return (
    <ol aria-label="Shot frames" className={styles.slotsLarge}>
      {slots.map((s, i) =>
        'href' in s ? (
          <li key={s.id} className={`${styles.slotLarge} ${styles.slotFilled}`}>
            <Link href={s.href} id={s.id} className={s.src ? styles.slotLink : `${styles.slotLink} ${styles.slotMissing}`}>
              {s.src ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
                <img src={s.src} alt={s.name} loading="lazy" decoding="async" />
              ) : (
                <>
                  <ImageOff aria-hidden="true" size={20} strokeWidth={1.75} />
                  <span aria-hidden="true">Image unavailable</span>
                  <span className={styles.srOnly}>{s.name}, image unavailable</span>
                </>
              )}
            </Link>
            {s.badge}
          </li>
        ) : i === addAt && postHref ? (
          <li key={s.label}>
            <Link href={postHref} scroll={false} aria-label={`Add shot ${i + 1} of ${slots.length}`} className={`${styles.slotLarge} ${styles.slotAdd}`}>
              <Camera aria-hidden="true" size={20} strokeWidth={1.75} />
              Add shot
            </Link>
          </li>
        ) : (
          <li key={s.label} className={styles.slotLarge}>
            <Camera aria-hidden="true" size={20} strokeWidth={1.75} />
            <span aria-hidden="true">{s.label}</span>
            <span className={styles.srOnly}>{s.srLabel}</span>
          </li>
        ),
      )}
    </ol>
  )
}
