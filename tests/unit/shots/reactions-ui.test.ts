import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { REACTION_COPY, reactionMessage, type ReactionPrompt, type ReactionState } from '@/domains/shots/domain/reactions'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import { ArchiveView, type ArchiveViewProps } from '@/domains/shots/ui/ArchiveView'
import { Lightbox, type LightboxProps } from '@/domains/shots/ui/Lightbox'
import { OwnerReactions } from '@/domains/shots/ui/OwnerReactions'
import { ReactionChips } from '@/domains/shots/ui/ReactionChips'
import { ThumbGrid, type WallItem } from '@/domains/shots/ui/ThumbGrid'
import { Wall } from '@/domains/shots/ui/Wall'

// E5 design spec §2, §3, §5, §6, §9 (UI half), rendered to static HTML. Pressing, pending, the message after an outcome and
// the no-JS post need a browser: the verifier checks them by hand (as for Report and the share switch).
//
// Contract the implementer must provide (props are the test-writer's proposal; keep the markup, reshape the props if needed):
//   domain/reactions.ts
//     REACTION_COPY: every §5 string by value (key names are free).
//     reactionMessage(state | { status: 'offline' }) -> null for idle/on/off, else { text, link: 'signIn' | 'backToEveryone' | null }.
//   ui/ReactionChips.tsx (client): { shotId; prompts: ReactionPrompt[]; pressed: string[] (the viewer's own keys); backHref: string
//     (the "Back to Everyone" target, model.back); action: (prev: ReactionState, fd: FormData) => Promise<ReactionState> }.
//     Renders <section aria-labelledby aria-describedby> > h2 "Leave feedback" + help p + ul of li, each li one <form> with hidden
//     shotId / promptKey / on ('1' when the chip is unpressed, '0' when pressed) and one <button type="submit" aria-pressed>.
//   ui/OwnerReactions.tsx (server): { feedback: ReactionPrompt[] | 'error' } (labels in the order given: the server already
//     orders them by the prompt file). [] renders nothing; 'error' renders the heading + the load-failed line + a "Try again" link.
//   ui/Lightbox.tsx new optional props: prompts (all prompts), myReactions (string[] | null: null/absent = unreadable, no chips),
//     feedback (ReactionPrompt[] | 'error'). Chips only when model.viewer is 'other' AND shot.is_shared AND NOT shot.is_hidden;
//     the owner section only when model.viewer is 'owner' (whatever the share state).
//   ui/ThumbGrid.tsx: WallItem.feedback?: true renders, inside the thumb link, an aria-hidden pill with the word "Feedback" and
//     a srOnly ". Has feedback" after the img (or after the unavailable tile's name). Wall and ArchiveView pass items through.
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'
const WALL = '/learn/composition/assignments/follow-me'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const outsideDialogs = (html: string) => html.replace(/<dialog\b[\s\S]*?<\/dialog>/g, '')
const noop = async (): Promise<ReactionState> => ({ status: 'idle' })

const PROMPTS: ReactionPrompt[] = [
  { key: 'great-light', label: 'Great light' },
  { key: 'strong-composition', label: 'Strong composition' },
  { key: 'sharp-focus', label: 'Nice sharp focus' },
  { key: 'good-timing', label: 'Good timing' },
  { key: 'try-a-lower-angle', label: 'Try a lower angle' },
  { key: 'try-getting-closer', label: 'Try getting closer' },
  { key: 'level-the-horizon', label: 'Level the horizon' },
  { key: 'simplify-the-background', label: 'Simplify the background' },
]
const LABELS = PROMPTS.map((p) => p.label)

