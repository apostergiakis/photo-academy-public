import { z } from 'zod'
import { MAX_INPUT_BYTES, MAX_SHOTS_PER_USER, MAX_TECHNIQUES_PER_LINK } from './limits'

/** One place a Shot can be posted to: an assignment, with the lessons it covers as Technique choices. */
export type Destination = {
  slug: string
  title: string
  courseTitle: string
  kind: 'drill' | 'checkpoint' | 'capstone'
  covers: { slug: string; title: string }[]
}

/**
 * A spin as a place to post (S5). `slug` is the select value and `chosenFor` key: `spin:<uuid>`; assignment slugs are
 * `course/stem`, so the two never collide.
 */
export type SpinDestination = {
  kind: 'spin'
  slug: `spin:${string}`
  spinId: string
  /** The prompt text. */
  title: string
  twist: string | null
  spunAt: string
  timerEndsAt: string | null
  /** Set on a spin that is only in this device's spin queue (S7): the server does not have it yet. */
  queued?: true
}

/** A `spins` row (as challenges' `recentSpins` returns it) as a place to post. */
export function toSpinDestination(s: { id: string; prompt_text: string; modifier_text: string | null; spun_at: string; timer_ends_at: string | null }): SpinDestination {
  return { kind: 'spin', slug: `spin:${s.id}`, spinId: s.id, title: s.prompt_text, twist: s.modifier_text, spunAt: s.spun_at, timerEndsAt: s.timer_ends_at }
}

/**
 * The server's destinations plus spins still waiting in the device's spin queue (S7). The server copy of the same
 * `spin:<id>` wins, so a spin that synced shows once, without the queued flag. Structural in `queued`, so the sheet
 * passes challenges' queue items straight in (shots may not import that context's types).
 */
export function withQueuedSpins(
  dests: PostDestination[],
  queued: readonly { body: { id: string; promptText: string; modifierText?: string; spunAt: string; timerEndsAt?: string } }[],
): PostDestination[] {
  const seen = new Set(dests.map((d) => d.slug))
  const added: SpinDestination[] = []
  for (const { body: b } of queued) {
    const slug = `spin:${b.id}` as const
    if (seen.has(slug)) continue
    seen.add(slug)
    added.push({ kind: 'spin', slug, spinId: b.id, title: b.promptText, twist: b.modifierText ?? null, spunAt: b.spunAt, timerEndsAt: b.timerEndsAt ?? null, queued: true })
  }
  return added.length === 0 ? dests : [...dests, ...added]
}

/** A Board as a place to post (B3). `slug` is the select value and `chosenFor` key: `board:<uuid>`; it never collides with `spin:<uuid>` or `course/stem`. */
export type BoardDestination = {
  kind: 'board'
  slug: `board:${string}`
  boardId: string
  /** The Board name. */
  title: string
  createdAt: string
}

/** An open Board the learner belongs to (as challenges' `openBoards` returns it) as a place to post. */
export function toBoardDestination(b: { id: string; name: string; createdAt: string }): BoardDestination {
  return { kind: 'board', slug: `board:${b.id}`, boardId: b.id, title: b.name, createdAt: b.createdAt }
}

/** Everything the sheet can post to: an assignment (`Destination`), a spin or a Board. `Destination` stays the assignment shape the archive and learning use. */
export type PostDestination = Destination | SpinDestination | BoardDestination

/** One `shot_links` entry as queued and posted: an assignment with its Techniques, a spin, or a Board (with the Bingo cell it fills, if any). */
export type ShotLink = { assignmentSlug: string; techniques: string[] } | { spinId: string } | { boardId: string; cellId?: string }

/** Display name of each assignment kind, as the sheet and the archive filter list them. */
export const KIND_LABEL = { drill: 'Drill', checkpoint: 'Checkpoint', capstone: 'Capstone' } as const

