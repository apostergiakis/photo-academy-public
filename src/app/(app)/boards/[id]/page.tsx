import { notFound, unstable_rethrow } from 'next/navigation'
import { z } from 'zod'
import {
  BingoGrid, bingoCard, BoardHeader, boardCells, boardDetail, boardInvitableFriends, boardInviteCode, boardPool, boardRoster, boardTargets, boardTimerEnd, BoardWall, closeBoardAction,
  cancelBoardInviteAction, drawTargetAction, InviteSheet, inviteToBoardAction, leaveBoardAction, MemberTargets, parseBoardView, regenerateBoardCodeAction, setTargetAction,
  startSwapAction,
} from '@/domains/challenges'
import { BoardMuteSwitch, boardMuted, currentUserId, setBoardMuted } from '@/domains/identity'
import { Breadcrumbs } from '@/domains/learning'
import { boardShotOwners, boardWall } from '@/domains/shots'

// A failed friends read only leaves the sheet's list out (the link still works).
const friendsFailed = (e: unknown) => {
  unstable_rethrow(e)
  console.error('board: invitable friends failed', { message: e instanceof Error ? e.message : 'unknown' })
  return null
}

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [board, userId, query] = await Promise.all([boardDetail(id), currentUserId(), searchParams]) // null for an absent or foreign id (RLS)
  if (!board || !userId) notFound()
  const [targets, timerEndsAt] = await Promise.all([boardTargets(id, userId), boardTimerEnd(id).catch(() => null)]) // a failed timer read just shows no countdown
  if (!targets) notFound()
  // Mute is for open Boards only (a closed Board gets no new shots). A failed read shows the switch in its load-error state.
  const muted = board.closed ? undefined : await boardMuted(id).catch(() => null)
  const isOwner = userId === board.ownerId
  const gridSize = board.targetMode === 'grid' ? board.gridSize : null
  // Joining closes once a Blind Swap starts, so the invite goes with it.
  const canInvite = isOwner && !board.closed && !targets.swapStarted
  // The creator's editor picks from the Board's built-in Prompts (creator mode only).
  const pool = targets.mode === 'creator' && isOwner && !board.closed ? await boardPool(id) : []
  // The code is read only when the sheet is asked for, and only the creator's client can read it (board_codes RLS).
  // The sheet's friends are read with it; a failed read gives null (the sheet says so, and the link still works).
  const [code, friends] = canInvite && 'invite' in query ? await Promise.all([boardInviteCode(id), boardInvitableFriends(id).catch(friendsFailed)]) : [null, null]
  // A Board with one shared target has no per-member read yet; the wall and cards still need names. A failed wall read leaves the page up.
  const [members, wall, cells] = await Promise.all([
    targets.mode ? targets.members : boardRoster(id),
    Promise.all([boardShotOwners(id), boardWall(id, 'members')]).then(([owners, shots]) => ({ owners, shots }), () => null),
    gridSize ? boardCells(id) : [], // a failed or short read throws: the card is the page, so the route's error page shows
  ])
  if (gridSize && cells.length !== gridSize ** 2) throw new Error('boardCells returned the wrong number of cells')
  const thumbs = new Map(wall?.shots.map((s) => [s.id, s.thumbUrl]))
  const byMember: Record<string, (string | null)[]> = {}
  for (const o of wall?.owners ?? []) (byMember[o.ownerId] ??= []).push(thumbs.get(o.id) ?? null)
  return (
    <>
      {/* React 19 hoists this into <head>. */}
      <title>{`${board.name} · Photo Academy`}</title>
      <BoardHeader
        board={board}
        viewerId={userId}
        kind={gridSize ? 'bingo' : targets.kind}
        swapStarted={targets.swapStarted}
        timerEndsAt={timerEndsAt}
        initialNow={new Date().toISOString()}
        closeAction={closeBoardAction}
        leaveAction={leaveBoardAction}
        mute={muted === undefined ? null : <BoardMuteSwitch boardId={board.id} muted={muted} action={setBoardMuted} />}
        breadcrumbs={<Breadcrumbs crumbs={[{ label: 'Boards', href: '/boards' }, { label: board.name, href: null }]} />}
      >
        {gridSize ? (
          <BingoGrid
            variant="own"
            boardId={board.id}
            marksFailed={wall === null}
            card={bingoCard({
              boardId: board.id, size: gridSize, cells, shots: wall?.owners ?? [], memberId: userId, viewerId: userId, closed: board.closed, thumbs,
            })}
          />
        ) : (
        <MemberTargets
          boardId={board.id}
          mode={targets.mode}
          viewerId={userId}
          ownerId={board.ownerId}
          members={members}
          swapStarted={targets.swapStarted}
          swapMemberId={targets.swapMemberId}
          closed={board.closed}
          pool={pool}
          progress={{ required: board.shotsRequired, shots: wall ? byMember : null }}
          actions={{ draw: drawTargetAction, set: setTargetAction, start: startSwapAction }}
        />
        )}
        <BoardWall
          boardId={board.id}
          view={parseBoardView(query.view)}
          closed={board.closed}
          mode={gridSize ? 'grid' : targets.mode ? 'separate' : 'same'}
          grid={gridSize ? { size: gridSize, cells } : undefined}
          viewerId={userId}
          required={board.shotsRequired}
          members={members}
          wall={wall}
        />
      </BoardHeader>
      {code && <InviteSheet boardId={board.id} code={code} regenerate={regenerateBoardCodeAction} friends={friends} invite={inviteToBoardAction} cancelInvite={cancelBoardInviteAction} confirmFirst={query.invite === 'regenerate'} />}
    </>
  )
}