const region = (html: string, name: string) => {
  const m = /<section\b([^>]*)>([\s\S]*?)<\/section>/g
  for (const hit of html.matchAll(m)) {
    const labelId = /aria-labelledby="([^"]+)"/.exec(hit[1] ?? '')?.[1]
    if (labelId && new RegExp(`<h2[^>]*id="${labelId}"[^>]*>${name}</h2>`).test(hit[2] ?? '')) return { attrs: hit[1] ?? '', inner: hit[2] ?? '', outer: hit[0] }
  }
  return null
}
/** Like `region`, but a missing region is an assertion failure (the behaviour is missing), not a TypeError. */
const mustRegion = (html: string, name: string) => {
  const r = region(html, name)
  expect(r, `a region named "${name}"`).not.toBeNull()
  return r as NonNullable<typeof r>
}
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1] ?? '', label: strip(m[2] ?? '') }))
const links = (html: string) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: text(/href="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? ''), name: strip(m[2] ?? '') }))
const forms = (html: string) => [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)].map((m) => m[1] ?? '')
const hidden = (formHtml: string) =>
  Object.fromEntries(
    [...formHtml.matchAll(/<input\b[^>]*>/g)]
      .map((m) => m[0])
      .filter((tag) => !/name="\$ACTION/.test(tag))
      .map((tag) => [/name="([^"]+)"/.exec(tag)?.[1] ?? '', /value="([^"]*)"/.exec(tag)?.[1] ?? '']),
  )

describe('reactionMessage and REACTION_COPY', () => {
  it.each(['idle', 'on', 'off'] as const)('says nothing for %s', (status) => {
    expect(reactionMessage({ status })).toBeNull()
  })
  it.each([
    ['gone', "This shot isn't on Everyone any more.", 'backToEveryone'],
    ['invalid', "Couldn't save that. Reload and try again.", undefined],
    ['unauthenticated', "You're signed out. Sign in and try again.", 'signIn'],
    ['error', "Couldn't save your feedback. Try again.", null],
    ['offline', "You're offline. Try again when you're back online.", null],
  ] as const)('%s -> the §5 copy', (status, expected, link) => {
    const m = reactionMessage({ status })
    expect(m?.text).toBe(expected)
    if (link !== undefined) expect(m?.link).toBe(link)
  })
  it('never echoes database text, codes or names: the message depends on the status alone', () => {
    const dirty = { status: 'error', message: 'duplicate key value violates unique constraint', code: '23505', reactor_id: 'x' } as unknown as ReactionState
    const m = reactionMessage(dirty)
    expect(JSON.stringify(m)).not.toMatch(/duplicate|23505|reactor/)
    expect(m?.text).toBe("Couldn't save your feedback. Try again.")
  })
  it('keeps every §5 string in REACTION_COPY by value', () => {
    const values = Object.values(REACTION_COPY)
    for (const s of [
      'Leave feedback',
      'Only the photographer sees this, never with your name.',
      'Feedback on this shot',
      'Only you see feedback. Names are never shown.',
      "Couldn't load feedback on this shot.",
      'Try again',
      'Feedback',
      '. Has feedback',
      "This shot isn't on Everyone any more.",
      'Back to Everyone',
      "Couldn't save that. Reload and try again.",
      "You're signed out. Sign in and try again.",
      'Sign in',
      "Couldn't save your feedback. Try again.",
      "You're offline. Try again when you're back online.",
    ])
      expect(values).toContain(s)
  })
  it('uses no digits, "people", "sorry" or "oops" in any string (nothing is counted or named)', () => {
    expect(Object.values(REACTION_COPY).length).toBeGreaterThanOrEqual(15) // not vacuous on an empty table
    for (const s of Object.values(REACTION_COPY)) expect(s).not.toMatch(/\d|people|sorry|oops/i)
  })
})

describe('ReactionChips (other viewer)', () => {
  const render = (pressed: string[] = [], over: Partial<Parameters<typeof ReactionChips>[0]> = {}) =>
    renderToStaticMarkup(createElement(ReactionChips, { shotId: A, prompts: PROMPTS, pressed, action: noop, backHref: `${WALL}?view=everyone`, ...over }))

  it('is a region named "Leave feedback", described by the help line', () => {
    const html = render()
    const r = region(html, 'Leave feedback')
    expect(r).not.toBeNull()
    const descId = /aria-describedby="([^"]+)"/.exec(r!.attrs)?.[1]
    expect(descId).toBeTruthy()
    const desc = new RegExp(`<p[^>]*id="${descId}"[^>]*>([^<]*)</p>`).exec(r!.inner)?.[1]
    expect(text(desc ?? '')).toBe('Only the photographer sees this, never with your name.')
  })

  it('has one toggle button per prompt, named by its label alone, in prompt order, as type=submit', () => {
    const r = mustRegion(render(), 'Leave feedback')
    const bs = buttons(r.inner)
    expect(bs.map((b) => b.label)).toEqual(LABELS)
    for (const b of bs) {
      expect(b.attrs).toContain('type="submit"')
      expect(b.attrs).toMatch(/aria-pressed="(true|false)"/)
    }
  })

  it('lists the chips as a ul of li, each li holding one form', () => {
    const r = mustRegion(render(), 'Leave feedback')
    expect(r.inner).toMatch(/<ul\b/)
    expect([...r.inner.matchAll(/<li\b/g)]).toHaveLength(8)
    expect(forms(r.inner)).toHaveLength(8)
    for (const f of forms(r.inner)) expect([...f.matchAll(/<button\b/g)]).toHaveLength(1)
  })

  it('presses exactly the viewer’s own keys (aria-pressed), and none when they have given none', () => {
    const none = buttons(mustRegion(render([]), 'Leave feedback').inner)
    expect(none.every((b) => b.attrs.includes('aria-pressed="false"'))).toBe(true)
    const some = buttons(mustRegion(render(['great-light', 'level-the-horizon']), 'Leave feedback').inner)
    expect(some.filter((b) => b.attrs.includes('aria-pressed="true"')).map((b) => b.label)).toEqual(['Great light', 'Level the horizon'])
    expect(some.filter((b) => b.attrs.includes('aria-pressed="false"'))).toHaveLength(6)
  })

  it('ignores an own key that is not a known prompt (no chip appears for it)', () => {
    const bs = buttons(mustRegion(render(['not-a-prompt']), 'Leave feedback').inner)
    expect(bs).toHaveLength(8)
    expect(bs.every((b) => b.attrs.includes('aria-pressed="false"'))).toBe(true)
  })

  it('posts shotId, promptKey and the intended state: on=1 for an unpressed chip, on=0 for a pressed one', () => {
    const fs = forms(mustRegion(render(['sharp-focus']), 'Leave feedback').inner)
    expect(fs).toHaveLength(8)
    PROMPTS.forEach((p, i) => {
      expect(hidden(fs[i]!)).toEqual({ shotId: A, promptKey: p.key, on: p.key === 'sharp-focus' ? '0' : '1' })
    })
  })

  it('draws the Check on a pressed chip only, aria-hidden, so the name is still the label', () => {
    const bs = [...mustRegion(render(['great-light']), 'Leave feedback').inner.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
    const pressed = bs.filter((m) => /aria-pressed="true"/.test(m[1] ?? ''))
    expect(pressed).toHaveLength(1)
    expect(pressed[0]![2]).toMatch(/<svg\b[^>]*aria-hidden="true"/)
    for (const m of bs.filter((x) => !/aria-pressed="true"/.test(x[1] ?? ''))) expect(m[2]).not.toMatch(/<svg\b/)
  })

  it('shows no number, count, time or "people" phrasing anywhere, however many keys are pressed', () => {
    for (const pressed of [[], ['great-light'], PROMPTS.map((p) => p.key)]) {
      const html = mustRegion(render(pressed), 'Leave feedback').inner
      expect(strip(html)).not.toMatch(/\d/)
      expect(strip(html)).not.toMatch(/people|everyone|others|\bby\b.*member/i)
      expect(html).not.toMatch(/<time\b/)
    }
  })

  it('shows no alert before an outcome exists, and exposes no id other than the Shot’s', () => {
    const html = render(['great-light'])
    expect(html).not.toContain('role="alert"')
    const uuids = html.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? []
    expect(new Set(uuids)).toEqual(new Set([A]))
    expect(html).not.toMatch(/reactor|owner_?id/i)
  })
})

