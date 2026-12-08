import Link from 'next/link'
import { SELF_CRITIQUE_COPY, SELF_CRITIQUE_ID } from '../domain/self-critique'
import { shotHref } from '../domain/walls'
import styles from './upload-sheet.module.css'

/** "Add a note" link on an upload sheet Posted row: the shot's lightbox with the self-critique field focused. */
export function PostedNoteLink({ shotId, pathname, position }: { shotId: string | undefined; pathname: string; position: number }) {
  if (!shotId) return null
  return (
    <Link href={`${shotHref(shotId, pathname)}#${SELF_CRITIQUE_ID}`} className={styles.noteLink} aria-label={SELF_CRITIQUE_COPY.addNoteName(position)}>
      {SELF_CRITIQUE_COPY.addNote}
    </Link>
  )
}
