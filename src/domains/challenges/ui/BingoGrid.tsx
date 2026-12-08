import Link from 'next/link'
import { AlertCircle, Check, ImageOff, Plus } from 'lucide-react'
import { BINGO_COPY, type BingoCard, type CardCell } from '../domain/bingo-grid-model'
import { BOARD_PAGE_COPY } from '../domain/board-page-model'
import { BingoCardHead } from './BingoCardHead'
import styles from './boards.module.css'

export type BingoGridProps = {
  /** 'own': the whole card section (`id="card"`, h2, headline, summary, help, the card, status region). 'small': a read-only card on the wall. */
  variant: 'own' | 'small'
  boardId: string
  card: BingoCard
  /** The small card's name ("Anna's card", "Your card on the wall"); ignored by 'own'. */
  label?: string
  /** The Shots read failed: no headline or summary, the marks alert and a Try again link (own only). */
  marksFailed?: boolean
}

// eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
const photo = (url: string) => <img src={url} alt="" loading="lazy" decoding="async" />

/** The Prompt is the visible text of an empty cell; the state word after it is read, not seen (WCAG 2.5.3: the visible label starts the name). */
function OwnCell({ cell }: { cell: CardCell }) {
  if (cell.state === 'marked') {
    const inner = (
      <>
        {cell.thumbUrl ? photo(cell.thumbUrl) : <ImageOff aria-hidden="true" size={16} strokeWidth={1.75} />}
        <span aria-hidden="true" className={styles.badge}>
          <Check aria-hidden="true" size={14} strokeWidth={2} />
        </span>
        <span className={styles.srOnly}>{cell.name}</span>
      </>
    )
    const cls = `${styles.cell} ${styles.cellMarked} ${cell.thumbUrl ? '' : styles.cellMissing}`
    // A marked cell stays a link on a closed Board too: it opens its Shot.
    return cell.href ? (
      <Link href={cell.href} id={`card-${cell.shotId}`} className={`${cls} ${styles.cellLink}`}>{inner}</Link>
    ) : (
      <div className={cls}>{inner}</div>
    )
  }
  const suffix = cell.href ? BINGO_COPY.postSuffix : BINGO_COPY.notMarkedSuffix
  const inner = (
    <>
      <span>{cell.text}</span>
      {cell.href && <Plus aria-hidden="true" size={16} strokeWidth={1.75} className={styles.cellPlus} />}
      <span className={styles.srOnly}>{suffix}</span>
    </>
  )
  return cell.href ? (
    <Link href={cell.href} scroll={false} className={`${styles.cell} ${styles.cellLink}`}>{inner}</Link>
  ) : (
    <div className={styles.cell}>{inner}</div>
  )
}

/** A member's card as a picture of progress: filled cells show the photo, the rest are dashed; the name of each is in text. */
function SmallCell({ cell }: { cell: CardCell }) {
  return (
    <li className={cell.state === 'marked' ? styles.miniMarked : undefined}>
      {cell.thumbUrl && photo(cell.thumbUrl)}
      {/* Never "post a shot", even on the viewer's own card: this one is a picture, not a control. */}
      <span className={styles.srOnly}>{cell.text + (cell.state === 'marked' ? BINGO_COPY.markedSuffix : BINGO_COPY.notMarkedSuffix)}</span>
    </li>
  )
}

/**
 * A Photo Bingo card from a `bingoCard` result (design spec B7). 'own' is the viewer's card section: every cell is a link in row
 * order (post for an empty one, the Shot for a marked one) and a client child announces new marks. 'small' is another member's
 * card on the wall: no links, only names in text.
 */
export function BingoGrid({ variant, boardId, card, label, marksFailed = false }: BingoGridProps) {
  const size = card.size === 5 ? 5 : 3
  if (variant === 'small') {
    return (
      <ol aria-label={label} className={`${styles.mini} ${size === 5 ? styles.mini5 : styles.mini3}`}>
        {card.cells.map((c) => (
          <SmallCell key={c.id} cell={c} />
        ))}
      </ol>
    )
  }
  return (
    <section id="card" aria-labelledby="card-heading" className={styles.bingo}>
      <h2 id="card-heading" tabIndex={-1}>{BINGO_COPY.heading}</h2>
      <BingoCardHead card={card} marksFailed={marksFailed} />
      <div role="region" aria-label={BINGO_COPY.scrollerLabel} tabIndex={0} className={styles.cardScroll}>
        {/* Keys are the cell ids, so a focused cell survives the refresh that marks it. */}
        <ol aria-label={card.label} className={`${styles.cells} ${size === 5 ? styles.cells5 : styles.cells3}`}>
          {card.cells.map((c) => (
            <li key={c.id}>
              <OwnCell cell={c} />
            </li>
          ))}
        </ol>
      </div>
      {marksFailed && (
        <p className={styles.wallState}>
          <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
          {BINGO_COPY.marksFailed}
          <Link href={`/boards/${boardId}#card`}>{BOARD_PAGE_COPY.tryAgain}</Link>
        </p>
      )}
    </section>
  )
}
