import Link from 'next/link'
import { Camera, Clock } from 'lucide-react'
import { shareOf, SPIN_WALL_COPY as COPY, type spinWallLayout } from '../domain/walls'
import { ShareBadge } from './ShareBadge'
import { ThumbLink } from './ThumbGrid'
import styles from './shots-ui.module.css'

/** The spin page's "Your shots" section (S5): the shots in posting order, Post shots, decorative frames; `layout` is null when the read failed. */
export function SpinWall({ spinId, layout }: { spinId: string; layout: ReturnType<typeof spinWallLayout> | null }) {
  const frames = layout?.frames ?? [{ kind: 'post' as const }]
  const wallHref = `/spin/${spinId}`
  return (
    <section aria-labelledby="spin-shots">
      <h2 id="spin-shots" className={styles.h2}>
        {COPY.heading}
      </h2>
      {layout?.anyOutside && <p className={styles.spinNote}>{COPY.outsideNote}</p>}
      <ul aria-label={COPY.listName} className={styles.spinGrid}>
        {frames.map((f, i) =>
          f.kind === 'shot' ? (
            <li key={f.id}>
              <div className={styles.spinFrame}>
                <ThumbLink item={{ id: f.id, thumbUrl: f.thumbUrl, name: f.name }} wallHref={wallHref} />
                <ShareBadge shotId={f.id} {...shareOf(f.shot)} context="other" />
              </div>
              {f.outside && (
                <p className={styles.spinCaption}>
                  <Clock aria-hidden="true" size={14} strokeWidth={1.75} />
                  {COPY.outside}
                </p>
              )}
            </li>
          ) : f.kind === 'post' ? (
            <li key="post">
              <Link href="?post" scroll={false} aria-label={COPY.postName} className={styles.postFrame}>
                <Camera aria-hidden="true" size={20} strokeWidth={1.75} />
                {COPY.post}
              </Link>
            </li>
          ) : (
            <li key={`empty-${i}`} aria-hidden="true" className={styles.emptyFrame} />
          ),
        )}
      </ul>
      {layout === null ? (
        <p className={styles.spinLine}>{COPY.failed}</p>
      ) : (
        layout.frames.every((f) => f.kind !== 'shot') && <p className={styles.spinLine}>{COPY.empty}</p>
      )}
    </section>
  )
}
