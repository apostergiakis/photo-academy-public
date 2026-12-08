import { describe, expect, it } from 'vitest'
import {
  MEMBER_TARGETS_COPY, memberName, orderCards, swapConfirmLine, swapPanel, targetCard, targetErrorCopy,
  type TargetMember, type TargetViewMode,
} from '@/domains/challenges/domain/member-targets-model'

// Red first (B5): challenges/domain/member-targets-model.ts is a stub that throws 'not implemented'. This file pins the pure
// model of design spec B5 §3 (the card matrix and swap panel), §5 (copy) and §9 (test hooks). Key names of
// MEMBER_TARGETS_COPY are the implementer's call, so it is checked by its values. The viewer-facing accessible names
// (spec §6) ride on `action.name`. Assumptions the spec leaves implicit are marked "Assumption".
const T = 'Something red'
const OWNER = 'u-owner' // creator, joined first: Member 1 (no display name)
const ME = 'u-me' // Member 2 (no display name)
const ANNA = 'u-anna' // display name "Anna"
const BEN = 'u-ben' // Member 4 (no display name)

const member = (userId: string, displayName: string | null, minute: number, over: Partial<TargetMember> = {}): TargetMember => ({
  userId, username: null, displayName, joinedAt: `2026-10-17T09:${String(minute).padStart(2, '0')}:00.000Z`, targetText: null, hasShot: false, ...over,
})
const mOwner = () => member(OWNER, null, 0)
const mMe = () => member(ME, null, 10)
const mAnna = () => member(ANNA, 'Anna', 20)
const mBen = () => member(BEN, null, 30)
const roster = (): TargetMember[] => [mOwner(), mMe(), mAnna(), mBen()]

type Card = ReturnType<typeof targetCard>
type Viewer = 'creator' | 'member'
type Slot = 'own' | 'other'
type State = 'null' | 'set' | 'locked'

/** One card for `viewer` (the creator, or the plain member ME) looking at their own card or at Anna's. */
function card(mode: TargetViewMode, viewer: Viewer, slot: Slot, state: State, over: Partial<Parameters<typeof targetCard>[0]> = {}): Card {
  const viewerId = viewer === 'creator' ? OWNER : ME
  const ownerId = slot === 'own' ? viewerId : ANNA
  const members = roster().map((m) => (m.userId === ownerId ? { ...m, targetText: state === 'null' ? null : T, hasShot: state === 'locked' } : m))
  const subject = members.find((m) => m.userId === ownerId) ?? mAnna()
  return targetCard({ mode, viewerId, ownerId: OWNER, member: subject, members, swapMemberId: null, swapStarted: true, closed: false, ...over })
}

const draw = (label: 'Spin my target' | 'Spin' | 'Spin again', name: string) => ({ kind: 'draw', label, name })
const set = (label: 'Set target' | 'Change', name: string) => ({ kind: 'set', label, name })
const LOCK_OTHER = "Locked because they've posted a board shot."
const LOCK_OWN = "Locked because you've posted a board shot."

type Row = [string, TargetViewMode, Viewer, Slot, State, Partial<Record<keyof Card, unknown>>, Partial<Parameters<typeof targetCard>[0]>?]

// --- memberName and orderCards ------------------------------------------------------------------------------------------

