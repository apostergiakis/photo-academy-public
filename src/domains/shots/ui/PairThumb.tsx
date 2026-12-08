import { ImageOff } from 'lucide-react'
import styles from './shots-ui.module.css'

/** A pair thumb (4 : 3): the image named by `alt`, or the L6 missing tile; `words` shows "Image unavailable" (too small at 112 px). */
export function PairThumb({ alt, thumbUrl, words = false }: { alt: string; thumbUrl: string | null; words?: boolean }) {
  if (thumbUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
    return <img src={thumbUrl} alt={alt} loading="lazy" decoding="async" />
  }
  return (
    <span className={styles.missing}>
      <ImageOff aria-hidden="true" size={20} strokeWidth={1.75} />
      {words && <span aria-hidden="true">Image unavailable</span>}
      <span className={styles.srOnly}>{alt}, image unavailable</span>
    </span>
  )
}
