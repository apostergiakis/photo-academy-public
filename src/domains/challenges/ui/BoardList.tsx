import Link from 'next/link'
import { ChevronRight, Plus } from 'lucide-react'
import { BOARD_COPY } from '../domain/board-form-model'
import { BOARD_INVITE_COPY } from '../domain/board-invite-model'
import type { BoardInviteRowData, InviteCallResult } from '../domain/board-invite-model'
import { boardRowMeta } from '../domain/board-page-model'
import { BoardInvites } from './BoardInvites'
import { EndsLabel } from './EndsLabel'
import styles from './boards.module.css'

/** B6: what the list adds to a row: the Board's kind, Shots each, the viewer's target and board Shots. */
export type RowExtra = { mode: 'same' | 'separate' | 'grid'; required: number; targetText: string | null; mine: number }
type Row = { id: string; name: string; members: number; endsAt: string | null; closed: boolean }

/** The Boards page body: heading, New board, pending Board invites (F4), and the user's Boards as tappable rows (already ordered open first). */
export function BoardList({ boards, extras = null, invites = [], acceptInvite, declineInvite }: {
  boards: readonly Row[]
  /** Null (or a Board missing from it) keeps the B4 line: the progress read failed. */
  extras?: ReadonlyMap<string, RowExtra> | null
  invites?: readonly BoardInviteRowData[]
  acceptInvite?: (boardId: unknown) => Promise<InviteCallResult>
  declineInvite?: (boardId: unknown) => Promise<InviteCallResult>
}) {
  const c = BOARD_COPY.list
  const withInvites = invites.length > 0
  return (
    <section aria-labelledby="boards-title">
      <div className={styles.head}>
        <h1 id="boards-title" tabIndex={-1}>{c.heading}</h1>
        {boards.length === 0 && <p className={styles.lead}>{c.emptyLead}</p>}
        <Link href="/boards/new" className={`${styles.btn} ${styles.primary}`}>
          <Plus aria-hidden="true" size={18} strokeWidth={1.75} />
          {c.newBoard}
        </Link>
      </div>
      <BoardInvites invites={invites} accept={acceptInvite} decline={declineInvite} />
      {/* Only while Invites shows: the rows are not read as part of it in the heading outline. */}
      {withInvites && <h2 id="boards-list-heading" className={styles.listHeading}>{BOARD_INVITE_COPY.boardsHeading}</h2>}
      {boards.length > 0 && (
      <ul className={withInvites ? `${styles.list} ${styles.listUnderHeading}` : styles.list} aria-labelledby={withInvites ? 'boards-list-heading' : undefined}>
        {boards.map((b) => {
          const x = extras?.get(b.id)
          const meta = boardRowMeta({ members: b.members, endsAt: b.endsAt, closed: b.closed, targetText: x?.targetText ?? null, mine: x?.mine ?? null, required: x?.required ?? 0, mode: x?.mode ?? 'grid' })
          return (
          <li key={b.id} className={styles.row}>
            <div>
              <Link href={`/boards/${b.id}`} className={styles.rowLink}>
                {b.name}
              </Link>
              <p className={styles.meta}>
                {meta.members}
                {meta.ends?.kind === 'closed' ? ` · ${meta.ends.text}` : meta.ends && <> · <EndsLabel endsAt={meta.ends.endsAt} /></>}
                {meta.target && ` · ${meta.target}`}
                {meta.progress && ` · ${meta.progress}`}
              </p>
            </div>
            <ChevronRight aria-hidden="true" size={18} strokeWidth={1.75} className={styles.chevron} />
          </li>
          )
        })}
      </ul>
      )}
    </section>
  )
}