describe('memberName', () => {
  it('shows the viewer as "You", even when they have a display name', () => {
    expect(memberName(ME, ME, roster())).toBe('You')
    expect(memberName(ANNA, ANNA, roster())).toBe('You')
  })

  it('shows a display name as written, for anyone but the viewer', () => {
    expect(memberName(ANNA, ME, roster())).toBe('Anna')
    expect(memberName(ANNA, OWNER, roster())).toBe('Anna')
  })

  it('shows a null display name as "Member N", N the 1-based joined_at rank across all members, the creator being Member 1', () => {
    expect(memberName(OWNER, ME, roster())).toBe('Member 1')
    expect(memberName(ME, OWNER, roster())).toBe('Member 2')
    expect(memberName(BEN, ME, roster())).toBe('Member 4')
  })

  it('numbers by joined_at, not by the order the list arrives in, and counts members who have a name', () => {
    const shuffled = [mBen(), mMe(), mOwner(), mAnna()]
    expect(memberName(BEN, OWNER, shuffled)).toBe('Member 4') // Anna holds rank 3 even though she is named
    expect(memberName(ME, OWNER, shuffled)).toBe('Member 2')
  })

  // DL-0055: the username is the fallback before "Member N".
  it('falls back to the username when there is no display name, and prefers the display name over it', () => {
    const list = [member(OWNER, null, 0, { username: 'olga' }), mMe(), member(ANNA, 'Anna', 20, { username: 'anna_k' }), mBen()]
    expect(memberName(OWNER, ME, list)).toBe('olga')
    expect(memberName(ANNA, ME, list)).toBe('Anna')
    expect(memberName(OWNER, OWNER, list)).toBe('You')
  })

  it('treats a blank display name as none and falls through to the username', () => {
    expect(memberName(ANNA, ME, [member(ANNA, '  ', 20, { username: 'anna_k' })])).toBe('anna_k')
  })

  it('keeps "Member N" only when there is neither a display name nor a username', () => {
    const list = [member(OWNER, null, 0, { username: 'olga' }), mMe(), mAnna(), mBen()]
    expect(memberName(BEN, ME, list)).toBe('Member 4')
    expect(memberName(ME, OWNER, list)).toBe('Member 2')
  })

  it('gives the same "Member N" to every viewer (spec default 3)', () => {
    expect([OWNER, ANNA, BEN].map((v) => memberName(ME, v, roster()))).toEqual(['Member 2', 'Member 2', 'Member 2'])
  })
})

describe('orderCards', () => {
  it('puts the viewer first, then the others by joined_at ascending', () => {
    const shuffled = [mBen(), mMe(), mOwner(), mAnna()]
    expect(orderCards(shuffled, ANNA).map((m) => m.userId)).toEqual([ANNA, OWNER, ME, BEN])
    expect(orderCards(shuffled, BEN).map((m) => m.userId)).toEqual([BEN, OWNER, ME, ANNA])
  })

  it('keeps plain joined_at order when the viewer is the first to have joined', () => {
    expect(orderCards(roster(), OWNER).map((m) => m.userId)).toEqual([OWNER, ME, ANNA, BEN])
  })

  it('does not mutate the list it is given and returns every member once', () => {
    const list = [mAnna(), mOwner()]
    const before = structuredClone(list)
    const ordered = orderCards(list, ANNA)
    expect(list).toEqual(before)
    expect(ordered).toHaveLength(2)
  })
})

// --- targetCard: the §3 matrix ------------------------------------------------------------------------------------------

describe('targetCard names', () => {
  it('names the viewer\'s card "You", a named member by name and an unnamed one "Member N"', () => {
    expect(card('spin', 'member', 'own', 'null').name).toBe('You')
    expect(card('spin', 'member', 'other', 'null').name).toBe('Anna')
    expect(card('spin', 'member', 'other', 'null', { member: member(BEN, null, 30) }).name).toBe('Member 4')
  })
})

