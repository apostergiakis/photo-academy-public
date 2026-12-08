import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { TargetMember, TargetViewMode } from '@/domains/challenges/domain/member-targets-model'
import type { SpinDeck } from '@/domains/challenges/domain/spin-decks'

// B5 rework R2, static UI tests (design spec B5 §3, §4, §6, §9). Initial server render only, no DOM: the client components
// run no effects and no events here. The first render of MemberTargets, DisplayNameField and BoardForm is pinned; what cannot
// be seen in a static render is listed at the bottom for the verifier to check by hand.
// Characterisation unless stated: most of these pass on the current code. Red on purpose: the persistent alert region in
// MemberTargets and the maxlength on the display name input.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
}))
// The form's first render is Weekly + Same. Blind Swap and Separate are states the user reaches by clicking, so the
// initial state is forced here instead.
const form = vi.hoisted(() => ({ force: {} as Record<string, unknown> }))
vi.mock('@/domains/challenges/domain/board-form-model', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/domains/challenges/domain/board-form-model')>()
  return { ...actual, initialBoardForm: (...a: Parameters<typeof actual.initialBoardForm>) => ({ ...actual.initialBoardForm(...a), ...form.force }) }
})
const { MemberTargets } = await import('@/domains/challenges/ui/MemberTargets')
const { BoardForm } = await import('@/domains/challenges/ui/BoardForm')
const { DisplayNameField } = await import('@/domains/identity/ui/DisplayNameField')

const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const plain = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const tags = (html: string, tag: string) =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i').exec(attrs)?.[1]
const button = (html: string, name: string) => tags(html, 'button').find((b) => (attr(b.attrs, 'aria-label') ?? plain(b.inner)) === name)
const idText = (html: string, id: string) => {
  const el = new RegExp(`<(\\w+)\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</\\1>`).exec(html)
  return el ? plain(el[2] ?? '') : undefined
}

// --- MemberTargets ---------------------------------------------------------------------------------------------------------

const OWNER = '00000000-0000-4000-8000-0000000000a1' // Member 1
const ME = '00000000-0000-4000-8000-0000000000a2' // Member 2
const ANNA = '00000000-0000-4000-8000-0000000000a3' // "Anna", joined last
const BOARD = '33333333-3333-4333-8333-333333333333'
const member = (userId: string, displayName: string | null, minute: number, over: Partial<TargetMember> = {}): TargetMember => ({
  userId, username: null, displayName, joinedAt: `2026-10-17T09:${String(minute).padStart(2, '0')}:00.000Z`, targetText: null, hasShot: false, ...over,
})
const POOL = [{ title: 'Colours', prompts: [{ ref: 'colours/red', text: 'Find red' }] }]
const noop = async () => ({ ok: true as const })

function render(
  mode: TargetViewMode,
  viewerId: string,
  members: TargetMember[],
  over: { swapStarted?: boolean; swapMemberId?: string | null; closed?: boolean; pool?: typeof POOL } = {},
) {
  return renderToStaticMarkup(
    createElement(MemberTargets, {
      boardId: BOARD, mode, viewerId, ownerId: OWNER, members, swapStarted: false, swapMemberId: null, closed: false, pool: [],
      actions: { draw: noop, set: noop, start: noop }, ...over,
    }),
  )
}
const trio = (over: Record<string, Partial<TargetMember>> = {}) => [
  member(OWNER, null, 0, over[OWNER]), member(ME, null, 10, over[ME]), member(ANNA, 'Anna', 20, over[ANNA]),
]
const cards = (html: string) => tags(html, 'li').map((li) => ({ ...li, name: plain(tags(li.inner, 'h3')[0]?.inner ?? '') }))

describe('MemberTargets: structure', () => {
  const html = render('spin', ME, trio({ [ANNA]: { targetText: 'Find red' } }))

  it('is a section labelled by its h2 "Targets"', () => {
    const section = tags(html, 'section')[0]!
    expect(attr(section.attrs, 'aria-labelledby')).toBe('targets-heading')
    expect(idText(html, 'targets-heading')).toBe('Targets')
  })

  it("renders the viewer's own card first as \"You\", then the others by joined_at", () => {
    expect(cards(html).map((c) => c.name)).toEqual(['You', 'Member 1', 'Anna'])
  })

  it('the creator sees their own card first even though they joined first, and a later member is still last', () => {
    expect(cards(render('spin', OWNER, trio())).map((c) => c.name)).toEqual(['You', 'Member 2', 'Anna'])
    expect(cards(render('spin', ANNA, trio())).map((c) => c.name)).toEqual(['You', 'Member 1', 'Member 2'])
  })

  it('has a polite status region for announcements', () => {
    const status = tags(html, 'p').find((p) => attr(p.attrs, 'role') === 'status')
    expect(status).toBeDefined()
    expect(attr(status!.attrs, 'aria-atomic')).toBe('true')
  })

  // R2: a live region has to exist before its text does, so a failed draw is announced. The card and the swap panel mount
  // their alert only when an error exists today; this asks for an always-present empty region (as DisplayNameField has).
  it('has an error alert region in the markup before any error exists', () => {
    expect(html).toMatch(/<(p|div)\b[^>]*role="alert"[^>]*><\/\1>/)
  })

  it('renders no error text and no editor on the first render (the negative twin of the alert region)', () => {
    const t = plain(html)
    expect(t).not.toMatch(/Couldn't|You can't change|offline/)
    expect(html).not.toContain('<select')
  })

  it('renders member names as text, never markup', () => {
    const evil = render('spin', ME, [member(OWNER, null, 0), member(ME, null, 10), member(ANNA, '<script>alert(1)</script>', 20)])
    expect(evil).not.toContain('<script')
    expect(text(evil)).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })
})