describe('OwnerReactions (owner)', () => {
  const render = (feedback: ReactionPrompt[] | 'error') => renderToStaticMarkup(createElement(OwnerReactions, { feedback }))
  const given = [PROMPTS[6]!, PROMPTS[0]!, PROMPTS[3]!] // prompt-file order is what the server hands over; the list keeps it

  it('is a region named "Feedback on this shot", described by the privacy line', () => {
    const r = region(render(given), 'Feedback on this shot')
    expect(r).not.toBeNull()
    const descId = /aria-describedby="([^"]+)"/.exec(r!.attrs)?.[1]
    expect(descId).toBeTruthy()
    const desc = new RegExp(`<p[^>]*id="${descId}"[^>]*>([^<]*)</p>`).exec(r!.inner)?.[1]
    expect(text(desc ?? '')).toBe('Only you see feedback. Names are never shown.')
  })

  it('lists each given label once, in the order given, in a plain list (role=list for Safari)', () => {
    const r = mustRegion(render(given), 'Feedback on this shot')
    expect(r.inner).toMatch(/<ul\b[^>]*role="list"/)
    const items = [...r.inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => strip(m[1] ?? ''))
    expect(items).toEqual(['Level the horizon', 'Great light', 'Good timing'])
  })

  it('has no buttons, forms, links, counts, names or times: it is a read-only list', () => {
    const r = mustRegion(render(PROMPTS), 'Feedback on this shot')
    expect(r.inner).not.toMatch(/<(button|form|input|a|time)\b/)
    expect(strip(r.inner)).not.toMatch(/\d/)
    expect(strip(r.inner)).not.toMatch(/people|member|by /i)
    expect([...r.inner.matchAll(/<li\b/g)]).toHaveLength(8)
  })

  it('renders nothing at all when there is no feedback (the section is absent, not empty)', () => {
    expect(render([])).toBe('')
  })

  it('on a load error keeps the heading, says it could not load, and links "Try again"; no list, no privacy line', () => {
    const html = render('error')
    expect(region(html, 'Feedback on this shot')).not.toBeNull()
    expect(strip(html)).toContain("Couldn't load feedback on this shot.")
    expect(links(html).map((l) => l.name)).toContain('Try again')
    expect(html).not.toMatch(/<li\b/)
    expect(strip(html)).not.toContain('Only you see feedback')
  })
})

