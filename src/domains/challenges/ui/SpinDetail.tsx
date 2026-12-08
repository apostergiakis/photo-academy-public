import type { ReactNode } from 'react'
import Link from 'next/link'
import { BookOpen } from 'lucide-react'
import { SPIN_COPY } from '../domain/spin-model'
import { SpinTimer } from './SpinTimer'
import { SpinWhen } from './SpinWhen'
import styles from './spin.module.css'

/** The page of one saved Spin: prompt, twist, when, countdown, lesson link and the shots wall the route passes in. */
export function SpinDetail({
  spin,
  breadcrumbs,
  lessonHref,
  nowIso,
  wall,
}: {
  spin: { prompt_text: string; modifier_text: string | null; spun_at: string; timer_ends_at: string | null }
  breadcrumbs: ReactNode
  lessonHref: string | null
  nowIso: string
  /** The shots wall (shots context's `SpinWall`), composed by the route because challenges never imports shots. */
  wall?: ReactNode
}) {
  return (
    <div className={styles.page}>
      <div className={styles.crumbs}>{breadcrumbs}</div>
      <h1 className={styles.detailTitle}>{spin.prompt_text}</h1>
      {spin.modifier_text && (
        <p className={styles.twistLine}>
          <span>Twist:</span> {spin.modifier_text}
        </p>
      )}
      <p className={styles.meta}>
        <SpinWhen spunAt={spin.spun_at} timerEndsAt={spin.timer_ends_at} variant="detail" />
      </p>
      {spin.timer_ends_at && <SpinTimer endsAt={spin.timer_ends_at} initialNow={nowIso} announces className={styles.box} />}
      {lessonHref && (
        <p style={{ margin: 0 }}>
          <Link href={lessonHref} className={styles.lessonLink}>
            <BookOpen aria-hidden="true" size={18} strokeWidth={1.75} />
            {SPIN_COPY.lessonLink}
          </Link>
        </p>
      )}
      {wall}
    </div>
  )
}