describe('MemberTargets: one representative card per mode', () => {
  it('spin, a member with no target: "Waiting for your target" and a "Spin my target" button on their own card only', () => {
    const html = render('spin', ME, trio())
    const [own, ...others] = cards(html)
    expect(plain(own!.inner)).toContain('Waiting for your target')
    expect(button(own!.inner, 'Spin my target')).toBeDefined()
    for (const o of others) {
      expect(plain(o.inner)).toContain('No target yet')
      expect(tags(o.inner, 'button')).toEqual([])
    }
  })

  it('spin, the creator looking at a member with a target: "spun" and "Spin again for Anna"; no button where no target is allowed to change', () => {
    const html = render('spin', OWNER, trio({ [ANNA]: { targetText: 'Find red' } }))
    const anna = cards(html).find((c) => c.name === 'Anna')!
    expect(plain(anna.inner)).toContain('Find red')
    expect(plain(anna.inner)).toContain('spun')
    expect(button(anna.inner, 'Spin again for Anna')).toBeDefined()
  })

  it('spin, a member who posted a board Shot: the creator sees the lock line and no Spin again', () => {
    const html = render('spin', OWNER, trio({ [ANNA]: { targetText: 'Find red', hasShot: true } }))
    const anna = cards(html).find((c) => c.name === 'Anna')!
    expect(plain(anna.inner)).toContain("Locked because they've posted a board shot.")
    expect(button(anna.inner, 'Spin again for Anna')).toBeUndefined()
  })

  it('creator mode, the creator: "Set target for Anna", and "Change target for Anna" once set', () => {
    const open = cards(render('creator', OWNER, trio(), { pool: POOL })).find((c) => c.name === 'Anna')!
    expect(button(open.inner, 'Set target for Anna')).toBeDefined()
    const set = cards(render('creator', OWNER, trio({ [ANNA]: { targetText: 'Find red' } }), { pool: POOL })).find((c) => c.name === 'Anna')!
    expect(button(set.inner, 'Change target for Anna')).toBeDefined()
    expect(plain(set.inner)).toContain('set by you')
  })

  it('creator mode, a member with no target: the hint "The board\'s creator sets it." and no button', () => {
    const own = cards(render('creator', ME, trio(), { pool: [] }))[0]!
    expect(plain(own.inner)).toContain("The board's creator sets it.")
    expect(tags(own.inner, 'button')).toEqual([])
  })

  it('self mode, a member with no target: "Spin my target" and no "Waiting for your target" line', () => {
    const own = cards(render('self', ME, trio()))[0]!
    expect(button(own.inner, 'Spin my target')).toBeDefined()
    expect(plain(own.inner)).not.toContain('Waiting for your target')
  })

  it('self mode, the creator has no button on another member card (members spin their own)', () => {
    const anna = cards(render('self', OWNER, trio())).find((c) => c.name === 'Anna')!
    expect(tags(anna.inner, 'button')).toEqual([])
  })

  it('swap, before the start: "Waiting for the swap" on the member own card', () => {
    const own = cards(render('swap', ME, trio()))[0]!
    expect(plain(own.inner)).toContain('Waiting for the swap')
  })

  it('closed Board: no action button and "No target" on a card without a target', () => {
    const html = render('spin', OWNER, trio({ [ANNA]: { targetText: 'Find red' } }), { closed: true })
    expect(tags(html, 'button')).toEqual([])
    expect(plain(cards(html)[0]!.inner)).toContain('No target')
  })
})

