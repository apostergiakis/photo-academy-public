import Link from 'next/link'
import { AlertCircle } from 'lucide-react'
import { shareOf, shotDate, ThumbGrid, type WallItem, type WallShot } from '@/domains/shots'
import type { BingoSize } from '../domain/boards'
import { bingoCard, bingoGroupLine } from '../domain/bingo-grid-model'
import { memberName, orderCards } from '../domain/member-targets-model'
import { BOARD_PAGE_COPY as C, boardShotHref, wallGroups, type BoardView, type WallMember } from '../domain/board-page-model'
import { BingoGrid } from './BingoGrid'
import styles from './boards.module.css'

type Props = {
  boardId: string
  view: BoardView
  closed: boolean
  mode: 'same' | 'separate' | 'grid'
  /** Photo Bingo: the card size and prompts; each member's small card is built from their own Shots (`mode` 'grid' only). */
  grid?: { size: BingoSize; cells: readonly { id: string; position: number; text: string }[] }
  viewerId: string
  required: number
  members: readonly WallMember[]
  /** Who posted each Shot, in posting order, and their thumbs (boardWall); null = either read failed. */
  wall: { owners: readonly { id: string; ownerId: string; /** Photo Bingo: the cell its link marks; absent on a Board with no card. */ cellId?: string | null }[]; shots: readonly WallShot[] } | null
}

/**
 * The Board's wall (design spec B6 §2.5, §3.2): help line, the Members / My shots tab links, then every member's Shots (grouped
 * by target when targets are separate, a small card when it is Photo Bingo) or only the viewer's. Each thumb links to the lightbox with `from=board:<id>`.
 */
export function BoardWall({ boardId, view, closed, mode, grid, viewerId, required, members, wall }: Props) {
  const own = wall?.owners.filter((o) => o.ownerId === viewerId).length
  const tabs = [
    { key: 'members' as const, label: wall ? `Members · ${wall.owners.length}` : C.members },
    { key: 'mine' as const, label: own === undefined ? 'My shots' : `My shots · ${own}` },
  ]
  return (
    <section id="wall" aria-labelledby="wall-heading" className={styles.wall}>
      <h2 id="wall-heading">{C.wallHeading}</h2>
      <p className={styles.wallHelp}>{C.wallHelp}</p>
      <nav aria-label={C.tabsLabel}>
        <ul className={styles.tabList}>
          {tabs.map((t) => (
            <li key={t.key}>
              <Link href={`?view=${t.key}#wall`} aria-current={view === t.key ? 'page' : undefined} className={styles.tab}>
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {wall ? <Shots {...{ boardId, view, closed, mode, grid, viewerId, required, members, wall }} /> : (
        <p className={styles.wallState}>
          <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
          {C.wallFailed}
          <Link href={`/boards/${boardId}?view=${view}#wall`}>{C.tryAgain}</Link>
        </p>
      )}
    </section>
  )
}

function Shots({ boardId, view, closed, mode, grid, viewerId, required, members, wall }: Omit<Props, 'wall'> & { wall: NonNullable<Props['wall']> }) {
  const thumbs = new Map(wall.shots.map((s) => [s.id, s]))
  const ownerOf = new Map(wall.owners.map((o) => [o.id, o.ownerId]))
  const item = (id: string, caption?: string): WallItem => {
    const shot = thumbs.get(id)
    const mine = ownerOf.get(id) === viewerId
    const date = shot ? shotDate(shot) : ''
    const name = mine ? `Your shot, ${date}` : `Shot by ${memberName(ownerOf.get(id) ?? '', viewerId, members)}, ${date}`
    return {
      id,
      thumbUrl: shot?.thumbUrl ?? null,
      name,
      href: boardShotHref({ shotId: id, boardId, view }),
      ...(shot && mine ? { share: shareOf(shot) } : {}),
      ...(caption !== undefined ? { caption } : {}),
    }
  }
  const empty = (text: string, postLabel: string) => (
    <p className={styles.wallState}>
      {text}
      {!closed && <Link href="?post" scroll={false}>{postLabel}</Link>}
    </p>
  )

  if (view === 'mine') {
    const mine = wall.owners.filter((o) => o.ownerId === viewerId)
    if (mine.length === 0 && mode === 'grid') {
      // Posting starts from a Prompt on the card, so the way out of an empty wall is the card, not the sheet.
      return (
        <p className={styles.wallState}>
          {closed ? C.mineEmptyClosed : C.mineEmptyBingo}
          {!closed && <Link href="#card">{C.goToCard}</Link>}
        </p>
      )
    }
    if (mine.length === 0) return empty(closed ? C.mineEmptyClosed : C.mineEmpty, C.postYourFirst)
    return <ThumbGrid items={mine.map((o) => item(o.id))} wallHref="" columns={4} label={C.listMine} shareContext="other" />
  }
  if (mode === 'grid' && grid) {
    const thumbUrls = new Map(wall.shots.map((s) => [s.id, s.thumbUrl]))
    return (
      <>
        {orderCards(members, viewerId).map((m) => {
          const name = memberName(m.userId, viewerId, members)
          const card = bingoCard({ boardId, size: grid.size, cells: grid.cells, shots: wall.owners.map((o) => ({ ...o, cellId: o.cellId ?? null })), memberId: m.userId, viewerId, closed, thumbs: thumbUrls })
          const shots = wall.owners.filter((o) => o.ownerId === m.userId)
          return (
            <div key={m.userId} className={styles.group}>
              <h3>{name}</h3>
              <p className={styles.groupLine}>{bingoGroupLine(card)}</p>
              <div className={styles.groupBody}>
                <BingoGrid variant="small" boardId={boardId} card={card} label={m.userId === viewerId ? C.yourCardOnWall : C.memberCard(name)} />
                {shots.length === 0 ? (
                  <p className={styles.wallState}>{C.groupEmpty}</p>
                ) : (
                  <ThumbGrid items={shots.map((o) => item(o.id))} wallHref="" columns={4} label={m.userId === viewerId ? C.yourShots : C.shotsBy(name)} shareContext="other" />
                )}
              </div>
            </div>
          )
        })}
      </>
    )
  }
  if (wall.owners.length === 0) return empty(closed ? C.membersEmptyClosed : C.membersEmpty, C.postFirst)
  const layout = wallGroups({ mode: mode === 'grid' ? 'same' : mode, members, shots: wall.owners.map((o) => ({ id: o.id, ownerId: o.ownerId })), viewerId, required })
  if (layout.kind === 'flat') {
    return <ThumbGrid items={layout.items.map((i) => item(i.shotId, i.caption))} wallHref="" columns={4} label={C.listMembers} shareContext="other" />
  }
  return (
    <>
      {layout.groups.map((g) => (
        <div key={g.memberId} className={styles.group}>
          <h3>{g.heading}</h3>
          <p className={styles.groupLine}>{g.line}</p>
          {g.shotIds.length === 0 ? (
            <p className={styles.wallState}>{C.groupEmpty}</p>
          ) : (
            <ThumbGrid items={g.shotIds.map((id) => item(id))} wallHref="" columns={4} label={g.memberId === viewerId ? C.yourShots : C.shotsBy(memberName(g.memberId, viewerId, members))} shareContext="other" />
          )}
        </div>
      ))}
    </>
  )
}
