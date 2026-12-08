import { DELETE_COPY } from './archive'
import { shotDate, shotHref } from './walls'

export type PairShot = { id: string; takenAt: string | null; createdAt: string; thumbUrl: string | null }
export type ShotPair = { id: string; createdAt: string; before: PairShot; after: PairShot }
export type PairCandidate = { id: string; takenAt: string | null; createdAt: string }
export type PairErrorCode = 'invalid' | 'not_found' | 'unauthenticated' | 'already_paired' | 'failed'
export type PairViewState = { status: 'idle' } | { status: 'done' } | { status: 'error'; code: PairErrorCode; message: string }
export type PairSide = { label: 'Before' | 'After'; shotId: string; href: string; alt: string; date: string; thumbUrl: string | null }
export type PairsModel =
  | { kind: 'hidden' }
  | { kind: 'hint'; text: string }
  | { kind: 'failed'; text: string }
  | { kind: 'pairs'; pairs: { id: string; sides: [PairSide, PairSide] }[] }
export type PartnerRow = { pairId: string; label: 'Before' | 'After'; shotId: string; href: string; alt: string; date: string; thumbUrl: string | null }

/** Spec P3 §5 strings. */
export const PAIRS_COPY = {
  heading: 'Before and after',
  none: 'Pair this shot with an older or newer shot of the same subject.',
  pairWith: 'Pair with…',
  unpair: 'Unpair',
  unpairing: 'Unpairing…',
  unpaired: 'Unpaired',
  unpairError: "Couldn't unpair these shots. Try again.",
  unpairOffline: "You're offline. Unpair when you're back online.",
  cancel: 'Cancel pairing',
  nothingToPair: 'You need one more shot to make a pair. Post a newer shot of the same subject, then pair them.',
  post: 'Post a shot',
  pairing: 'Pairing…',
  alreadyPaired: 'The newer of these shots already has a Before. Unpair it in its lightbox first, or choose another shot.',
  notFound: "One of these shots couldn't be found. It may have been deleted.",
  pairError: "Couldn't pair these shots. Try again.",
  pairOffline: "You're offline. Pair these shots when you're back online.",
  hint: "Pair an early shot with a newer one of the same subject to see what's changed. Open either shot and choose Pair with…",
  allShots: 'All shots',
  loadError: "Couldn't load your pairs. Reload to try again.",
}

/** The pick-mode lead line; `date` is the source shot's date label. */
export const pickLead = (date: string) => `Choose a shot to pair with your shot from ${date}. The older one shows as Before.`

const instant = (s: PairCandidate) => Date.parse(s.takenAt ?? s.createdAt)
const byAge = (a: PairCandidate, b: PairCandidate) => instant(a) - instant(b) || Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Older shot first by shotDate (taken_at ?? created_at, compared as instants); ties by created_at, then id. */
export function orderPair<T extends PairCandidate>(a: T, b: T): { before: T; after: T } {
  return byAge(a, b) <= 0 ? { before: a, after: b } : { before: b, after: a }
}

const side = (label: 'Before' | 'After', s: PairShot) => {
  const date = shotDate(s)
  return { label, shotId: s.id, href: shotHref(s.id, '/shots'), alt: `${label}, ${date}`, date, thumbUrl: s.thumbUrl }
}

/** The My shots Pairs block: hidden (fewer than two shots), hint (no pairs), failed, or pairs newest first. */
export function pairsModel(pairs: ShotPair[], shotTotal: number, failed = false): PairsModel {
  if (pairs.length > 0) {
    const newest = [...pairs].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    return { kind: 'pairs', pairs: newest.map((p) => ({ id: p.id, sides: [side('Before', p.before), side('After', p.after)] })) }
  }
  if (shotTotal < 2) return { kind: 'hidden' }
  return failed ? { kind: 'failed', text: PAIRS_COPY.loadError } : { kind: 'hint', text: PAIRS_COPY.hint }
}