describe('MemberTargets: the Blind Swap panel', () => {
  const start = (html: string) => button(html, 'Start the swap')

  it('with fewer than 2 members the creator Start button is aria-disabled and described by the reason', () => {
    const html = render('swap', OWNER, [member(OWNER, null, 0)])
    const b = start(html)!
    expect(b).toBeDefined()
    expect(attr(b.attrs, 'aria-disabled')).toBe('true')
    expect(b.attrs).not.toMatch(/(?:^|\s)disabled(?:=|\s|$)/) // aria-disabled keeps it focusable
    const reason = attr(b.attrs, 'aria-describedby')
    expect(reason).toBeTruthy()
    expect(idText(html, reason!)).toBe('You need at least 2 members to start the swap.')
  })

  it('with 2 members the Start button is enabled and has no reason (the positive twin)', () => {
    const html = render('swap', OWNER, [member(OWNER, null, 0), member(ME, null, 10)])
    const b = start(html)!
    expect(b).toBeDefined()
    expect(attr(b.attrs, 'aria-disabled')).toBeUndefined()
    expect(attr(b.attrs, 'aria-describedby')).toBeUndefined()
    expect(plain(html)).not.toContain('You need at least 2 members')
  })

  it('a member sees the wait line and no Start button', () => {
    const html = render('swap', ME, trio())
    expect(plain(html)).toContain("The swap starts when the board's creator is ready.")
    expect(start(html)).toBeUndefined()
  })

  it('once started, the member sees "Spin a target for Anna" and the line that Anna will not see who spun it', () => {
    const html = render('swap', ME, trio(), { swapStarted: true, swapMemberId: ANNA })
    expect(button(html, 'Spin a target for Anna')).toBeDefined()
    expect(plain(html)).toContain("Anna won't see who spun it.")
    expect(start(html)).toBeUndefined()
  })

  it('no panel on a spin Board', () => {
    const html = render('spin', OWNER, trio())
    expect(html).not.toContain('swap-panel')
    expect(start(html)).toBeUndefined()
  })
})

// --- DisplayNameField ------------------------------------------------------------------------------------------------------

describe('DisplayNameField', () => {
  const field = (saved: string | null, loadError = false) =>
    renderToStaticMarkup(createElement(DisplayNameField, { saved, loadError, action: async () => ({ status: 'idle' as const }) }))

  const input = (html: string) => tags(html, 'input').find((i) => attr(i.attrs, 'name') === 'displayName')!
  /** The accessible name: a <label for>, or the element aria-labelledby points at. */
  const nameOf = (html: string, i: { attrs: string }) => {
    const id = attr(i.attrs, 'id')
    const label = id ? tags(html, 'label').find((l) => attr(l.attrs, 'for') === id) : undefined
    if (label) return plain(label.inner)
    const by = attr(i.attrs, 'aria-labelledby')
    return by ? idText(html, by) : attr(i.attrs, 'aria-label')
  }

  it('is a section with the h2 "Name on boards" and an input named by it', () => {
    const html = field('Ada')
    expect(plain(tags(html, 'h2')[0]!.inner)).toBe('Name on boards')
    expect(nameOf(html, input(html))).toBe('Name on boards')
  })

  it('describes the input with the hint "Members of your boards see this name."', () => {
    const html = field('Ada')
    const hint = attr(input(html).attrs, 'aria-describedby')!.split(' ').map((id) => idText(html, id)).join(' ')
    expect(hint).toContain('Members of your boards see this name.')
  })

  // R2: the database CHECK allows 30 characters, so the field stops typing there (red: no maxlength today).
  it('limits typing to 30 characters', () => {
    expect(attr(input(field('Ada')).attrs, 'maxlength')).toBe('30')
  })

  it('shows the current name as the value, and an empty value when there is none', () => {
    expect(attr(input(field('Ada')).attrs, 'value')).toBe('Ada')
    expect(attr(input(field(null)).attrs, 'value') ?? '').toBe('')
  })

  it('escapes a stored name rather than rendering markup', () => {
    const html = field('"><script>alert(1)</script>')
    expect(html).not.toContain('<script>alert')
  })

  it('has a Save button and a persistent status and alert region', () => {
    const html = field('Ada')
    expect(button(html, 'Save')).toBeDefined()
    expect(tags(html, 'p').some((p) => attr(p.attrs, 'role') === 'status')).toBe(true)
    expect(tags(html, 'p').some((p) => attr(p.attrs, 'role') === 'alert')).toBe(true)
  })

  it('a load error disables the field and the alert says so; a normal load shows no error (negative twin)', () => {
    const bad = field(null, true)
    expect(attr(input(bad).attrs, 'disabled')).toBeDefined()
    expect(plain(bad)).toContain("Couldn't load your name. Reload the page.")
    expect(plain(field('Ada'))).not.toContain("Couldn't load")
  })
})

// --- BoardForm -------------------------------------------------------------------------------------------------------------