describe('targetCard, spin mode (viewer creator or member)', () => {
  const rows: Row[] = [
    ['member, own card, no target: waits and may spin', 'spin', 'member', 'own', 'null',
      { target: null, waiting: 'Waiting for your target', hint: null, how: null, action: draw('Spin my target', 'Spin my target'), locked: null }],
    ['member, own card, target set: "spun", no button', 'spin', 'member', 'own', 'set', { target: T, waiting: null, how: 'spun', action: null, locked: null }],
    ['member, own card, locked: "spun", no button, no lock line (creator only)', 'spin', 'member', 'own', 'locked', { target: T, how: 'spun', action: null, locked: null }],
    ['member, other card, no target', 'spin', 'member', 'other', 'null', { target: null, waiting: 'No target yet', how: null, hint: null, action: null, locked: null }],
    ['member, other card, set', 'spin', 'member', 'other', 'set', { target: T, waiting: null, how: 'spun', action: null, locked: null }],
    ['member, other card, locked: no lock line for a member', 'spin', 'member', 'other', 'locked', { target: T, how: 'spun', action: null, locked: null }],
    ['creator, other card, no target: Spin', 'spin', 'creator', 'other', 'null',
      { target: null, waiting: 'No target yet', how: null, action: draw('Spin', 'Spin for Anna'), locked: null }],
    ['creator, own card, no target: Spin my target', 'spin', 'creator', 'own', 'null',
      { target: null, waiting: 'Waiting for your target', action: draw('Spin my target', 'Spin my target') }],
    ['creator, other card, set, not locked: Spin again', 'spin', 'creator', 'other', 'set',
      { target: T, waiting: null, how: 'spun', action: draw('Spin again', 'Spin again for Anna'), locked: null }],
    ['creator, own card, set, not locked: Spin again for you', 'spin', 'creator', 'own', 'set',
      { target: T, how: 'spun', action: draw('Spin again', 'Spin again for you'), locked: null }],
    ['creator, other card, locked: lock line and no Spin again', 'spin', 'creator', 'other', 'locked',
      { target: T, how: 'spun', action: null, locked: LOCK_OTHER }],
    ['creator, own card, locked: own wording', 'spin', 'creator', 'own', 'locked', { target: T, how: 'spun', action: null, locked: LOCK_OWN }],
  ]

  it.each(rows)('%s', (_n, mode, viewer, slot, state, expected, over) => {
    expect(card(mode, viewer, slot, state, over)).toMatchObject(expected)
  })
})

describe('targetCard, creator mode (the creator sets each target)', () => {
  const rows: Row[] = [
    ['creator, other card, no target: Set target', 'creator', 'creator', 'other', 'null',
      { target: null, waiting: 'No target yet', how: null, hint: null, action: set('Set target', 'Set target for Anna'), locked: null }],
    ['creator, own card, no target: "Waiting for your target" and Set target for you', 'creator', 'creator', 'own', 'null',
      { target: null, waiting: 'Waiting for your target', hint: null, action: set('Set target', 'Set target for you') }],
    ['creator, other card, set: "set by you" and Change', 'creator', 'creator', 'other', 'set',
      { target: T, waiting: null, how: 'set by you', action: set('Change', 'Change target for Anna'), locked: null }],
    ['creator, own card, set: "set by you" and Change target for you', 'creator', 'creator', 'own', 'set',
      { how: 'set by you', action: set('Change', 'Change target for you') }],
    ['creator, other card, locked: lock line and no Change', 'creator', 'creator', 'other', 'locked',
      { target: T, how: 'set by you', action: null, locked: LOCK_OTHER }],
    ['creator, own card, locked: own lock wording', 'creator', 'creator', 'own', 'locked', { how: 'set by you', action: null, locked: LOCK_OWN }],
    ['member, own card, no target: waits, with the hint and no button', 'creator', 'member', 'own', 'null',
      { target: null, waiting: 'Waiting for your target', hint: "The board's creator sets it.", how: null, action: null, locked: null }],
    ['member, own card, set: "set by the creator", no hint', 'creator', 'member', 'own', 'set',
      { target: T, waiting: null, hint: null, how: 'set by the creator', action: null, locked: null }],
    ['member, own card, locked: same, and no lock line', 'creator', 'member', 'own', 'locked',
      { target: T, hint: null, how: 'set by the creator', action: null, locked: null }],
    ['member, other card, no target: no hint', 'creator', 'member', 'other', 'null',
      { target: null, waiting: 'No target yet', hint: null, how: null, action: null, locked: null }],
    ['member, other card, set', 'creator', 'member', 'other', 'set', { target: T, how: 'set by the creator', action: null, locked: null }],
    ['member, other card, locked', 'creator', 'member', 'other', 'locked', { target: T, how: 'set by the creator', action: null, locked: null }],
  ]

  it.each(rows)('%s', (_n, mode, viewer, slot, state, expected, over) => {
    expect(card(mode, viewer, slot, state, over)).toMatchObject(expected)
  })
})

