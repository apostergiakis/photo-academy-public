import Link from 'next/link'
import { useId } from 'react'
import { pairsModel, PAIRS_COPY as COPY, type ShotPair } from '../domain/pairs'
import archive from './archive.module.css'
import { PairThumb } from './PairThumb'
import styles from './shots-ui.module.css'

export type PairsSectionProps = { pairs: ShotPair[]; total: number; failed?: boolean }

/** The My shots Pairs block (list, hint or failed line). ArchiveView owns the "All shots" heading that follows. */
export function PairsSection({ pairs, total, failed = false }: PairsSectionProps) {
  const titleId = useId()
  const model = pairsModel(pairs, total, failed)
  if (model.kind === 'hidden') return null
  if (model.kind === 'hint') return <p className={`${archive.none} ${archive.hint}`}>{model.text}</p>
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.h2}>
        {COPY.heading}
      </h2>
      {model.kind === 'failed' ? (
        <p className={archive.none}>{model.text}</p>
      ) : (
        <ul aria-label="Your pairs" className={archive.pairs}>
          {model.pairs.map((p) => (
            <li key={p.id} className={archive.pair}>
              {p.sides.map((s) => (
                <Link key={s.label} href={s.href} className={styles.thumb}>
                  <PairThumb alt={s.alt} thumbUrl={s.thumbUrl} words />
                  <span aria-hidden="true" className={archive.caption}>
                    {s.label} <span className={archive.captionDate}>{s.date}</span>
                  </span>
                </Link>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