const MAX_MB = `${MAX_INPUT_BYTES / 1024 / 1024} MB`
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Every string the upload sheet shows (design spec L5 §5). Functions take the number or file name that varies. */
export const UPLOAD_COPY = {
  close: 'Close',
  choose: 'Choose photos',
  chooseHint: `Up to ${MAX_MB} each`,
  addMore: 'Add more photos',
  preparing: 'Preparing',
  picked: 'Picked photos',
  photoAlt: (n: number) => `Photo ${n}`,
  remove: (n: number) => `Remove photo ${n}`,
  errorsLabel: 'Photos not added',
  notImage: (name: string) => `${name}: not a photo. Choose an image file.`,
  tooLarge: (name: string) => `${name}: over ${MAX_MB}. Choose a smaller photo.`,
  unreadable: (name: string) => `${name}: couldn't open this photo. Choose a JPEG instead.`,
  encodeFailed: (name: string) => `${name}: couldn't prepare this photo. Try another one.`,
  destination: 'Posting to',
  spins: 'Spins',
  boards: 'Boards',
  destinationPlaceholder: 'Choose an assignment',
  destinationPlaceholderSpins: 'Choose a spin or assignment',
  destinationPlaceholderBoards: 'Choose a board or assignment',
  destinationPlaceholderBoardsSpins: 'Choose a board, spin or assignment',
  boardMembers: 'Board members see this shot.',
  boardFallbackTitle: 'Board',
  boardClosedSaved: 'Board closed — saved to My shots',
  chipsLegend: 'Technique (optional)',
  chipsLimit: `Up to ${MAX_TECHNIQUES_PER_LINK} techniques.`,
  helperEmpty: 'Choose photos to post.',
  helperNoDestination: 'Choose where to post them.',
  helperPreparing: 'Preparing photos…',
  helperNoAssignments: 'Nothing to post to yet. Assignments appear once a course is published.',
  noteOnline: 'Location is removed before upload.',
  noteOffline: "Posts when you're back online. Location is removed.",
  posting: 'Posting',
  waiting: 'Waiting to upload',
  waitingOffline: 'Waiting for a connection',
  uploading: 'Uploading',
  backingOff: 'Trying again soon',
  posted: 'Posted',
  failed: "Couldn't post this shot.",
  failedSpinPending: "Couldn't post this shot because its spin wasn't saved. Retry later, or discard it.",
  waitingSpin: 'Posts after its spin syncs',
  notSynced: 'Not synced yet',
  retry: 'Retry',
  discard: 'Discard',
  retryName: (n: number) => `Retry shot ${n}`,
  discardName: (n: number) => `Discard shot ${n}`,
  bannerSignedOut: "You're signed out. Sign in and your shots will post.",
  bannerQuota: `You've reached the limit of ${MAX_SHOTS_PER_USER.toLocaleString('en-US')} shots. These stay here until you make room.`,
  bannerRateLimited: "You've posted a lot in the last hour. The rest will post in about 10 minutes.",
  bannerUnavailable: "Uploads aren't working right now. We'll keep trying.",
  signIn: 'Sign in',
  goToShots: 'Go to My shots',
  tryNow: 'Try now',
  livePosted: 'Shot posted',
  liveFailed: "A shot couldn't be posted",
  liveAdded: (n: number) => `${count(n, 'photo', 'photos')} ready`,
  liveErrors: (n: number) => `${count(n, 'photo', 'photos')} couldn't be added`,
  liveQueued: (n: number) => `${count(n, 'shot', 'shots')} waiting to post`,
  saveFailed: "Couldn't save these shots on this device. Free up some space and try again.",
  reshoot: 'Reshoot',
  chooseOne: 'Choose a photo',
  postReshoot: 'Post reshoot',
  reshootFinding: 'Finding your earlier shot…',
  reshootReady: (date: string) => `Pairs with your shot from ${date}.`,
  reshootOffline: 'Pairs with your earlier shot once it posts.',
  reshootGone: "Your earlier shot couldn't be found, so this posts without a pair.",
  cameraName: (waiting: number) => (waiting > 0 ? `Post shots, ${waiting} waiting` : 'Post shots'),
}