describe('targetCard, self mode (members spin their own)', () => {
  const rows: Row[] = [
    ['own card, no target: Spin my target and no waiting text', 'self', 'member', 'own', 'null',
      { target: null, waiting: null, how: null, hint: null, action: draw('Spin my target', 'Spin my target'), locked: null }],
    ['own card, set: "you spun it" and no button', 'self', 'member', 'own', 'set', { target: T, how: 'you spun it', action: null, locked: null }],
    ['own card, locked: same', 'self', 'member', 'own', 'locked', { target: T, how: 'you spun it', action: null, locked: null }],
    ['creator\'s own card behaves like any member\'s own card', 'self', 'creator', 'own', 'null', { waiting: null, action: draw('Spin my target', 'Spin my target') }],
    ['other card, no target', 'self', 'member', 'other', 'null', { target: null, waiting: 'No target yet', how: null, action: null, locked: null }],
    ['other card, set: "spun", not "you spun it"', 'self', 'member', 'other', 'set', { target: T, how: 'spun', action: null, locked: null }],
    ['other card, locked: no lock line', 'self', 'member', 'other', 'locked', { target: T, how: 'spun', action: null, locked: null }],
    ['creator sees another member\'s empty card with no Spin (members spin their own)', 'self', 'creator', 'other', 'null',
      { waiting: 'No target yet', action: null }],
    ['creator sees another member\'s locked card with no lock line and no Spin again', 'self', 'creator', 'other', 'locked',
      { how: 'spun', action: null, locked: null }],
  ]

  it.each(rows)('%s', (_n, mode, viewer, slot, state, expected, over) => {
    expect(card(mode, viewer, slot, state, over)).toMatchObject(expected)
  })
})

