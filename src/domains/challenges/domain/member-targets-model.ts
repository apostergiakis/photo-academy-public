// Pure model of design spec B5 §3, §5, §9: which card each viewer sees and every string of the targets list. No DOM, React,
// next or Supabase imports. Signatures are pinned by tests/unit/challenges/member-targets-model.test.ts.

export type TargetViewMode = 'spin' | 'creator' | 'self' | 'swap'
export type TargetError = 'not_allowed' | 'locked' | 'invalid' | 'unavailable'
export type TargetResult = { ok: true } | { ok: false; error: TargetError }

/** A built-in deck's Prompts, for the creator's inline editor. */
export type PoolDeck = { title: string; prompts: readonly { ref: string; text: string }[] }

/** A Board member as the targets list sees them. `joinedAt` is an ISO timestamp; `hasShot` = a board Shot is posted. */
export type TargetMember = {
  userId: string
  /** Shown when there is no display name (DL-0055); null only for an account without a users.invalid email. */
  username: string | null
  displayName: string | null
  joinedAt: string
  targetText: string | null
  hasShot: boolean
}

export type CardAction = {
  /** `draw` calls drawTargetAction, `set` opens the creator's inline editor. */
  kind: 'draw' | 'set'
  /** The visible button text. */
  label: 'Spin my target' | 'Spin' | 'Spin again' | 'Set target' | 'Change'
  /** The accessible name (WCAG 2.5.3: starts with the visible text), e.g. "Spin again for Anna", "Spin again for you". */
  name: string
}

export type TargetCard = {
  name: string
  /** The target text, or null while none is set. */
  target: string | null
  /** What takes the target slot while it is null; null when the card shows a target or only a button. */
  waiting: string | null
  hint: string | null
  /** "spun" / "set by you" / "set by the creator" / "you spun it"; null while no target. */
  how: string | null
  action: CardAction | null
  /** The lock line, or null. */
  locked: string | null
}

export type SwapPanel =
  | { kind: 'start'; line: string; button: string; disabled: boolean; reason: string | null }
  | { kind: 'wait'; line: string }
  | { kind: 'spin'; line: string; button: string; memberId: string }
  | { kind: 'done'; line: string }
  | { kind: 'left'; line: string }
  | { kind: 'closed'; line: string }

const LOCK_OTHER = "Locked because they've posted a board shot."
const LOCK_OWN = "Locked because you've posted a board shot."

export const MEMBER_TARGETS_COPY = {
  heading: 'Targets',
  you: 'You',
  targetPrefix: 'Target:',
  waitingOwn: 'Waiting for your target',
  waitingSwap: 'Waiting for the swap',
  noTargetYet: 'No target yet',
  noTarget: 'No target',
  hintCreator: "The board's creator sets it.",
  hintSwap: 'Another member is spinning it.',
  how: { spun: 'spun', setByYou: 'set by you', setByCreator: 'set by the creator', youSpun: 'you spun it' },
  lock: { other: LOCK_OTHER, own: LOCK_OWN },
  buttons: { spinMine: 'Spin my target', spin: 'Spin', spinAgain: 'Spin again', set: 'Set target', change: 'Change', spinning: 'Spinning…' },
  editor: { choose: 'Choose a target', save: 'Save', saving: 'Saving…', cancel: 'Cancel', chooseFirst: 'Choose a target first.' },
  swap: {
    startLine: 'When everyone has joined, start the swap. Each member then spins a target for someone else, and joining closes.',
    start: 'Start the swap',
    tooFew: 'You need at least 2 members to start the swap.',
    startNow: 'Start now',
    starting: 'Starting…',
    waitLine: "The swap starts when the board's creator is ready. Then you spin a target for another member.",
    left: 'The member you were spinning for left the board.',
    closed: 'This board closed before the swap started.',
    started: 'The swap has started.',
  },
  errors: {
    target: {
      not_allowed: "You can't change this target. The page now shows the latest.",
      locked: 'This target is set now. The page now shows it.',
      invalid: "That target can't be used. Choose another.",
      unavailable: "Couldn't set the target. Try again in a moment.",
      offline: "You're offline. Try again when you're back online.",
      thrown: "Couldn't save. Try again in a moment.",
    },
    start: {
      not_allowed: "Only the board's creator can start the swap.",
      locked: 'The swap has already started.',
      invalid: 'Members changed. Reload the page and start again.',
      unavailable: "Couldn't start the swap. Try again in a moment.",
      offline: "You're offline, so the swap didn't start.",
      thrown: "Couldn't start the swap. Try again in a moment.",
    },
  },
} as const

const C = MEMBER_TARGETS_COPY
type Ranked = Pick<TargetMember, 'userId' | 'joinedAt'>

// By joined_at, ties by id so the order is the same for every viewer.
const byJoined = (a: Ranked, b: Ranked) => Date.parse(a.joinedAt) - Date.parse(b.joinedAt) || a.userId.localeCompare(b.userId)

