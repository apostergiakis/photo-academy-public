import { boardNames, boardRoster, GuessTechnique, guessTechniqueAction, guessView, memberName, myGuess, spinPrompts } from '@/domains/challenges'
import { currentUserId } from '@/domains/identity'
import { loadCatalog, shotWalls, type Catalog } from '@/domains/learning'
import { boardFromHref, boardWallRef, Lightbox, lightboxModel, myReactions, ownerReactions, pairFor, reactionPrompts, shotDetail, ShotGone, spinWallRef } from '@/domains/shots'

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string | string[] }> }

function namedNoSpin(e: unknown) {
  console.error('lightbox: spin prompts failed', { message: e instanceof Error ? e.message : 'unknown' }) // message holds the error code only
  return []
}

const wallHref = (a: Catalog['assignments'][number]) => `/learn/${a.course}/assignments/${a.slug.slice(a.slug.indexOf('/') + 1)}`

/** The catalog assignment wall `from` names (its query is ignored), so a Shot the viewer cannot read still gets a safe Back link. */
function goneBack(catalog: Catalog, from: string | string[] | undefined) {
  const path = typeof from === 'string' ? from.split('?')[0] : null
  const a = catalog.assignments.find((x) => wallHref(x) === path)
  return a ? { href: `${wallHref(a)}?view=everyone`, title: a.title } : null
}

async function ownerName(boardId: string, ownerId: string) {
  const [viewerId, roster] = await Promise.all([currentUserId(), boardRoster(boardId).catch(() => [])])
  return viewerId && roster.some((m) => m.userId === ownerId) ? memberName(ownerId, viewerId, roster) : null
}

export default async function Page({ params, searchParams }: Props) {
  const [{ id }, { from }, catalog] = await Promise.all([params, searchParams, loadCatalog()])
  const detail = await shotDetail(id) // null for an unknown or unreadable id, before anything is signed
  if (!detail) {
    // Rendered, not notFound(): the page carries the Back link, and it is identical for every Shot the viewer cannot read.
    return (
      <>
        <title>This shot is no longer shared · Photo Academy</title>
        <ShotGone back={goneBack(catalog, from)} boards={boardFromHref(from)} />
      </>
    )
  }
  const pairs = detail.isOwner ? await pairFor(id) : [] // owner only: pairs are never read for a viewer
  // Spins are owner-only: only the owner's own spin links are looked up, and a failed lookup just names no spin.
  const spins = detail.isOwner && detail.spinIds.length > 0 ? await spinPrompts(detail.spinIds).catch(namedNoSpin) : []
  // Owner: the prompts others gave ('error' keeps the page). Other viewer: chips need both reads; either failing means no chips, never a wrong state.
  const [feedback, mine, prompts] = detail.isOwner
    ? [await ownerReactions(id).catch(() => 'error' as const), null, undefined]
    : await Promise.all([undefined, myReactions(id).catch(() => null), reactionPrompts().catch(() => undefined)])
  // Boards the viewer is a member of (RLS drops the rest); a failed read just names no Board wall.
  const boards = detail.boardIds?.length ? await boardNames(detail.boardIds).catch(() => []) : []
  const kindByHref = new Map(catalog.assignments.map((a) => [wallHref(a), a.kind]))
  const walls = [...shotWalls(catalog, detail.links).map((w) => ({ ...w, kind: kindByHref.get(w.href) })), ...spins.map(spinWallRef), ...boards.map(boardWallRef)]
  // `from` is only ever matched against this shot's own wall hrefs, so it cannot redirect elsewhere.
  const model = lightboxModel(detail, walls, typeof from === 'string' ? from : null, detail.isOwner ? 'owner' : 'other')
  const wallTitle = walls.find((w) => w.href === model.back.split('?')[0])?.title ?? (detail.isOwner ? 'My shots' : 'Learn')
  // "Shot by <name>": only for another member's Shot opened from a Board wall. No display name reads "Member N" (spec §5.7); a viewer
  // who is not a member, or a failed roster read, gets no name ("a member").
  const boardId = model.viewer === 'other' ? /^\/boards\/([^/?]+)$/.exec(model.back)?.[1] : undefined
  const shownName = boardId && detail.ownerId ? await ownerName(boardId, detail.ownerId) : null
  // Guess the technique (B8): another member's tagged Shot opened from a Board wall. The open state hides the EXIF; a failed read of
  // the viewer's own guess keeps it hidden too, so a read failure never spoils the answer.
  const guessInput = { viewer: model.viewer, boardContext: boardId !== undefined, techniques: detail.links.flatMap((l) => l.techniques), lessons: catalog.lessons }
  let view = guessView({ ...guessInput, guess: null })
  let loadFailed = false
  if (view) {
    const stored = await myGuess(id).catch(() => (loadFailed = true, null))
    view = guessView({ ...guessInput, guess: stored })
  }
  return (
    <>
      {/* React 19 hoists this into <head>. */}
      <title>{`${model.dateLabel} · Photo Academy`}</title>
      <Lightbox shot={detail} model={model} wallTitle={wallTitle} isOwner={detail.isOwner} note={detail.note} pairs={pairs} prompts={prompts} myReactions={mine} feedback={feedback} memberName={shownName} hideExif={view?.state === 'open'} guessSlot={view && <GuessTechnique shotId={id} view={view} action={guessTechniqueAction} loadFailed={loadFailed} />} />
    </>
  )
}