describe('targetCard, swap mode (Blind Swap)', () => {
  const rows: Row[] = [
    ['own card before the swap starts: "Waiting for the swap", no hint', 'swap', 'member', 'own', 'null',
      { target: null, waiting: 'Waiting for the swap', hint: null, how: null, action: null, locked: null }, { swapStarted: false }],
    ['own card after the start: "Waiting for your target" and the hint', 'swap', 'member', 'own', 'null',
      { target: null, waiting: 'Waiting for your target', hint: 'Another member is spinning it.', how: null, action: null, locked: null }],
    ['own card, set: "spun", never "you spun it"', 'swap', 'member', 'own', 'set', { target: T, waiting: null, hint: null, how: 'spun', action: null }],
    ['own card, locked: "spun", no lock line', 'swap', 'member', 'own', 'locked', { target: T, how: 'spun', action: null, locked: null }],
    ['creator\'s own card, before the start', 'swap', 'creator', 'own', 'null', { waiting: 'Waiting for the swap', action: null }, { swapStarted: false }],
    ['creator\'s own card, after the start', 'swap', 'creator', 'own', 'null', { waiting: 'Waiting for your target', hint: 'Another member is spinning it.' }],
    ['the member the viewer spins for, no target: the panel owns the button, the card has none', 'swap', 'member', 'other', 'null',
      { target: null, waiting: 'No target yet', how: null, action: null, locked: null }, { swapMemberId: ANNA }],
    ['the member the viewer spins for, set: "you spun it"', 'swap', 'member', 'other', 'set', { target: T, how: 'you spun it', action: null }, { swapMemberId: ANNA }],
    ['any other member, no target', 'swap', 'member', 'other', 'null', { waiting: 'No target yet', how: null, action: null, locked: null }, { swapMemberId: BEN }],
    ['any other member, set: "spun"', 'swap', 'member', 'other', 'set', { target: T, how: 'spun', action: null }, { swapMemberId: BEN }],
    ['before the start no card is anyone\'s recipient: other card reads "No target yet"', 'swap', 'member', 'other', 'null',
      { waiting: 'No target yet', action: null }, { swapStarted: false, swapMemberId: null }],
    ['creator viewing another member, locked: no lock line, no action (swap targets are never re-spun)', 'swap', 'creator', 'other', 'locked',
      { target: T, how: 'spun', action: null, locked: null }, { swapMemberId: BEN }],
    ['creator who spins for Anna sees "you spun it" on her set card', 'swap', 'creator', 'other', 'set', { how: 'you spun it', action: null }, { swapMemberId: ANNA }],
  ]

  it.each(rows)('%s', (_n, mode, viewer, slot, state, expected, over) => {
    expect(card(mode, viewer, slot, state, over)).toMatchObject(expected)
  })

  it('"you spun it" appears only on the card of the member the viewer spins for', () => {
    const members = roster().map((m) => ({ ...m, targetText: T }))
    const hows = members.map((m) =>
      targetCard({ mode: 'swap', viewerId: ME, ownerId: OWNER, member: m, members, swapMemberId: ANNA, swapStarted: true, closed: false }).how,
    )
    expect(hows).toEqual(['spun', 'spun', 'you spun it', 'spun']) // OWNER, ME, ANNA, BEN
  })

  it('never names who spun a target: no card text mentions a spinner or "by"', () => {
    const members = roster().map((m) => ({ ...m, targetText: T }))
    for (const swapMemberId of [null, ANNA, BEN]) {
      for (const m of members) {
        const c = targetCard({ mode: 'swap', viewerId: ME, ownerId: OWNER, member: m, members, swapMemberId, swapStarted: true, closed: false })
        expect(JSON.stringify(c)).not.toMatch(/spun by|spinner|by (you|anna|member)/i)
      }
    }
  })
})

describe('targetCard on a closed Board', () => {
  const modes: TargetViewMode[] = ['spin', 'creator', 'self', 'swap']

  it.each(modes)('%s: a null target reads "No target" with no action, hint or lock line, for the creator and for a member', (mode) => {
    for (const viewer of ['creator', 'member'] as const) {
      for (const slot of ['own', 'other'] as const) {
        expect(card(mode, viewer, slot, 'null', { closed: true })).toMatchObject({ target: null, waiting: 'No target', hint: null, action: null, locked: null })
      }
    }
  })

  it.each(modes)('%s: a set or locked target keeps its text and how line but loses every action and the lock line', (mode) => {
    for (const state of ['set', 'locked'] as const) {
      const c = card(mode, 'creator', 'other', state, { closed: true })
      expect(c.target).toBe(T)
      expect(c.how).not.toBeNull()
      expect(c).toMatchObject({ action: null, locked: null, hint: null })
    }
  })

  it('an open Board still offers the action the closed one hides (the matching case)', () => {
    expect(card('spin', 'creator', 'other', 'null', { closed: false }).action).not.toBeNull()
  })
})

describe('targetCard purity', () => {
  it('does not mutate the member or the list it is given', () => {
    const members = roster()
    const before = structuredClone(members)
    targetCard({ mode: 'spin', viewerId: OWNER, ownerId: OWNER, member: mAnna(), members, swapMemberId: null, swapStarted: false, closed: false })
    expect(members).toEqual(before)
  })
})

// --- swapPanel -------------------------------------------------------------------------------------------------------------

const START_LINE = 'When everyone has joined, start the swap. Each member then spins a target for someone else, and joining closes.'
const WAIT_LINE = "The swap starts when the board's creator is ready. Then you spin a target for another member."

function panel(viewer: Viewer, over: Partial<Parameters<typeof swapPanel>[0]> = {}) {
  return swapPanel({
    viewerId: viewer === 'creator' ? OWNER : ME, ownerId: OWNER, members: roster(), swapStarted: false, swapMemberId: null, closed: false, ...over,
  })
}

