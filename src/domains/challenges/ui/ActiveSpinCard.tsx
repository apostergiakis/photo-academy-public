import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { SPIN_COPY } from '../domain/spin-model'
import { SpinTimer } from './SpinTimer'
import styles from './spin.module.css'

/** The newest running timed Spin, pinned above the reel with its live countdown and a way back in. */
export function ActiveSpinCard({
  spin,
  nowIso,
}: {
  spin: { id: string; prompt_text: string; modifier_text: string | null; timer_ends_at: string }
  nowIso: string
}) {
  return (
    <section aria-label={SPIN_COPY.activeSpin} className={styles.card}>
      <h2 className={styles.cardPrompt}>{spin.prompt_text}</h2>
      {spin.modifier_text && <p className={styles.cardTwist}>{spin.modifier_text}</p>}
      <div className={styles.cardRow}>
        <SpinTimer endsAt={spin.timer_ends_at} initialNow={nowIso} announces={false} />
        <Link href={`/spin/${spin.id}`} className={`${styles.btn} ${styles.ghost} ${styles.resume}`}>
          {SPIN_COPY.resume}
          <ChevronRight aria-hidden="true" size={18} strokeWidth={1.75} />
        </Link>
      </div>
    </section>
  )
}
