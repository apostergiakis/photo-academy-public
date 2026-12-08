import type { ReactNode } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import type { assignmentPageModel } from '../domain/page-model'
import { DeviceNote } from './DeviceNote'
import { FrameSlots, type FrameSlot } from './FrameSlots'
import { Markdown } from './Markdown'
import styles from './learn.module.css'

type Model = NonNullable<ReturnType<typeof assignmentPageModel>>
/** The viewer's shots for this assignment: slots (filled, then empty), the "N of M" line, and an extras node shown after the body. */
export type AssignmentWall = { slots: FrameSlot[]; progressLabel: string; completed?: boolean; extras: ReactNode }

/** The assignment brief: objective, empty slots, progress, brief, rule, hard mode, self-check, covers, body. */
export function AssignmentBrief({ model, wall, postHref }: { model: Model; wall?: AssignmentWall; postHref?: string }) {
  return (
    <>
      <h1>{model.title}</h1>
      <p className={styles.objective}>{model.objective}</p>
      <FrameSlots size="large" slots={wall?.slots ?? model.slots} postHref={postHref} />
      <p className={styles.meta}>
        {wall?.progressLabel ?? model.progressLabel}
        {wall?.completed && (
          <>
            {' · '}
            <Check aria-hidden="true" size={14} strokeWidth={1.75} className={styles.inlineIcon} />
            Completed
          </>
        )}
      </p>
      <div className={styles.brief}>
        <p>{model.brief}</p>
        <p>
          <strong>Rule:</strong> {model.constraint}
        </p>
        {model.hardMode && (
          <p>
            <strong>Hard mode:</strong> {model.hardMode}
          </p>
        )}
      </div>
      {model.deviceNote && <DeviceNote text={model.deviceNote} />}
      <h2 id="self-check-heading" className={styles.h2}>
        Self-check
      </h2>
      <ol aria-labelledby="self-check-heading" className={styles.selfCheck}>
        {model.selfCheck.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ol>
      {model.covers.length > 0 && (
        <p className={styles.covers}>
          Covers:{' '}
          {model.covers.map((c, i) => (
            <span key={c.href}>
              {i > 0 && ', '}
              <Link href={c.href}>{c.title}</Link>
            </span>
          ))}
        </p>
      )}
      {model.body && (
        <div className={styles.prose}>
          <Markdown source={model.body} />
        </div>
      )}
      {wall?.extras}
    </>
  )
}
