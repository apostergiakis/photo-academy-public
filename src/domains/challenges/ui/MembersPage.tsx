import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { BOARD_PAGE_COPY as C } from '../domain/board-page-model'
import { MemberList, type MemberRow } from './MemberList'
import styles from './boards.module.css'

type Props = {
  boardId: string
  breadcrumbs: ReactNode
  rows: readonly MemberRow[]
  canRemove: boolean
  /** The swap block reason, or null. */
  blocked: string | null
  removeAction: (input: { boardId: string; userId: string }) => Promise<{ ok: true } | { ok: false; error: string }>
}

/** `/boards/[id]/members` (design spec B6 §2.6): heading, count, the swap block line and the member list. */
export function MembersPage({ boardId, breadcrumbs, rows, canRemove, blocked, removeAction }: Props) {
  return (
    <div className={`${styles.page} ${styles.membersPage}`}>
      {breadcrumbs}
      <h1 id="members-title" tabIndex={-1}>
        {C.membersH1}
      </h1>
      <p className={styles.countLine}>{rows.length === 1 ? '1 member' : `${rows.length} members`}</p>
      {blocked && (
        <p id="remove-blocked" className={styles.swapBlock}>
          <Lock aria-hidden="true" size={16} strokeWidth={1.75} />
          {blocked}
        </p>
      )}
      <MemberList boardId={boardId} rows={rows} canRemove={canRemove} blocked={blocked} removeAction={removeAction} />
    </div>
  )
}
