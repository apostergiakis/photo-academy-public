import { notFound } from 'next/navigation'
import { z } from 'zod'
import {
  boardActions, boardDetail, boardRoster, boardTargets, MembersPage, memberName, progressLabel, removeMemberAction,
  type MemberRow,
} from '@/domains/challenges'
import { currentUserId } from '@/domains/identity'
import { Breadcrumbs } from '@/domains/learning'
import { boardShotOwners } from '@/domains/shots'

type Props = { params: Promise<{ id: string }> }

export default async function Page({ params }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [board, userId] = await Promise.all([boardDetail(id), currentUserId()]) // null for an absent or foreign id (RLS)
  if (!board || !userId) notFound()
  const targets = await boardTargets(id, userId)
  if (!targets) notFound()
  // A failed Shots read only drops the "k of n" parts.
  const [members, owners] = await Promise.all([targets.mode ? targets.members : boardRoster(id), boardShotOwners(id).catch(() => null)])
  const { remove } = boardActions({ viewerId: userId, ownerId: board.ownerId, closed: board.closed, swapStarted: targets.swapStarted })
  const rows: MemberRow[] = [...members]
    .sort((a, b) => Date.parse(a.joinedAt) - Date.parse(b.joinedAt) || a.userId.localeCompare(b.userId))
    .map((m) => ({
      userId: m.userId,
      name: memberName(m.userId, userId, members),
      creator: m.userId === board.ownerId,
      progress: owners ? progressLabel(owners.filter((o) => o.ownerId === m.userId).length, board.shotsRequired) : null,
    }))
  return (
    <>
      {/* React 19 hoists this into <head>. */}
      <title>{`Members · ${board.name} · Photo Academy`}</title>
      <MembersPage
        boardId={id}
        breadcrumbs={<Breadcrumbs crumbs={[{ label: 'Boards', href: '/boards' }, { label: board.name, href: `/boards/${id}` }, { label: 'Members', href: null }]} />}
        rows={rows}
        canRemove={remove.show}
        blocked={remove.blocked}
        removeAction={removeMemberAction}
      />
    </>
  )
}