describe('Lightbox wiring of the reactions sections', () => {
  const shot: LightboxShot & { fullUrl: string | null } = {
    id: A, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', is_shared: true, is_hidden: false,
    aperture: 2.8, shutter: '1/320', iso: 100, focal_mm: 50, lens: 'Nikkor 50', fullUrl: 'https://r2.test/full',
  }
  const drill: ShotWallRef = { href: WALL, title: 'Follow me', selfCheck: ['Is it level?', 'Is it sharp?', 'Is the subject clear?'], kind: 'drill' }
  const lesson: ShotWallRef = { href: '/learn/composition/leading-lines', title: 'Leading lines', selfCheck: null } // a second wall, so the owner's "Also on" renders
  const other = (over: Partial<LightboxProps> = {}, s = shot) =>
    renderToStaticMarkup(createElement(Lightbox, { shot: s, model: lightboxModel(s, [drill], WALL, 'other'), wallTitle: 'Follow me', prompts: PROMPTS, myReactions: [], ...over }))
  const owner = (over: Partial<LightboxProps> = {}, s = shot) =>
    renderToStaticMarkup(createElement(Lightbox, { shot: s, model: lightboxModel(s, [drill, lesson], WALL, 'owner'), wallTitle: 'Follow me', isOwner: true, note: null, pairs: [], ...over }))

  describe('another viewer', () => {
    it('shows the chips for a Shot on Everyone, with the viewer’s own keys pressed and Back to Everyone as the gone target', () => {
      const html = other({ myReactions: ['good-timing'] })
      const r = region(html, 'Leave feedback')
      expect(r).not.toBeNull()
      const bs = buttons(r!.inner)
      expect(bs.map((b) => b.label)).toEqual(LABELS)
      expect(bs.filter((b) => b.attrs.includes('aria-pressed="true"')).map((b) => b.label)).toEqual(['Good timing'])
    })

    it('orders the details: EXIF, Leave feedback, Try this drill, Report', () => {
      const out = outsideDialogs(other())
      const at = (s: string) => out.indexOf(s)
      const order = [at('<dl'), at('Leave feedback'), at('Try this drill'), at('>Report<')]
      expect(order.every((n) => n > -1)).toBe(true)
      expect([...order].sort((a, b) => a - b)).toEqual(order)
    })

    it.each([
      ['private', { ...shot, is_shared: false }],
      ['hidden (an admin opening it)', { ...shot, is_shared: true, is_hidden: true }],
      ['of unknown share state (absent reads as private)', { ...shot, is_shared: undefined, is_hidden: undefined }],
    ])('renders no chips for a Shot that is %s', (_n, s) => {
      const html = other({}, s)
      expect(region(html, 'Leave feedback')).toBeNull()
      expect(html).not.toContain('Leave feedback')
      expect(html).not.toContain('Only the photographer sees this')
    })

    it.each([[null], [undefined]])('renders no chips when the viewer’s own keys are unreadable (%s): never chips in a state that may be wrong', (mine) => {
      const html = other({ myReactions: mine })
      expect(html).not.toContain('Leave feedback')
      expect(html).toContain('Shot by a member') // the rest of the page still renders
    })

    it('renders no chips without a prompt list', () => {
      expect(other({ prompts: undefined })).not.toContain('Leave feedback')
    })

    it('never shows the owner section, even when handed feedback', () => {
      const html = other({ feedback: [PROMPTS[0]!] })
      expect(region(html, 'Feedback on this shot')).toBeNull()
      expect(html).not.toContain('Feedback on this shot')
      expect(html).not.toContain('Only you see feedback')
    })

    it('puts the chip forms before the Report dialog and adds no other ids: only the Shot’s uuid is in the markup', () => {
      const html = other({ myReactions: ['great-light'] })
      const uuids = html.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? []
      expect(new Set(uuids)).toEqual(new Set([A]))
      expect(strip(mustRegion(html, 'Leave feedback').inner)).not.toMatch(/\d/)
    })
  })

  describe('the owner', () => {
    it('shows the feedback section after the share switch and before Self-critique and Delete shot', () => {
      const html = outsideDialogs(owner({ feedback: [PROMPTS[0]!, PROMPTS[4]!] }))
      const r = region(html, 'Feedback on this shot')
      expect(r).not.toBeNull()
      expect([...r!.inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => strip(m[1] ?? ''))).toEqual(['Great light', 'Try a lower angle'])
      const at = (s: string) => html.indexOf(s)
      const order = [at('role="switch"'), at('Feedback on this shot'), at('Self-critique'), at('Also on:'), at('>Delete shot<')]
      expect(order.every((n) => n > -1)).toBe(true)
      expect([...order].sort((a, b) => a - b)).toEqual(order)
    })

    it('says the privacy line and nothing countable', () => {
      const html = owner({ feedback: [PROMPTS[0]!] })
      expect(strip(html)).toContain('Only you see feedback. Names are never shown.')
      expect(strip(mustRegion(html, 'Feedback on this shot').inner)).not.toMatch(/\d/)
    })

    it.each([[undefined], [[]]])('has no section when there is no feedback (%j), and no "No feedback yet" line', (feedback) => {
      const html = owner({ feedback })
      expect(region(html, 'Feedback on this shot')).toBeNull()
      expect(html).not.toContain('Feedback on this shot')
      expect(strip(html)).not.toMatch(/no feedback|feedback yet/i)
    })

    it('keeps its feedback whatever the share state: private and hidden Shots still show it', () => {
      for (const s of [{ ...shot, is_shared: false }, { ...shot, is_shared: false, is_hidden: true }]) {
        expect(region(owner({ feedback: [PROMPTS[1]!] }, s), 'Feedback on this shot')).not.toBeNull()
      }
    })

    it('shows the load-failed line with Try again when the feedback read failed', () => {
      const html = owner({ feedback: 'error' })
      expect(region(html, 'Feedback on this shot')).not.toBeNull()
      expect(strip(html)).toContain("Couldn't load feedback on this shot.")
      expect(links(html).map((l) => l.name)).toContain('Try again')
    })

    it('never shows the chips, even when handed prompts and own keys (an owner cannot react to their own Shot)', () => {
      const html = owner({ prompts: PROMPTS, myReactions: ['great-light'], feedback: [PROMPTS[0]!] })
      expect(region(html, 'Leave feedback')).toBeNull()
      expect(html).not.toContain('Leave feedback')
      expect(html).not.toContain('aria-pressed')
    })
  })
})