/** Splits a file pick into the indexes worth preparing and one error per rejected file (non-image or over 20 MB). */
export function validatePick(files: { name: string; type: string; size: number }[]): {
  accepted: number[]
  errors: { name: string; message: string }[]
} {
  const accepted: number[] = []
  const errors: { name: string; message: string }[] = []
  files.forEach((f, i) => {
    if (!f.type.startsWith('image/')) errors.push({ name: f.name, message: UPLOAD_COPY.notImage(f.name) })
    else if (f.size > MAX_INPUT_BYTES) errors.push({ name: f.name, message: UPLOAD_COPY.tooLarge(f.name) })
    else accepted.push(i)
  })
  return { accepted, errors }
}

const SPIN_PATH = /^\/spin\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

const BOARD_PATH = /^\/boards\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

/**
 * The destination to preselect: a listed Board named by `?board=<uuid>` (wins), else `/boards/<uuid>`,
 * `/learn/<course>/assignments/<stem>` or `/spin/<uuid>`; null anywhere else or for an unlisted one. `search` is the raw query string.
 */
export function destinationFromPath(pathname: string, dests: PostDestination[], search = ''): string | null {
  const listed = (slug: string | null) => (slug !== null && dests.some((d) => d.slug === slug) ? slug : null)
  const queryBoards = new URLSearchParams(search).getAll('board')
  const fromQuery = queryBoards.length === 1 ? listed(`board:${(queryBoards[0] ?? '').toLowerCase()}`) : null
  if (fromQuery) return fromQuery
  const s = SPIN_PATH.exec(pathname)
  const b = BOARD_PATH.exec(pathname)
  const m = /^\/learn\/([^/]+)\/assignments\/([^/]+)$/.exec(pathname)
  return listed(s ? `spin:${s[1]}` : b ? `board:${(b[1] ?? '').toLowerCase()}` : m ? `${m[1]}/${m[2]}` : null)
}

/** The Bingo cell to link: exactly one `cell` value that passes `z.uuid()`, returned lowercase, else null. */
export function cellFromSearch(search: string): string | null {
  const values = new URLSearchParams(search).getAll('cell')
  const parsed = values.length === 1 ? z.uuid().safeParse(values[0]) : null
  return parsed?.success ? parsed.data.toLowerCase() : null
}

/** Technique choices: the covered lessons, on a capstone only. */
export function techniqueChips(dest: PostDestination): { slug: string; title: string }[] {
  return dest.kind === 'capstone' ? dest.covers : []
}

/** The shot_links payload: the destination plus the picked Techniques that are real chips (at most 5, no repeats). */
export function linksFor(dest: Destination, picked: string[]): { assignmentSlug: string; techniques: string[] }[]
export function linksFor(dest: PostDestination, picked: string[], cellId?: string | null): ShotLink[]
export function linksFor(dest: PostDestination, picked: string[], cellId?: string | null): ShotLink[] {
  if (dest.kind === 'spin') return [{ spinId: dest.spinId }]
  if (dest.kind === 'board') return [{ boardId: dest.boardId, ...(cellId ? { cellId } : {}) }]
  const chips = new Set(techniqueChips(dest).map((c) => c.slug))
  const techniques = [...new Set(picked)].filter((s) => chips.has(s)).slice(0, MAX_TECHNIQUES_PER_LINK)
  return [{ assignmentSlug: dest.slug, techniques }]
}

/** The Post button label: "Post shots", "Post 1 shot", "Post 3 shots". */
export function postLabel(n: number, reshoot = false): string {
  if (reshoot) return UPLOAD_COPY.postReshoot
  return n === 0 ? 'Post shots' : `Post ${count(n, 'shot', 'shots')}`
}