describe('swapPanel before the swap starts', () => {
  it('creator with 2 or more members: the start line and an enabled Start the swap', () => {
    expect(panel('creator')).toEqual({ kind: 'start', line: START_LINE, button: 'Start the swap', disabled: false, reason: null })
    expect(panel('creator', { members: roster().slice(0, 2) })).toMatchObject({ kind: 'start', disabled: false, reason: null })
  })

  it('creator alone: the button is disabled and the reason says why', () => {
    expect(panel('creator', { members: roster().slice(0, 1) })).toEqual({
      kind: 'start', line: START_LINE, button: 'Start the swap', disabled: true, reason: 'You need at least 2 members to start the swap.',
    })
  })

  it('a member: only the wait line, no button', () => {
    const p = panel('member')
    expect(p).toEqual({ kind: 'wait', line: WAIT_LINE })
    expect(p).not.toHaveProperty('button')
  })

  it('a member sees the wait line even when the creator is alone with them (never a Start button)', () => {
    expect(panel('member', { members: roster().slice(0, 2) })?.kind).toBe('wait')
  })

  it('confirm line counts the members who will swap', () => {
    expect(swapConfirmLine(3)).toBe('3 members will swap. Nobody can join after this.')
    expect(swapConfirmLine(2)).toBe('2 members will swap. Nobody can join after this.')
  })
})

describe('swapPanel after the swap starts', () => {
  const started = (viewer: Viewer, swapMemberId: string | null, members = roster()) => panel(viewer, { swapStarted: true, swapMemberId, members })

  it('spinner to do: Spin a target for the recipient, with the line that they will not see who spun', () => {
    expect(started('member', ANNA)).toEqual({ kind: 'spin', line: "Anna won't see who spun it.", button: 'Spin a target for Anna', memberId: ANNA })
  })

  it('names an unnamed recipient "Member N"', () => {
    expect(started('member', BEN)).toMatchObject({ button: 'Spin a target for Member 4', line: "Member 4 won't see who spun it.", memberId: BEN })
  })

  it('the creator spins too once the swap started, and never sees Start the swap again', () => {
    expect(started('creator', ANNA)).toMatchObject({ kind: 'spin', button: 'Spin a target for Anna' })
  })

  it('spinner done: the recipient already has a target', () => {
    const members = roster().map((m) => (m.userId === ANNA ? { ...m, targetText: T } : m))
    expect(started('member', ANNA, members)).toEqual({ kind: 'done', line: "You spun Anna's target." })
  })

  it('a recipient who has a target is not offered another spin (the matching case)', () => {
    const members = roster().map((m) => (m.userId === ANNA ? { ...m, targetText: T } : m))
    expect(started('member', ANNA, members)).not.toHaveProperty('button')
  })

  it('recipient left: started but the viewer has no pairing', () => {
    expect(started('member', null)).toEqual({ kind: 'left', line: 'The member you were spinning for left the board.' })
    expect(started('creator', null)?.kind).toBe('left')
  })

  it('the panel never says who spun for the viewer, only whom the viewer spun for', () => {
    const members = roster().map((m) => ({ ...m, targetText: T }))
    for (const p of [started('member', ANNA, members), started('member', ANNA), started('member', null)]) {
      expect(JSON.stringify(p)).not.toMatch(/spun (it )?by|spinner|spinning it/i)
    }
  })
})

describe('swapPanel on a closed Board', () => {
  it('closed before the start: one line for the creator and for a member', () => {
    const line = 'This board closed before the swap started.'
    expect(panel('creator', { closed: true })).toEqual({ kind: 'closed', line })
    expect(panel('member', { closed: true })).toEqual({ kind: 'closed', line })
  })

  it('closed after the start: the panel is hidden', () => {
    for (const viewer of ['creator', 'member'] as const) {
      expect(panel(viewer, { closed: true, swapStarted: true, swapMemberId: ANNA })).toBeNull()
      expect(panel(viewer, { closed: true, swapStarted: true, swapMemberId: null })).toBeNull()
    }
  })
})

