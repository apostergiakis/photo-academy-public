import { EyeOff } from 'lucide-react'
import { SHARING_COPY, shareBadgeView, type SharingContext } from '../domain/sharing'
import { setShotShared } from '../server/sharing'
import { ShareBadgeForm } from './ShareBadgeForm'
import styles from './share.module.css'

export type ShareBadgeProps = { shotId: string; shared: boolean; hidden: boolean; context: SharingContext }

/** The share badge for an own thumbnail; render it as a sibling after the thumbnail link, never inside it. A hidden Shot gets a static pill (no control in E1). */
export function ShareBadge({ shotId, shared, hidden, context }: ShareBadgeProps) {
  if (hidden) {
    const view = shareBadgeView({ isShared: shared, isHidden: true })
    return (
      <span className={styles.badgeStatic}>
        <span className={styles.pill}>
          <EyeOff aria-hidden="true" size={14} strokeWidth={1.75} />
          <span className={styles.word}>{view.word}</span>
          <span className={styles.srOnly}>{`. ${SHARING_COPY.nameHidden}`}</span>
        </span>
      </span>
    )
  }
  return <ShareBadgeForm shotId={shotId} shared={shared} context={context} action={setShotShared} />
}
