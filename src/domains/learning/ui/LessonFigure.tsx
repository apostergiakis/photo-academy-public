import type { Figure } from '../domain/content'
import styles from './learn.module.css'

// Source site and licence name come from the licence (ADR 0023 ties each licence to one site), never from content.
const LICENCE = {
  unsplash: { site: 'Unsplash', name: 'Unsplash License' },
  pexels: { site: 'Pexels', name: 'Pexels License' },
  cc0: { site: 'Wikimedia Commons', name: 'CC0 1.0' },
  pdm: { site: 'Wikimedia Commons', name: 'Public Domain Mark 1.0' },
  'cc-by-4.0': { site: 'Wikimedia Commons', name: 'CC BY 4.0' },
} as const

/** A credit URL becomes a link only when it is https; anything else shows as plain text. */
function CreditPart({ text, href }: { text: string; href: string | undefined }) {
  return href?.startsWith('https://') ? (
    <a href={href} rel="noopener noreferrer">
      {text}
    </a>
  ) : (
    text
  )
}

/** The licence-derived credit line under a photo or diagram. */
export function Credit({ figure }: { figure: Figure }) {
  const { credit } = figure
  const label = figure.src.endsWith('.svg') ? 'Diagram' : 'Photo'
  if (credit.licence === 'original') {
    return (
      <p className={styles.figCredit}>
        {label}: original, {label === 'Photo' ? 'taken' : 'made'} for this lesson
      </p>
    )
  }
  const { site, name } = LICENCE[credit.licence]
  const parts = [
    credit.author ? <CreditPart key="author" text={credit.author} href={credit.author_url} /> : null,
    <CreditPart key="site" text={site} href={credit.source_url} />,
    <CreditPart key="licence" text={name} href={credit.licence_url} />,
    credit.modified === 'cropped' ? 'cropped' : null,
  ].filter((p) => p !== null)
  return (
    <p className={styles.figCredit}>
      {label}:{' '}
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 && ', '}
          {part}
        </span>
      ))}
    </p>
  )
}

/** One lesson figure: image with reserved size, caption and credit line. Plain `<img>`, never next/image (no third-party fetch). */
export function LessonFigure({ figure, alt }: { figure: Figure; alt: string }) {
  const portrait = figure.height > figure.width
  return (
    <figure className={portrait ? `${styles.figure} ${styles.figurePortrait}` : styles.figure}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local file, size known from the figures entry */}
      <img src={figure.src} width={figure.width} height={figure.height} alt={alt} loading="lazy" decoding="async" />
      <figcaption>
        <p className={styles.figCaption}>{figure.caption}</p>
        <Credit figure={figure} />
      </figcaption>
    </figure>
  )
}