// --- Errors and copy -----------------------------------------------------------------------------------------------------

describe('targetErrorCopy', () => {
  it.each([
    ['not_allowed', 'target', "You can't change this target. The page now shows the latest."],
    ['locked', 'target', 'This target is set now. The page now shows it.'],
    ['invalid', 'target', "That target can't be used. Choose another."],
    ['unavailable', 'target', "Couldn't set the target. Try again in a moment."],
    ['offline', 'target', "You're offline. Try again when you're back online."],
    ['thrown', 'target', "Couldn't save. Try again in a moment."],
    ['not_allowed', 'start', 'Only the board\'s creator can start the swap.'],
    ['locked', 'start', 'The swap has already started.'],
    ['invalid', 'start', 'Members changed. Reload the page and start again.'],
    ['unavailable', 'start', "Couldn't start the swap. Try again in a moment."],
    ['offline', 'start', "You're offline, so the swap didn't start."],
    ['thrown', 'start', "Couldn't start the swap. Try again in a moment."],
  ] as const)('%s while %s', (error, action, copy) => {
    expect(targetErrorCopy(error, action)).toBe(copy)
  })

  it('never shows an error code to the user', () => {
    for (const e of ['not_allowed', 'locked', 'invalid', 'unavailable', 'offline', 'thrown'] as const) {
      for (const a of ['target', 'start'] as const) expect(targetErrorCopy(e, a)).not.toMatch(/_|42501|P0001|target_locked|swap_started/)
    }
  })
})

// Every static string of design spec B5 §5 (member cards and swap panel), checked by value.
const SPEC_STRINGS = [
  'Targets', 'You', 'Target:', 'Waiting for your target', 'Waiting for the swap', 'No target yet', 'No target',
  "The board's creator sets it.", 'Another member is spinning it.', 'spun', 'set by you', 'set by the creator', 'you spun it',
  "Locked because they've posted a board shot.", "Locked because you've posted a board shot.",
  'Spin my target', 'Spin', 'Spin again', 'Set target', 'Change', 'Spinning…',
  'Choose a target', 'Save', 'Saving…', 'Cancel', 'Choose a target first.',
  'When everyone has joined, start the swap. Each member then spins a target for someone else, and joining closes.',
  'Start the swap', 'You need at least 2 members to start the swap.', 'Start now', 'Starting…',
  "The swap starts when the board's creator is ready. Then you spin a target for another member.",
  'The member you were spinning for left the board.', 'This board closed before the swap started.', 'The swap has started.',
  "You can't change this target. The page now shows the latest.", 'This target is set now. The page now shows it.',
  "That target can't be used. Choose another.", "Couldn't set the target. Try again in a moment.",
  "You're offline. Try again when you're back online.", "Couldn't save. Try again in a moment.",
  "Only the board's creator can start the swap.", 'The swap has already started.', 'Members changed. Reload the page and start again.',
  "Couldn't start the swap. Try again in a moment.", "You're offline, so the swap didn't start.",
]

function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v]
  if (Array.isArray(v)) return v.flatMap(strings)
  if (typeof v === 'object' && v !== null) return Object.values(v).flatMap(strings)
  return []
}

describe('MEMBER_TARGETS_COPY', () => {
  it('holds every static string of the spec, spelled exactly', () => {
    const have = new Set(strings(MEMBER_TARGETS_COPY))
    expect(SPEC_STRINGS.filter((s) => !have.has(s))).toEqual([])
  })

  it('uses no emoji', () => {
    expect(strings(MEMBER_TARGETS_COPY).length).toBeGreaterThan(0)
    for (const s of strings(MEMBER_TARGETS_COPY)) expect(s).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})