/** Posting needs at least one prepared photo and a destination. */
export function canPost(n: number, dest: PostDestination | null): boolean {
  return n > 0 && dest !== null
}

type RowItem = { state: string; nextAttemptAt?: number; error?: string }
type Banner = { text: string; action: { label: string; href: string } | 'retry' | null }

/** The status word of a Posting row (spec §3). A rate-limit hold reads as plain waiting, not as a retry. */
export function rowStatus(item: RowItem, stopped: string, ctx: { online?: boolean; uploading?: boolean; spinQueued?: boolean } = {}): string {
  if (item.state === 'failed') return item.error === 'spin_pending' ? UPLOAD_COPY.failedSpinPending : UPLOAD_COPY.failed
  if (ctx.online === false) return UPLOAD_COPY.waitingOffline
  if (ctx.spinQueued) return UPLOAD_COPY.waitingSpin
  if (ctx.uploading) return UPLOAD_COPY.uploading
  if (item.nextAttemptAt !== undefined && stopped !== 'stopped:rate_limited') return UPLOAD_COPY.backingOff
  return UPLOAD_COPY.waiting
}

/** The stopped banner for a flush result, or null when none is shown. */
export function bannerFor(stopped: string): Banner | null {
  switch (stopped) {
    case 'stopped:unauthenticated': return { text: UPLOAD_COPY.bannerSignedOut, action: { label: UPLOAD_COPY.signIn, href: '/login' } }
    case 'stopped:quota': return { text: UPLOAD_COPY.bannerQuota, action: { label: UPLOAD_COPY.goToShots, href: '/shots' } }
    case 'stopped:rate_limited': return { text: UPLOAD_COPY.bannerRateLimited, action: null }
    case 'stopped:unavailable': return { text: UPLOAD_COPY.bannerUnavailable, action: 'retry' }
    default: return null
  }
}

/** Ids that left the queue without being discarded here: those were posted. */
export function postedIds(beforeIds: string[], afterIds: string[], discarded: Set<string>): string[] {
  const after = new Set(afterIds)
  return beforeIds.filter((id) => !after.has(id) && !discarded.has(id))
}

/** Re-render server components (Up next, Continue, walls) once a flush posted a Shot: a layout never re-renders on its own. */
export function refreshServerAfter(postedCount: number): boolean {
  return postedCount > 0
}

/** True while the rate-limit banner must stay: a rate_limited result, or an idle one inside the hold. */
export function holdActive(result: string, holdUntil: number, now: number): boolean {
  return result === 'stopped:rate_limited' || (result === 'idle' && holdUntil > now)
}

/** The destination slug to show: a manual choice only on the pathname it was made on, else the path's assignment. */
export function chosenFor(pathname: string, chosen: { slug: string; pathname: string } | null, dests: PostDestination[], reshootSlug: string | null = null, search = ''): string | null {
  if (chosen?.pathname === pathname && dests.some((d) => d.slug === chosen.slug)) return chosen.slug
  if (reshootSlug !== null && dests.some((d) => d.slug === reshootSlug)) return reshootSlug
  return destinationFromPath(pathname, dests, search)
}

/** The sheet's "Share to Everyone" switch value on open and after a successful Post (private by default, ADR 0009). */
export const SHEET_SHARE_DEFAULT = false

export type QueueInputDraft = { owner: string; full: Blob; thumb: Blob; exif: import('./exif').Exif; links: ShotLink[]; isShared: boolean; pairWith?: string }

/** Queue inputs for the ready tiles, in order, each keyed by its tile and carrying the sheet's `isShared`; a tile still missing its blobs or EXIF is skipped. With `pairWith` (reshoot mode) only the last ready tile queues. */
export function queueInputs(
  tiles: { key: string; full?: Blob; thumb?: Blob; exif?: import('./exif').Exif }[],
  ctx: { owner: string; links: QueueInputDraft['links']; isShared: boolean; pairWith?: string | null },
): { key: string; input: QueueInputDraft }[] {
  const ready = tiles.flatMap((t) => (t.full && t.thumb && t.exif ? [{ key: t.key, input: { owner: ctx.owner, links: ctx.links, isShared: ctx.isShared, full: t.full, thumb: t.thumb, exif: t.exif, ...(ctx.pairWith ? { pairWith: ctx.pairWith } : {}) } }] : []))
  return ctx.pairWith ? ready.slice(-1) : ready
}

