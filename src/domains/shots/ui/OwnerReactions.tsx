import { AlertCircle } from 'lucide-react'
import { useId } from 'react'
import { REACTION_COPY, type ReactionPrompt } from '../domain/reactions'
import styles from './shots-ui.module.css'

/** The owner's "Feedback on this shot" list: labels only, no counts or names; 'error' shows the load-failed line. Renders nothing when there is none. */
export function OwnerReactions({ feedback }: { feedback: ReactionPrompt[] | 'error' }) {
  const headingId = useId()
  const privacyId = useId()
  if (feedback !== 'error' && feedback.length === 0) return null
  return (
    <section aria-labelledby={headingId} aria-describedby={feedback === 'error' ? undefined : privacyId} className={styles.reactions}>
      <h2 id={headingId} className={styles.h2}>
        {REACTION_COPY.ownerHeading}
      </h2>
      {feedback === 'error' ? (
        <p className={styles.chipMessageLine}>
          <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
          {REACTION_COPY.ownerError}{' '}
          <a href="">{REACTION_COPY.retry}</a>
        </p>
      ) : (
        <>
          <ul role="list" className={styles.feedbackList}>
            {feedback.map((p) => (
              <li key={p.key}>{p.label}</li>
            ))}
          </ul>
          <p id={privacyId} className={styles.reactionHelp}>
            {REACTION_COPY.ownerPrivacy}
          </p>
        </>
      )}
    </section>
  )
}