describe('Feedback marker on own thumbnails (J6)', () => {
  const items: WallItem[] = [
    { id: A, thumbUrl: 'https://r2.test/a', name: 'Shot 1, 12 October 2026', share: { shared: true, hidden: false }, feedback: true },
    { id: B, thumbUrl: 'https://r2.test/b', name: 'Shot 2, 13 October 2026', share: { shared: false, hidden: false } },
    { id: C, thumbUrl: null, name: 'Shot 3, 14 October 2026', share: { shared: true, hidden: false }, feedback: true },
  ]
  const linkOf = (html: string, id: string) => new RegExp(`<a\\b[^>]*href="/shots/${id}\\?[^"]*"[^>]*>([\\s\\S]*?)</a>`).exec(html)?.[1] ?? ''
  const pill = (inner: string) => /<[a-z]+\b[^>]*aria-hidden="true"[^>]*>(?:(?!<\/span>)[\s\S])*?Feedback<\/span>/.exec(inner)?.[0] ?? ''
  const srText = (inner: string) => [...inner.matchAll(/<span\b[^>]*>(\. Has feedback)<\/span>/g)].map((m) => m[1])

  const grids: [string, (its: WallItem[]) => string][] = [
    ['ThumbGrid', (its) => renderToStaticMarkup(createElement(ThumbGrid, { items: its, wallHref: '/shots', label: 'Your shots' }))],
    ['Wall (lesson own-shots wall)', (its) => renderToStaticMarkup(createElement(Wall, { title: 'Your shots', items: its, wallHref: '/learn/c/l' }))],
    [
      'ArchiveView (My shots)',
      (its) =>
        renderToStaticMarkup(
          createElement(ArchiveView, {
            items: its, total: its.length, totalKnown: true, filters: { course: null, assignment: null, device: null, shared: false }, courses: [], destinations: [],
          } satisfies ArchiveViewProps),
        ),
    ],
  ]

  describe.each(grids)('%s', (_name, render) => {
    it('marks only the Shots in the set: an aria-hidden "Feedback" pill inside the link, and ". Has feedback" after the image', () => {
      const html = render(items)
      const a = linkOf(html, A)
      expect(pill(a)).not.toBe('')
      expect(strip(pill(a))).toBe('Feedback')
      expect(srText(a)).toEqual(['. Has feedback'])
      expect(a.indexOf('<img')).toBeLessThan(a.indexOf('. Has feedback'))
      const b = linkOf(html, B)
      expect(b).not.toContain('Feedback')
      expect(b).not.toContain('Has feedback')
    })

    it('marks an unavailable tile too, and appends the suffix after its name', () => {
      const c = linkOf(render(items), C)
      expect(c).toContain('Shot 3, 14 October 2026, image unavailable')
      expect(srText(c)).toEqual(['. Has feedback'])
      expect(strip(pill(c))).toBe('Feedback')
      expect(c.indexOf('image unavailable')).toBeLessThan(c.indexOf('. Has feedback'))
    })

    it('is a flag, never a count: no digit in the pill or the suffix, one pill per marked Shot, and the whole word set stays exact', () => {
      const html = render(items)
      expect([...html.matchAll(/>Feedback<\/span>/g)]).toHaveLength(2)
      expect([...html.matchAll(/\. Has feedback/g)]).toHaveLength(2)
      for (const id of [A, C]) expect(strip(linkOf(html, id))).not.toMatch(/(Feedback|feedback)\W*\d|\d\W*(Feedback|feedback)/)
    })

    it('adds no tab stop and no control: the marker is not a link, button or form', () => {
      const a = linkOf(render(items), A)
      expect(a).not.toMatch(/<(a|button|form|input)\b/)
    })

    it('shows no marker when no item carries feedback', () => {
      const html = render(items.map((i) => ({ ...i, feedback: undefined })))
      expect(html).not.toContain('Feedback')
      expect(html).not.toContain('Has feedback')
    })
  })

  it('keeps the share badge outside the link, as before, next to a marked thumb', () => {
    const html = grids[0]![1](items)
    expect(linkOf(html, A)).not.toMatch(/Private|Shared/)
  })
})