/** The switch's untouched value: the Me setting for an assignment destination (G8); a spin or Board destination (any other kind) never pre-selects sharing, so it starts private (G10). */
export function sheetShareDefault(shareByDefault: boolean, dest: PostDestination | null): boolean {
  return shareByDefault && (dest === null || dest.kind in KIND_LABEL)
}

/** The switch value shown and posted: the learner's choice, else the default for the destination. */
export function sheetShareValue(choice: boolean | null, shareByDefault: boolean, dest: PostDestination | null): boolean {
  return choice ?? sheetShareDefault(shareByDefault, dest)
}

/** The choice after a Post attempt: untouched (null, so the switch shows the Me default again) when every tile saved, kept when a save failed (the tiles stay for a retry). */
export function shareAfterPost(choice: boolean | null, failed: boolean): boolean | null {
  return failed ? choice : null
}

/** A Posted row in the sheet: the thumb URL, the assignment title and the Shot id the "Add a note" link needs. */
export type PostedRow = { id: string; title: string; url: string; shotId?: string; /** The Board closed while it was queued: posted to My shots without it (G9). */ boardClosed?: boolean }
type PostedSource = { id: string; shotId?: string; links: ({ assignmentSlug: string } | { spinId: string } | { boardId: string; cellId?: string })[] }

/** Remembers each queue item's Shot id the moment any refresh sees it; a later snapshot without it cannot lose it. */
export function rememberShotIds(known: ReadonlyMap<string, string>, items: { id: string; shotId?: string }[]): Map<string, string> {
  const next = new Map(known)
  for (const i of items) if (i.shotId) next.set(i.id, i.shotId)
  return next
}

/** The Posting row title for a queued link: the assignment, spin or Board title, "Spin" or "Board" when no longer listed, else empty. */
export function linkTitle(link: PostedSource['links'][number] | undefined, destinations: Pick<PostDestination, 'slug' | 'title'>[]): string {
  if (link === undefined) return ''
  if ('spinId' in link) return destinations.find((d) => d.slug === `spin:${link.spinId}`)?.title ?? 'Spin'
  if ('boardId' in link) return destinations.find((d) => d.slug === `board:${link.boardId}`)?.title ?? UPLOAD_COPY.boardFallbackTitle
  return destinations.find((d) => d.slug === link.assignmentSlug)?.title ?? ''
}

/** Posted rows for items that left the queue; an item whose thumb URL is gone yields no row. */
export function postedRows(
  gone: PostedSource[], urlFor: (id: string) => string | undefined, destinations: Pick<PostDestination, 'slug' | 'title'>[], knownShotIds: ReadonlyMap<string, string> = new Map(),
): PostedRow[] {
  return gone.flatMap((i) => {
    const url = urlFor(i.id)
    if (!url) return []
    return [{ id: i.id, url, shotId: i.shotId ?? knownShotIds.get(i.id), title: linkTitle(i.links[0], destinations) }]
  })
}

/**
 * The Spins group of the sheet, in order: the active spin (newest with a running timer), then the newest others up to
 * five, then the current page's spin when the list holds it but those six do not. Option text is
 * "prompt · Twist: twist · when" with `when` = "Timer running" for the active spin, else `whenLabel(spunAt)`.
 */
