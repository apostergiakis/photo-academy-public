import type { ReactNode } from 'react'
import Link from 'next/link'
import { Camera, Link as LinkIcon } from 'lucide-react'
import { BOARD_COPY, boardMeta, type BoardMetaKind } from '../domain/board-form-model'
import { BOARD_PAGE_COPY as C, boardActions } from '../domain/board-page-model'
import { promptSize } from '../domain/spin-model'
import { BoardOptions } from './BoardOptions'
import { EndsLabel } from './EndsLabel'
import { SpinTimer } from './SpinTimer'
import styles from './boards.module.css'

type Board = {
  id: string
  ownerId: string
  name: string
  sharedTargetText: string | null
  extraCreditText: string | null
  shotsRequired: number
  endsAt: string | null
  members: number
  closed: boolean
  /** Photo Bingo's card size; null or absent for every other Board. */
  gridSize?: number | null
}
type Result = { ok: true } | { ok: false; error: string }

/**
 * The Board page header (design spec B6 §2.2): name, meta, status, the countdown while a timer runs, Invite, Post shot and the
 * Options panel, then the shared target and `children` (the member cards). Which controls show comes from `boardActions`.
 */
export function BoardHeader({ board, viewerId, kind, swapStarted, timerEndsAt, initialNow, breadcrumbs, closeAction, leaveAction, mute, children }: {
  board: Board
  viewerId: string
  kind: BoardMetaKind
  swapStarted: boolean
  /** ISO instant the timer ends, or null (no timer). */
  timerEndsAt: string | null
  /** The server's clock, so the countdown's first client render matches. */
  initialNow: string
  breadcrumbs: ReactNode
  closeAction: (boardId: string) => Promise<Result>
  leaveAction: (boardId: string) => Promise<Result>
  /** The Mute notifications row, composed by the page (challenges never imports identity ui). Not shown on a closed Board. */
  mute?: ReactNode
  children?: ReactNode
}) {
  const actions = boardActions({ viewerId, ownerId: board.ownerId, closed: board.closed, swapStarted, grid: kind === 'bingo' })
  const status = board.closed ? BOARD_COPY.list.closed : board.endsAt ? <EndsLabel endsAt={board.endsAt} /> : null
  return (
    <div className={styles.page}>
      {breadcrumbs}
      <div className={styles.boardHead}>
        <div>
          <h1>{board.name}</h1>
          <p className={styles.meta}>{boardMeta(board.members, board.shotsRequired, kind, board.gridSize ?? undefined)}</p>
          <p id="board-status" tabIndex={-1} className={styles.status} hidden={status === null}>
            {status}
          </p>
          {board.closed && <p className={styles.closedNote}>{C.closedNote}</p>}
        </div>
        <div className={styles.headActions}>
          {!board.closed && timerEndsAt && (
            <div className={styles.countdownRow}>
              <SpinTimer
                endsAt={timerEndsAt}
                initialNow={initialNow}
                announces
                className={styles.countdown}
                endedNote={<p className={styles.timeUp}>{C.timeUpLine}</p>}
              />
            </div>
          )}
          {actions.invite && (
            <Link id="board-invite" href={`/boards/${board.id}?invite`} scroll={false} className={`${styles.btn} ${styles.ghost}`}>
              <LinkIcon aria-hidden="true" size={18} strokeWidth={1.75} />
              {BOARD_COPY.board.invite}
            </Link>
          )}
          {actions.postShot && (
            <Link href="?post" scroll={false} aria-label={`Post shot to ${board.name}`} className={`${styles.btn} ${styles.primary} ${styles.postShot}`}>
              <Camera aria-hidden="true" size={18} strokeWidth={1.75} />
              Post shot
            </Link>
          )}
          <BoardOptions boardId={board.id} boardName={board.name} closed={board.closed} actions={actions} closeAction={closeAction} leaveAction={leaveAction} mute={board.closed ? null : mute} />
        </div>
      </div>
      {board.sharedTargetText && (
        <p className={`${styles.target} ${styles[`size_${promptSize(board.sharedTargetText)}`]}`}>
          <span className={styles.srOnly}>{BOARD_COPY.board.targetPrefix} </span>
          {board.sharedTargetText}
        </p>
      )}
      {board.extraCreditText && (
        <p className={styles.extraCredit}>
          <span className={styles.extraCreditLabel}>{C.extraCreditLabel}</span> {board.extraCreditText}
        </p>
      )}
      {children}
    </div>
  )
}