/** "You" for the viewer, the display name, the username, or "Member N" (N the 1-based joined_at rank across all members, the same for everyone). */
export function memberName(
  userId: string, viewerId: string, members: readonly Pick<TargetMember, 'userId' | 'username' | 'displayName' | 'joinedAt'>[],
): string {
  if (userId === viewerId) return C.you
  const m = members.find((x) => x.userId === userId)
  const named = m?.displayName?.trim() || m?.username
  if (named) return named
  const rank = [...members].sort(byJoined).findIndex((m) => m.userId === userId) + 1
  return rank > 0 ? `Member ${rank}` : 'Member'
}

/** The viewer's card first, then the others by joined_at; a new array. */
export function orderCards<T extends Ranked>(members: readonly T[], viewerId: string): T[] {
  const sorted = [...members].sort(byJoined)
  return [...sorted.filter((m) => m.userId === viewerId), ...sorted.filter((m) => m.userId !== viewerId)]
}

/** One member's card for one viewer, per the §3 matrix. Never names who spun a swap target. */
export function targetCard(input: {
  mode: TargetViewMode
  viewerId: string
  ownerId: string
  member: TargetMember
  members: readonly TargetMember[]
  /** The member the viewer spins for in Blind Swap, or null (not started, or no pairing). */
  swapMemberId: string | null
  swapStarted: boolean
  closed: boolean
}): TargetCard {
  const { mode, viewerId, ownerId, member, members, swapMemberId, swapStarted, closed } = input
  const own = member.userId === viewerId
  const asCreator = viewerId === ownerId
  const target = member.targetText
  const name = memberName(member.userId, viewerId, members)
  const forName = own ? 'you' : name // accessible names read "Spin again for you"
  const how =
    target === null ? null
      : mode === 'creator' ? (asCreator ? C.how.setByYou : C.how.setByCreator)
      : mode === 'self' ? (own ? C.how.youSpun : C.how.spun)
      : mode === 'swap' && member.userId === swapMemberId ? C.how.youSpun
      : C.how.spun
  if (closed) return { name, target, waiting: target === null ? C.noTarget : null, hint: null, how, action: null, locked: null }

  let waiting: string | null = null
  let hint: string | null = null
  if (target === null) {
    waiting = !own ? C.noTargetYet : mode === 'self' ? null : mode === 'swap' && !swapStarted ? C.waitingSwap : C.waitingOwn
    if (own && mode === 'creator' && !asCreator) hint = C.hintCreator
    if (own && mode === 'swap' && swapStarted) hint = C.hintSwap
  }

  // The creator's actions (spin, set, change) are locked once the member has posted a board Shot.
  const creatorOwned = mode === 'spin' || mode === 'creator'
  let action: CardAction | null = null
  if (mode === 'self' || mode === 'spin') {
    if (own && target === null) action = { kind: 'draw', label: C.buttons.spinMine, name: C.buttons.spinMine }
  }
  if (action === null && creatorOwned && asCreator && !member.hasShot) {
    if (mode === 'spin') {
      const label = target === null ? C.buttons.spin : C.buttons.spinAgain
      action = { kind: 'draw', label, name: `${label} for ${forName}` }
    } else {
      action = target === null
        ? { kind: 'set', label: C.buttons.set, name: `${C.buttons.set} for ${forName}` }
        : { kind: 'set', label: C.buttons.change, name: `${C.buttons.change} target for ${forName}` }
    }
  }
  const locked = creatorOwned && asCreator && member.hasShot && target !== null ? (own ? C.lock.own : C.lock.other) : null
  return { name, target, waiting, hint, how, action, locked }
}

/** The Blind Swap panel above the cards, or null when it is hidden. */
export function swapPanel(input: {
  viewerId: string
  ownerId: string
  members: readonly TargetMember[]
  swapStarted: boolean
  swapMemberId: string | null
  closed: boolean
}): SwapPanel | null {
  const { viewerId, ownerId, members, swapStarted, swapMemberId, closed } = input
  if (closed) return swapStarted ? null : { kind: 'closed', line: C.swap.closed }
  if (!swapStarted) {
    if (viewerId !== ownerId) return { kind: 'wait', line: C.swap.waitLine }
    const disabled = members.length < 2
    return { kind: 'start', line: C.swap.startLine, button: C.swap.start, disabled, reason: disabled ? C.swap.tooFew : null }
  }
  const recipient = members.find((m) => m.userId === swapMemberId)
  if (!recipient) return { kind: 'left', line: C.swap.left }
  const name = memberName(recipient.userId, viewerId, members)
  if (recipient.targetText !== null) return { kind: 'done', line: `You spun ${name}'s target.` }
  return { kind: 'spin', line: `${name} won't see who spun it.`, button: `Spin a target for ${name}`, memberId: recipient.userId }
}

/** "3 members will swap. Nobody can join after this." */
export const swapConfirmLine = (memberCount: number): string => `${memberCount} members will swap. Nobody can join after this.`

/** The one-line alert for a failed draw, set or start; never an error code. */
export const targetErrorCopy = (error: TargetError | 'offline' | 'thrown', action: 'target' | 'start'): string => C.errors[action][error]
