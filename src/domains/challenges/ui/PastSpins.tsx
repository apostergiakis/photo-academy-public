'use client'

import Link from 'next/link'
import { ChevronRight, ImageOff } from 'lucide-react'
import { pastSpinFrames, pastSpinName } from '../domain/past-spins'
import { SPIN_COPY } from '../domain/spin-model'
import { SpinWhen } from './SpinWhen'
import styles from './spin.module.css'

type Row = { id: string; prompt_text: string; modifier_text: string | null; spun_at: string; timer_ends_at: string | null }

/** Per spin id: the first two thumb URLs in posting order (null = unsigned) and the shot count. A spin id absent from the record has no shots. */
export type PastSpinThumbs = Record<string, { urls: readonly (string | null)[]; count: number }>

/** Recent Spins, newest first, as tappable rows; `spins` is null when the read failed. `thumbs` null means the thumbs read failed: no strip and no count. */
export function PastSpins({ spins, thumbs = null }: { spins: readonly Row[] | null; thumbs?: PastSpinThumbs | null }) {
  return (
    <section aria-labelledby="recent-spins" className={styles.recent}>
      <h2 id="recent-spins">{SPIN_COPY.recentSpins}</h2>
      {spins === null ? (
        <p className={styles.failed}>{SPIN_COPY.recentFailed}</p>
      ) : spins.length === 0 ? (
        <p className={styles.empty}>{SPIN_COPY.noSpins}</p>
      ) : (
        <ul className={styles.recentList}>
          {spins.map((s) => {
            const t = thumbs && (thumbs[s.id] ?? { urls: [], count: 0 }) // absent from a non-null record: no shots
            return (
            <li key={s.id} className={styles.row}>
              <div>
                <Link href={`/spin/${s.id}`} className={styles.rowLink} aria-label={t ? pastSpinName(s.prompt_text, t.count) : undefined}>
                  {s.prompt_text}
                </Link>
                {s.modifier_text && <p className={styles.cardTwist}>{s.modifier_text}</p>}
                <p className={styles.meta} style={{ fontSize: 13 }}>
                  <SpinWhen spunAt={s.spun_at} timerEndsAt={s.timer_ends_at} variant="row" />
                </p>
              </div>
              {t && (
                <div aria-hidden="true" className={styles.pastStrip}>
                  {pastSpinFrames(t.urls).map((f, i) =>
                    f.kind === 'photo' ? (
                      // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
                      <img key={i} src={f.url} alt="" loading="lazy" decoding="async" className={styles.stripFrame} />
                    ) : f.kind === 'missing' ? (
                      <span key={i} className={`${styles.stripFrame} ${styles.stripMissing}`}>
                        <ImageOff size={14} strokeWidth={1.75} />
                      </span>
                    ) : (
                      <span key={i} className={`${styles.stripFrame} ${styles.stripEmpty}`} />
                    ),
                  )}
                </div>
              )}
              <ChevronRight aria-hidden="true" size={20} strokeWidth={1.75} className={styles.chevron} />
            </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