describe('BoardForm: Challenge and assign options', () => {
  const decks: SpinDeck[] = [{ slug: 'colours', title: 'Colours', summary: 's', kind: 'prompt', prompts: [{ key: 'red', text: 'Find red' }] }]
  const renderForm = (force: Record<string, unknown>) => {
    form.force = force
    try {
      return renderToStaticMarkup(createElement(BoardForm, { decks, nowIso: '2026-10-17T09:00:00.000Z', create: async () => ({ ok: false as const, error: 'server_error' as const }) }))
    } finally {
      form.force = {}
    }
  }
  // Fieldsets nest (assign inside Challenge), so each one is read from its own opening tag to the next closing tag.
  const group = (html: string, legend: string) =>
    html
      .split('<fieldset')
      .slice(1)
      .map((part) => ({ inner: part.slice(0, part.indexOf('</fieldset>')) }))
      .find((f) => plain(tags(f.inner, 'legend')[0]?.inner ?? '') === legend)
  const radios = (html: string, name: string) => tags(html, 'input').filter((i) => attr(i.attrs, 'type') === 'radio' && attr(i.attrs, 'name') === name)

  it('Separate: a Challenge fieldset with two radios, Separate checked, and a nested "How targets are set" fieldset with three assign radios', () => {
    const html = renderForm({ challenge: 'separate', assign: 'spin' })
    const challenge = group(html, 'Challenge')!
    expect(challenge).toBeDefined()
    const cr = radios(challenge.inner, 'challenge')
    expect(cr).toHaveLength(2)
    expect(cr.map((r) => attr(r.attrs, 'checked') !== undefined)).toEqual([false, true]) // Same, Separate
    const assign = group(html, 'How targets are set')!
    expect(assign).toBeDefined()
    const ar = radios(assign.inner, 'assign')
    expect(ar).toHaveLength(3)
    const labels = tags(assign.inner, 'label').map((l) => plain(l.inner))
    expect(labels).toEqual(['Spin for each member, no repeats', "I'll set each member's target", 'Members spin their own on joining'])
    expect(ar.map((r) => attr(r.attrs, 'checked') !== undefined)).toEqual([true, false, false])
    expect(plain(assign.inner)).toContain('Each member gets a different target when they join.')
  })

  it('Separate hides the Target reel; Same shows it and no assign group (the negative and positive twins)', () => {
    expect(renderForm({ challenge: 'separate' })).not.toContain('aria-label="Target reel"')
    const same = renderForm({ challenge: 'same' })
    expect(same).toContain('aria-label="Target reel"')
    expect(group(same, 'How targets are set')).toBeUndefined()
    expect(radios(group(same, 'Challenge')!.inner, 'challenge').map((r) => attr(r.attrs, 'checked') !== undefined)).toEqual([true, false])
  })

  it('each assign choice shows its own helper when picked', () => {
    expect(plain(renderForm({ challenge: 'separate', assign: 'creator' }))).toContain('You choose each target from these decks on the board page.')
    expect(plain(renderForm({ challenge: 'separate', assign: 'self' }))).toContain('Each member spins once on the board page.')
  })

  it('Blind Swap: a read-only Challenge line "Separate per member" with the helper, no Challenge or assign radios, no reel', () => {
    const html = renderForm({ template: 'blind_swap', challenge: 'same' })
    expect(plain(html)).toContain('Challenge Separate per member You start the swap on the board page once everyone has joined.')
    expect(group(html, 'Challenge')).toBeUndefined()
    expect(radios(html, 'challenge')).toEqual([])
    expect(radios(html, 'assign')).toEqual([])
    expect(html).not.toContain('aria-label="Target reel"')
  })

  it('Blind Swap is one of the four Template radios (B7 adds Photo Bingo as the fourth)', () => {
    const t = radios(renderForm({}), 'template')
    expect(t).toHaveLength(4)
    expect(tags(group(renderForm({}), 'Template')?.inner ?? '', 'label').map((l) => plain(l.inner)).join(' ')).toContain('Blind Swap')
  })
})

// Not coverable statically; the verifier checks these by hand (spec §4, §9 "Manual verifier checks"):
//   - focus after a draw, set or swap refresh lands on the target (#target-<id>) or the swap done line, not on <body>;
//   - Escape closes the creator's inline editor and returns focus to its Change / Set target button;
//   - the editor's select takes focus when it opens; "Spin to pick" fills it and announces "Picked: ... Save to set it.";
//   - the swap confirm: Start the swap -> confirm text -> Cancel returns focus to Start the swap;
//   - an error alert is announced when a failed draw, set or start inserts it;
//   - the Name on boards form posts without JavaScript, and shows "Name saved." / "Name cleared. ..." after saving.
