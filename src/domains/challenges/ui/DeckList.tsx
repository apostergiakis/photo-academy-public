import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { atDeckLimit, DECK_COPY, deckErrorMessage } from '../domain/deck-editor-model'
import type { SpinDeck } from '../domain/spin-decks'
import { CopyDeckButton, DeletedStatus, NewDeckForm } from './DeckListParts'
import styles from './decks.module.css'

export type DeckListProps = {
  /** The learner's own decks (oldest first), or null when `ownDecks()` threw. */
  own: readonly SpinDeck[] | null
  builtins: readonly SpinDeck[]
  /** True after a delete (`?deleted=1`): shows the focusable status line. */
  deleted?: boolean
}

const CAP_ID = 'deck-cap'

/** The two sections of `/spin/decks` (server component); the page owns breadcrumbs and the h1. */
export function DeckList({ own, builtins, deleted }: DeckListProps) {
  const capped = own !== null && atDeckLimit(own.length)
  const capId = capped ? CAP_ID : undefined
  return (
    <>
      {deleted && <DeletedStatus />}
      <section aria-labelledby="own-decks-h" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="own-decks-h">{DECK_COPY.ownSection}</h2>
          {own !== null && <NewDeckForm capId={capId} />}
        </div>
        {capped && (
          <p id={CAP_ID} className={styles.line}>
            {deckErrorMessage('limit_reached', 'deck', 'prompt')}
          </p>
        )}
        {own === null && <p className={styles.line}>{DECK_COPY.ownFailed}</p>}
        {own?.length === 0 && <p className={styles.line}>{DECK_COPY.emptyOwn}</p>}
        {own !== null && own.length > 0 && (
          <ul className={styles.list}>
            {own.map((d) => (
              <li key={d.slug}>
                <Link href={`/spin/decks/${d.slug}`} className={styles.rowLink}>
                  <span className={styles.rowText}>
                    <span className={styles.rowTitle}>{d.title}</span>
                    <span className={styles.rowMeta}>{DECK_COPY.deckMeta(d.kind, d.prompts.length)}</span>
                  </span>
                  <ChevronRight aria-hidden="true" size={18} strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="builtin-decks-h" className={styles.section}>
        <h2 id="builtin-decks-h">{DECK_COPY.builtinSection}</h2>
        <p className={styles.lead}>{DECK_COPY.builtinLead}</p>
        <ul className={styles.list}>
          {builtins.map((d) => (
            <li key={d.slug}>
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>{d.title}</span>
                <span className={styles.rowMeta}>{d.summary}</span>
                <span className={styles.rowMeta}>{DECK_COPY.deckMeta(d.kind, d.prompts.length)}</span>
              </span>
              <CopyDeckButton slug={d.slug} title={d.title} capId={capId} />
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
