import type { Metadata } from 'next'
import { unstable_rethrow } from 'next/navigation'
import { acceptBoardInviteAction, BOARD_COPY, BoardList, boardRowExtras, declineBoardInviteAction, myBoardInvites, myBoards } from '@/domains/challenges'
import { currentUserId } from '@/domains/identity'

export const metadata: Metadata = { title: BOARD_COPY.list.title }

export default async function Page() {
  const [boards, userId, invites] = await Promise.all([
    myBoards(), // throws when the read fails: boards/error.tsx
    currentUserId(),
    // Pending Board invites; a failed read only leaves the Invites section out.
    myBoardInvites().catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('boards: invites failed', { message: e instanceof Error ? e.message : 'unknown' })
      return []
    }),
  ])
  // A failed progress read just keeps the B4 meta line.
  const extras = userId ? await boardRowExtras(userId).catch(() => null) : null
  return <BoardList boards={boards} extras={extras} invites={invites} acceptInvite={acceptBoardInviteAction} declineInvite={declineBoardInviteAction} />
}
