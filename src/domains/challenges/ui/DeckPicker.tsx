import { Fragment } from 'react'
import Link from 'next/link'
import { Settings2 } from 'lucide-react'
import { DECK_COPY, pickerEntries } from '../domain/deck-editor-model'
import type { SpinDeck } from '../domain/spin-decks'
import { SPIN_COPY } from '../domain/spin-model'
import styles from './spin.module.css'

/** The deck checkboxes (built-ins first, then own decks), the load-failed line and the Done / Manage decks footer. */
export function DeckPicker({
  decks,
  chosen,
  disabled,
  ownDecksFailed,
  onToggle,
  onDone,
}: {
  decks: readonly SpinDeck[]
  chosen: readonly string[]
  disabled: boolean
  ownDecksFailed?: boolean
  onToggle: (slug: string) => void
  onDone: () => void
}) {
  return (
    <>
      {(['prompt', 'modifier'] as const).map((kind) => (
        <fieldset key={kind} disabled={disabled}>
          <legend>{kind === 'prompt' ? SPIN_COPY.promptDecks : SPIN_COPY.twistDecks}</legend>
          <div className={styles.decks}>
            {pickerEntries(decks, kind).map((d, i, all) => (
              <Fragment key={d.slug}>
                {d.own && all[i - 1]?.own === false && <div className={styles.deckRule} aria-hidden="true" />}
                <label className={styles.deck}>
                  <input type="checkbox" checked={chosen.includes(d.slug)} disabled={d.disabled} aria-describedby={`deck-${d.slug}`} onChange={() => onToggle(d.slug)} />
                  <span>
                    <span className={styles.deckTitle}>{d.title}</span>
                    <span id={`deck-${d.slug}`} className={styles.deckSummary}>
                      {d.secondary}
                    </span>
                  </span>
                </label>
              </Fragment>
            ))}
          </div>
        </fieldset>
      ))}
      {ownDecksFailed && <p className={styles.reason}>{DECK_COPY.pickerLoadFailed}</p>}
      <div className={styles.pickerFoot}>
        <button type="button" className={`${styles.btn} ${styles.ghost} ${styles.pickerDone}`} onClick={onDone}>
          {SPIN_COPY.done}
        </button>
        <Link href="/spin/decks" className={styles.manage}>
          <Settings2 aria-hidden="true" size={16} strokeWidth={1.75} />
          {DECK_COPY.manageDecks}
        </Link>
      </div>
    </>
  )
}
