import { ImageOff } from 'lucide-react'
import styles from './progress.module.css'

/** One frame slot: null is empty, `src` null is a shot whose thumb could not be signed. */
export type Thumb = { src: string | null } | null

/** Decorative strip of frame slots (the card's meta line carries the count in words); shows at most `max`. */
export function ThumbStrip({ slots, small = false, max }: { slots: Thumb[]; small?: boolean; max?: number }) {
  return (
    <div aria-hidden="true" className={styles.thumbs}>
      {slots.slice(0, max).map((t, i) => (
        <span
          key={i}
          data-slot={t ? 'filled' : 'empty'}
          className={[styles.thumb, small && styles.thumbSmall, !t && styles.thumbEmpty, t && !t.src && styles.thumbMissing].filter(Boolean).join(' ')}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image */}
          {t?.src ? <img src={t.src} alt="" loading="lazy" decoding="async" /> : t ? <ImageOff size={14} strokeWidth={1.75} /> : null}
        </span>
      ))}
    </div>
  )
}