export function spinOptions(
  spins: readonly SpinDestination[],
  ctx: { pathname: string; now: Date; whenLabel: (spunAt: string) => string },
): { slug: string; text: string }[] {
  const newest = [...spins].sort((a, b) => Date.parse(b.spunAt) - Date.parse(a.spunAt))
  const active = newest.find((s) => s.timerEndsAt !== null && Date.parse(s.timerEndsAt) > ctx.now.getTime())
  const shown = [...(active ? [active] : []), ...newest.filter((s) => s !== active).slice(0, 5)]
  const here = SPIN_PATH.exec(ctx.pathname)?.[1]
  const onPage = here ? newest.find((s) => s.slug === `spin:${here}`) : undefined
  if (onPage && !shown.includes(onPage)) shown.push(onPage)
  return shown.map((s) => ({
    slug: s.slug,
    text: [s.title, ...(s.twist ? [`Twist: ${s.twist}`] : []), s.queued ? UPLOAD_COPY.notSynced : s === active ? 'Timer running' : ctx.whenLabel(s.spunAt)].join(' · '),
  }))
}

const dayNumber = (at: Date, timeZone: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(at).map((x) => [x.type, Number(x.value)]))
  return Date.UTC(p.year ?? 0, (p.month ?? 1) - 1, p.day ?? 1) / 86_400_000
}

/**
 * A spin's day in an option: Today, Yesterday, a weekday (2 to 6 days back), "12 October" or "12 October 2025", by the
 * calendar day in `timeZone`. Mirrors challenges' `spinDateLabel`, which a client component here cannot import
 * (shots may only import another context through its server-bound `index.ts`).
 */
export function spinWhenLabel(at: Date, now: Date, timeZone: string): string {
  const days = dayNumber(now, timeZone) - dayNumber(at, timeZone)
  if (days <= 0) return 'Today' // a future date is device clock skew
  if (days === 1) return 'Yesterday'
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone, ...o }).format(at)
  if (days < 7) return fmt({ weekday: 'long' })
  return fmt(fmt({ year: 'numeric' }) === new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric' }).format(now) ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })
}

/** The Boards group of the sheet: the Board name as option text, newest first. */
export function boardOptions(boards: readonly BoardDestination[]): { slug: string; text: string }[] {
  return [...boards].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).map((b) => ({ slug: b.slug, text: b.title }))
}

/** The select's empty option text: names the board and spin groups that are listed. */
export function destinationPlaceholder(dests: readonly { kind: string }[]): string {
  const boards = dests.some((d) => d.kind === 'board')
  const spins = dests.some((d) => d.kind === 'spin')
  if (boards) return spins ? UPLOAD_COPY.destinationPlaceholderBoardsSpins : UPLOAD_COPY.destinationPlaceholderBoards
  return spins ? UPLOAD_COPY.destinationPlaceholderSpins : UPLOAD_COPY.destinationPlaceholder
}

// ---- P4 reshoot mode ----

/** What the sheet's one owner-only read of the old shot found. `date` is the shot's date label, `slug` its first assignment link or null. */
export type ReshootRead = { status: 'finding' } | { status: 'ready'; date: string; slug: string | null } | { status: 'gone' } | { status: 'unavailable' }
export type SheetMode = { reshoot: boolean; title: string; choose: string; multiple: boolean; context: string | null; pairWith: string | null }

/** The valid `reshoot` search parameter: exactly one value that passes `z.uuid()` (as the confirm route's `pairWith` does), returned lowercase, else null so the sheet stays normal. */
export function parseReshoot(params: { getAll(name: string): string[] }): string | null {
  const values = params.getAll('reshoot')
  const parsed = values.length === 1 ? z.uuid().safeParse(values[0]) : null
  return parsed?.success ? parsed.data.toLowerCase() : null
}