/** Lightbox rows for one shot: its Before first (when it is an "after"), then each newer partner, oldest first. */
export function partnerRows(shotId: string, pairs: ShotPair[]): PartnerRow[] {
  const row = (label: 'Before' | 'After', pairId: string, s: PairShot): PartnerRow => ({ pairId, ...side(label, s) })
  const before = pairs.filter((p) => p.after.id === shotId).map((p) => row('Before', p.id, p.before))
  const after = pairs.filter((p) => p.before.id === shotId).sort((a, b) => byAge(a.after, b.after)).map((p) => row('After', p.id, p.after))
  return [...before, ...after]
}

/** The spec message for a pair failure code; `invalid` reads as not found. */
export const pairMessage = (code: PairErrorCode): string =>
  code === 'already_paired' ? PAIRS_COPY.alreadyPaired : code === 'failed' ? PAIRS_COPY.pairError : code === 'unauthenticated' ? DELETE_COPY.signedOut : PAIRS_COPY.notFound

/** What the pick-mode alert shows for the action state and the browser's online status; switches on `code`, never on message text. */
export function pairPickView(state: PairViewState, offline: boolean): { message: string | null; link: { label: string; href: string } | null } {
  if (offline) return { message: PAIRS_COPY.pairOffline, link: null }
  if (state.status !== 'error') return { message: null, link: null }
  const link =
    state.code === 'unauthenticated'
      ? { label: DELETE_COPY.signIn, href: '/login' }
      : state.code === 'not_found' || state.code === 'invalid'
        ? { label: DELETE_COPY.backToShots, href: '/shots' }
        : null
  return { message: pairMessage(state.code), link }
}

/** What the lightbox section's alert shows after an Unpair attempt. */
export function unpairView(state: PairViewState, offline: boolean): { message: string | null } {
  if (offline) return { message: PAIRS_COPY.unpairOffline }
  return { message: state.status === 'error' ? PAIRS_COPY.unpairError : null }
}

export type PickGridView = { message: string | null; link: { label: string; href: string } | null; offline: boolean; focusAlert: boolean; status: string; busy: boolean; disabled: boolean }

/** Everything PairPickGrid renders from its action state: a pending request masks the previous result. */
export function pickGridView({ state, pending, offline }: { state: PairViewState; pending: boolean; offline: boolean }): PickGridView {
  const { message, link } = pairPickView(pending ? { status: 'idle' } : state, offline)
  return { message, link, offline: offline && message !== null, focusAlert: message !== null, status: pending ? PAIRS_COPY.pairing : '', busy: pending, disabled: pending }
}

/** The form's onSubmit decision: block and show the offline alert, or submit and clear it. */
export function pickSubmitGuard(online: boolean): { action: 'submit' | 'block-offline'; offline: boolean } {
  return online ? { action: 'submit', offline: false } : { action: 'block-offline', offline: true }
}

/** The Unpair button's accessible name (undefined = use the visible text, WCAG 2.5.3) and visible text. */
export function unpairRowView({ pending, label }: { pending: boolean; label: string }): { ariaLabel: string | undefined; text: string } {
  return pending ? { ariaLabel: undefined, text: PAIRS_COPY.unpairing } : { ariaLabel: label, text: PAIRS_COPY.unpair }
}

/** The lightbox section after an Unpair attempt: the status line and where focus goes. */
export function afterUnpair(state: PairViewState): { status: string; focus: 'pair-with' | null } {
  return state.status === 'done' ? { status: PAIRS_COPY.unpaired, focus: 'pair-with' } : { status: '', focus: null }
}

/** Pick mode below the filter form: "need one more shot" only for a known total, else the no-match block or the grid. */
export function pickEmptyView({ totalKnown, total, choices }: { totalKnown: boolean; total: number; choices: number }): 'need-one-more' | 'no-match' | 'choices' {
  if (totalKnown && total <= 1) return 'need-one-more'
  return choices === 0 ? 'no-match' : 'choices'
}
