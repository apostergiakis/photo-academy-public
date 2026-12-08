import { ImageOff } from 'lucide-react'
import Link from 'next/link'
import styles from './shots-ui.module.css'

export const GONE_COPY = {
  title: 'This shot is no longer shared',
  line: 'It may have been made private, hidden after a report, or deleted.',
  learn: 'Go to Learn',
  boards: 'Go to Boards',
} as const

/** The page for a Shot the viewer cannot read; the same for an unshared, hidden, deleted or unknown id. `back` is a catalog wall, or null for Learn; `boards` (a valid board `from`) sends the link to Boards without naming one. */
export function ShotGone({ back, boards = false }: { back: { href: string; title: string } | null; boards?: boolean }) {
  return (
    <div className={styles.gone}>
      <ImageOff aria-hidden="true" size={32} strokeWidth={1.75} />
      <h1>{GONE_COPY.title}</h1>
      <p>{GONE_COPY.line}</p>
      <Link href={boards ? '/boards' : (back?.href ?? '/learn')} className={styles.tryLink}>
        {boards ? GONE_COPY.boards : back ? `Back to ${back.title}` : GONE_COPY.learn}
      </Link>
    </div>
  )
}
