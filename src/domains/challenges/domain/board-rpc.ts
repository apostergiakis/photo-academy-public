import type { BoardSettings, Snapshot } from './boards'

// Argument shapes of the boards RPCs (migration `boards`, B2). server/boards.ts pins them to the generated types;
// tests/db/board-rpcs.test.ts calls every RPC with them, so a renamed parameter fails both.

/** A Board code: 10 CSPRNG bytes as lowercase hex (DL-0045). */
export const BOARD_CODE = /^[0-9a-f]{20}$/

/** `create_board` arguments: the settings in the snake_case keys the RPC reads, and Bingo cells in grid order. */
export function toCreateBoardArgs(s: BoardSettings, cells: readonly Snapshot[] = []) {
  return {
    p_settings: {
      name: s.name,
      template: s.template,
      target_mode: s.targetMode,
      assign_mode: s.assignMode,
      shared_target_ref: s.sharedTarget?.ref ?? null,
      shared_target_text: s.sharedTarget?.text ?? null,
      extra_credit_ref: s.extraCredit?.ref ?? null,
      extra_credit_text: s.extraCredit?.text ?? null,
      deck_refs: s.deckRefs,
      pool_size: s.poolSize,
      grid_size: s.gridSize,
      shots_required: s.shotsRequired,
      timer_minutes: s.timerMinutes,
      ends_at: s.endsAt?.toISOString() ?? null,
    },
    p_cells: cells.map((c) => ({ ref: c.ref, text: c.text })),
  }
}

/** `join_board` and `join_board_preview` arguments. */
export const boardCodeArgs = (code: string) => ({ p_code: code })

/** `regenerate_board_code` and `close_board` arguments. */
export const boardIdArgs = (boardId: string) => ({ p_board_id: boardId })

/** `remove_board_member` arguments: the owner removes `userId`, or a member passes their own id to leave. */
export const removeBoardMemberArgs = (boardId: string, userId: string) => ({ p_board_id: boardId, p_user_id: userId })