/** Header, choose label, multi-select, context line and `pairWith` for the sheet given the reshoot id and what the read found. */
export function sheetMode(reshootId: string | null, read: ReshootRead): SheetMode {
  const normal = { reshoot: false, title: 'Post shots', choose: UPLOAD_COPY.choose, multiple: true, context: null, pairWith: null }
  if (reshootId === null) return normal
  if (read.status === 'gone') return { ...normal, context: UPLOAD_COPY.reshootGone }
  const context = read.status === 'finding' ? UPLOAD_COPY.reshootFinding : read.status === 'ready' ? UPLOAD_COPY.reshootReady(read.date) : UPLOAD_COPY.reshootOffline
  return { reshoot: true, title: UPLOAD_COPY.reshoot, choose: UPLOAD_COPY.chooseOne, multiple: false, context, pairWith: reshootId }
}

/** The small "+" add tile: only in multi-select mode and once a photo is ready. */
export function addTileShown(readyCount: number, multiple: boolean): boolean {
  return multiple && readyCount > 0
}

/** Keys of the picked tiles to drop when reshoot mode changes: all of them when it turns on (it takes one photo), none otherwise. */
export function picksToDrop(wasReshoot: boolean, reshoot: boolean, picked: { key: string }[]): string[] {
  return !wasReshoot && reshoot ? picked.map((p) => p.key) : []
}

/** The earliest retry time (absolute ms) after `now` among queued spins, or null when every spin is due. */
export function earliestSpinWake(queued: readonly { nextAttemptAt?: number }[], now: number): number | null {
  const future = queued.flatMap((q) => (q.nextAttemptAt !== undefined && q.nextAttemptAt > now ? [q.nextAttemptAt] : []))
  return future.length === 0 ? null : future.reduce((a, b) => Math.min(a, b))
}

/** The ids of the queued spins. */
export const queuedSpinIdSet = (queued: readonly { body: { id: string } }[]): ReadonlySet<string> => new Set(queued.map((q) => q.body.id))

/** True when a spin that was queued is no longer (synced or refused), so the server's list is stale. */
export const spinsLeft = (prevIds: ReadonlySet<string>, nowIds: ReadonlySet<string>): boolean => [...prevIds].some((id) => !nowIds.has(id))

/**
 * The URL to push natively for a click that opens the sheet, or null to leave the click alone. Only a plain primary
 * click on a link to `?post` on this same page qualifies: modifier clicks, `target` and `download` stay with the
 * browser, and links to other pages stay with the router, which must render them.
 */
export const sheetOpenUrl = (
  click: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean },
  link: { href: string; target: string; download: boolean } | null,
  here: string,
): string | null => {
  if (!link || click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null
  if ((link.target && link.target !== '_self') || link.download) return null
  const to = new URL(link.href, here)
  const now = new URL(here)
  if (to.origin !== now.origin || to.pathname !== now.pathname || !to.searchParams.has('post')) return null
  // The server does not re-render on open, so the page's own params stay: the URL keeps matching what is on screen.
  const linkKeys = new Set(queryPieces(to.search).map(pieceKey))
  const kept = queryPieces(now.search).filter((p) => !SHEET_PARAMS.has(pieceKey(p)) && !linkKeys.has(pieceKey(p)))
  return `${now.origin}${now.pathname}?${[...kept, ...queryPieces(to.search)].join('&')}`
}

/** The path and query to replace the URL with when the sheet closes: the page's params stay, the sheet's go. */
export const sheetCloseUrl = (here: string): string => {
  const now = new URL(here)
  const kept = queryPieces(now.search).filter((p) => !SHEET_PARAMS.has(pieceKey(p)))
  return kept.length > 0 ? `${now.pathname}?${kept.join('&')}` : now.pathname
}

// The params only the upload sheet reads; every other param belongs to the page and its server render.
const SHEET_PARAMS = new Set(['post', 'board', 'cell', 'reshoot'])
// Raw `k=v` pieces, not URLSearchParams: re-serialising would turn `?post` into `?post=`.
const queryPieces = (search: string) => search.replace(/^\?/, '').split('&').filter(Boolean)
const pieceKey = (piece: string) => decodeURIComponent(piece.split('=')[0] ?? '')
