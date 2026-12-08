import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { FrameSlots } from '@/domains/learning/ui/FrameSlots'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import type { Destination } from '@/domains/shots/domain/upload-sheet-model'
import { ArchiveView, type ArchiveViewProps } from '@/domains/shots/ui/ArchiveView'
import { Lightbox } from '@/domains/shots/ui/Lightbox'
import { ShareBadge } from '@/domains/shots/ui/ShareBadge'
import { ThumbGrid } from '@/domains/shots/ui/ThumbGrid'

// E1 design spec §2-§6 and the §9 test hooks, rendered to static HTML (Vitest in Node, no DOM). Props marked "proposal"
// are the test-writer's; the implementer owns them and may reshape them, keeping the markup hooks. Pending, toast,
// dismissal, focus, motion and the sheet's queued `isShared` are interactive: the verifier checks them by hand.
vi.mock('next/navigation', () => ({
  usePathname: () => '/learn/composition/assignments/follow-me',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('post'),
}))
const { UploadSheet } = await import('@/domains/shots/ui/UploadSheet')

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const WALL = '/learn/composition/assignments/follow-me'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const tag = (html: string, re: RegExp) => re.exec(html)?.[0] ?? ''
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '', label: /aria-label="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? strip(m[2] ?? '') }))
const hidden = (html: string, name: string) => new RegExp(`<input\\b[^>]*type="hidden"[^>]*name="${name}"[^>]*>`).exec(html)?.[0] ?? ''
const valueOf = (input: string) => text(/value="([^"]*)"/.exec(input)?.[1] ?? '')
/** The text of the element whose id the attribute `attr` of the tag points at. */
const described = (html: string, el: string, attr: 'aria-describedby' | 'aria-labelledby') =>
  (/aria-describedby|aria-labelledby/.test(el) ? (new RegExp(`${attr}="([^"]+)"`).exec(el)?.[1] ?? '') : '')
    .split(' ')
    .map((id) => strip(new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)</(?:p|span|div|h2|label)>`).exec(html)?.[1] ?? ''))
    .join(' ')

// --- badge ------------------------------------------------------------------------------------------------------
const badge = (over: Partial<{ shared: boolean; hidden: boolean; context: 'assignment' | 'other' }> = {}) =>
  renderToStaticMarkup(createElement(ShareBadge, { shotId: A, shared: false, hidden: false, context: 'other', ...over })) // proposal

describe('ShareBadge', () => {
  it('private: a submit button named "Private. Share to Everyone" whose visible word starts the name, posting shared=true', () => {
    const html = badge()
    const btn = buttons(html).find((b) => b.label === 'Private. Share to Everyone')
    expect(btn).toBeDefined()
    expect(btn!.attrs).toContain('type="submit"')
    expect(strip(btn!.inner)).toBe('Private')
    expect(html).toMatch(/<form\b/)
    expect(valueOf(hidden(html, 'shotId'))).toBe(A)
    expect(valueOf(hidden(html, 'shared'))).toBe('true')
  })

  it('shared: a submit button named "Shared. Make private", posting shared=false', () => {
    const html = badge({ shared: true })
    const btn = buttons(html).find((b) => b.label === 'Shared. Make private')
    expect(btn).toBeDefined()
    expect(strip(btn!.inner)).toBe('Shared')
    expect(valueOf(hidden(html, 'shared'))).toBe('false')
  })

  it('draws its icon aria-hidden and uses no aria-pressed (the name carries state and action)', () => {
    const html = badge()
    expect(html).toMatch(/<svg\b[^>]*aria-hidden="true"/)
    expect(html).not.toContain('aria-pressed')
  })

  it('hidden: a static pill with the word Hidden and the report text, and no button at all', () => {
    const html = badge({ shared: true, hidden: true })
    expect(buttons(html).filter((b) => /^Hidden/.test(b.label))).toEqual([])
    expect(buttons(html)).toEqual([])
    expect(strip(html)).toContain('Hidden')
    expect(strip(html)).toContain('Hidden from Everyone after a report')
    expect(html).not.toMatch(/name="shared"/)
  })

  it('posts only the Shot id and the next value: no owner, hidden or EXIF field', () => {
    const names = [...badge().matchAll(/<input\b[^>]*name="([^"]+)"/g)].map((m) => m[1])
    expect(names.sort()).toEqual(['shared', 'shotId'])
  })
})

describe('badge placement', () => {
  const items = [
    { id: A, thumbUrl: 'https://r2.test/a', name: 'Follow me, 12 October 2026', share: { shared: false, hidden: false } }, // proposal: WallItem.share
    { id: B, thumbUrl: 'https://r2.test/b', name: 'Your shot, 11 October 2026' },
  ]

  it('ThumbGrid renders the badge as a sibling after the thumb link, never inside the <a>, and only for items with share', () => {
    const props = { items, wallHref: WALL, shareContext: 'assignment' as const } // proposal: shareContext (a variable, so it compiles before the prop exists)
    const html = renderToStaticMarkup(createElement(ThumbGrid, props))
    expect(buttons(html).filter((b) => b.label === 'Private. Share to Everyone')).toHaveLength(1)
    for (const a of html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)) expect(a[0]).not.toContain('<button')
    const lis = [...html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1] ?? '')
    expect(lis).toHaveLength(2)
    expect(lis[0]!.indexOf('</a>')).toBeGreaterThan(-1)
    expect(lis[0]!.indexOf('<button')).toBeGreaterThan(lis[0]!.indexOf('</a>'))
    expect(lis[1]).not.toContain('<button')
    expect(lis[1]).not.toContain('<form')
  })

  it('FrameSlots renders a filled slot badge after its link and outside it', () => {
    const slots = [
      { href: `/shots/${A}?from=x`, id: `shot-${A}`, src: 'https://r2.test/a', name: 'Shot 1 of 3', badge: createElement('span', { id: 'probe-badge' }, 'BADGE') as ReactNode }, // proposal: FilledSlot.badge
      { label: 'Shot 2', srLabel: 'Shot 2 of 3, empty' },
    ]
    const html = renderToStaticMarkup(createElement(FrameSlots, { size: 'large', slots }))
    const link = tag(html, /<a\b[^>]*id="shot-[^"]+"[^>]*>[\s\S]*?<\/a>/)
    expect(link).not.toContain('BADGE')
    expect(html.indexOf('BADGE')).toBeGreaterThan(html.indexOf('</a>'))
    expect(html.match(/BADGE/g)).toHaveLength(1)
  })
})

// --- lightbox ---------------------------------------------------------------------------------------------------
const base: LightboxShot & { fullUrl: string | null } = {
  id: A, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera',
  aperture: 2.8, shutter: '1/320', iso: 100, focal_mm: 50, lens: 'Nikkor 50', fullUrl: 'https://r2.test/full',
}
const drill: ShotWallRef = { href: WALL, title: 'Follow me', selfCheck: ['Is it level?', 'Is it sharp?', 'Is the subject clear?'] }
const lesson: ShotWallRef = { href: '/learn/composition/leading-lines', title: 'Leading lines', selfCheck: null }
/** Proposal: LightboxShot gains is_shared and is_hidden (the wall and detail queries select them). */
const lightbox = (flags: { is_shared: boolean; is_hidden: boolean }) => {
  const shot = { ...base, ...flags }
  return renderToStaticMarkup(createElement(Lightbox, { shot, model: lightboxModel(shot, [drill, lesson], WALL), wallTitle: 'Follow me' }))
}
const dialogOf = (html: string) => /<dialog\b[^>]*>[\s\S]*?<\/dialog>/.exec(html)?.[0] ?? ''
const switchOf = (html: string) => tag(html, /<button\b[^>]*role="switch"[^>]*>/)

describe('Lightbox: share switch', () => {
  it('off: a role=switch named "Share to Everyone", aria-checked false, submit button in a form posting shared=true', () => {
    const html = lightbox({ is_shared: false, is_hidden: false })
    const sw = switchOf(html)
    expect(sw).toContain('aria-checked="false"')
    expect(sw).toContain('type="submit"')
    expect(sw).not.toMatch(/\bdisabled\b/)
    expect(described(html, sw, 'aria-labelledby')).toBe('Share to Everyone')
    expect(valueOf(hidden(html, 'shared'))).toBe('true')
    expect(valueOf(hidden(html, 'shotId'))).toBe(A)
  })

  it('on: aria-checked true, posting shared=false', () => {
    const html = lightbox({ is_shared: true, is_hidden: false })
    expect(switchOf(html)).toContain('aria-checked="true"')
    expect(switchOf(html)).not.toMatch(/\bdisabled\b/)
    expect(valueOf(hidden(html, 'shared'))).toBe('false')
  })

  it('is described by the help text listing what viewers see, ending "Never your location."', () => {
    const html = lightbox({ is_shared: false, is_hidden: false })
    const desc = described(html, switchOf(html), 'aria-describedby')
    expect(desc).toContain('Friends see the photo and its camera settings (aperture, shutter, ISO, focal length).')
    expect(desc).toContain('Never your location.')
  })

  // E3 decision (record E3.md, Deviations): a hidden own Shot's switch can turn sharing OFF only, so "keep it private" is true.
  it('hidden and still on: the switch stays on and ENABLED, posting shared=false (it can only turn sharing off)', () => {
    const html = lightbox({ is_shared: true, is_hidden: true })
    expect(switchOf(html)).toContain('aria-checked="true"')
    expect(switchOf(html)).not.toMatch(/\bdisabled\b/)
    expect(valueOf(hidden(html, 'shared'))).toBe('false')
  })

  it('hidden and already private: the switch is off and natively disabled, so it cannot put a reported Shot back on Everyone', () => {
    const html = lightbox({ is_shared: false, is_hidden: true })
    expect(switchOf(html)).toContain('aria-checked="false"')
    expect(switchOf(html)).toMatch(/\bdisabled\b/)
  })

  it.each([[true], [false]])('hidden (is_shared %s): shows the hidden line and the next-steps line in words', (is_shared) => {
    const html = lightbox({ is_shared, is_hidden: true })
    expect(strip(html)).toContain('Hidden from Everyone after a report.')
    expect(strip(html)).toContain('An admin will look at it. You can keep it private or delete it.')
    expect(strip(html)).not.toContain('while a report is reviewed')
  })

  it.each([[true], [false]])('hidden (is_shared %s): the switch is described by the help, the hidden line and the next-steps line', (is_shared) => {
    const html = lightbox({ is_shared, is_hidden: true })
    const desc = described(html, switchOf(html), 'aria-describedby')
    expect(desc).toContain('Friends see the photo and its camera settings')
    expect(desc).toContain('Hidden from Everyone after a report.')
    expect(desc).toContain('You can keep it private or delete it.')
  })

  it('not hidden: no next-steps line', () => {
    expect(strip(lightbox({ is_shared: true, is_hidden: false }))).not.toContain('An admin will look at it')
  })

  it('shows the hidden line only for a hidden Shot', () => {
    expect(strip(lightbox({ is_shared: true, is_hidden: false }))).not.toContain('Hidden from Everyone')
    expect(strip(lightbox({ is_shared: false, is_hidden: false }))).not.toContain('Hidden from Everyone')
  })

  it('sits after Self-check and before "Also on", and Delete shot stays last', () => {
    const html = lightbox({ is_shared: false, is_hidden: false })
    const sw = html.indexOf('role="switch"')
    expect(sw).toBeGreaterThan(html.indexOf('Is the subject clear?'))
    expect(sw).toBeLessThan(html.indexOf('Also on:'))
    expect(html.lastIndexOf('Delete shot')).toBeGreaterThan(html.indexOf('Also on:'))
  })

  it('has a result line region (role=status) for the J2 message, and posts nothing but shotId and shared', () => {
    const html = lightbox({ is_shared: false, is_hidden: false })
    expect(html).toMatch(/<[a-z]+\b[^>]*role="status"/)
    const form = tag(html, /<form\b[^>]*>(?:(?!<\/form>)[\s\S])*role="switch"[\s\S]*?<\/form>/)
    expect([...form.matchAll(/<input\b[^>]*name="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(['shared', 'shotId'])
  })
})

describe('Lightbox: delete confirm for a shared Shot', () => {
  const body = (html: string) => {
    const d = dialogOf(html)
    const id = /aria-describedby="([^"]+)"/.exec(d)?.[1] ?? ''
    return text(new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(d)?.[1] ?? '')
  }
  it('adds "It will also leave Everyone." after the first sentence for a shared Shot', () => {
    expect(body(lightbox({ is_shared: true, is_hidden: false }))).toBe("It leaves My shots and every wall. It will also leave Everyone. Completed assignments stay completed. This can't be undone.")
  })
  it('keeps the L8 body for a private Shot', () => {
    expect(body(lightbox({ is_shared: false, is_hidden: false }))).toBe("It leaves My shots and every wall. Completed assignments stay completed. This can't be undone.")
  })
  it('also warns for a shared Shot that is hidden (is_shared is still true)', () => {
    expect(body(lightbox({ is_shared: true, is_hidden: true }))).toContain('It will also leave Everyone.')
  })
})

// --- upload sheet -----------------------------------------------------------------------------------------------
describe('UploadSheet: Share to Everyone switch', () => {
  const destinations: Destination[] = [{ slug: 'composition/follow-me', title: 'Follow me', courseTitle: 'Composition', kind: 'drill', covers: [] }]
  const html = renderToStaticMarkup(createElement(UploadSheet, { destinations, owner: '00000000-0000-4000-8000-000000000001' }))
  const dialog = dialogOf(html)
  const input = tag(dialog, /<input\b[^>]*role="switch"[^>]*>/)

  it('has a native checkbox with role=switch inside the Post shots dialog, off on open', () => {
    expect(dialog).toContain('Post shots')
    expect(input).toContain('type="checkbox"')
    expect(input).not.toMatch(/\bchecked\b/)
  })

  it('is labelled "Share to Everyone" by its <label> and described by the J1 subtitle', () => {
    const id = /\bid="([^"]+)"/.exec(input)?.[1] ?? ''
    expect(id).not.toBe('')
    expect(strip(new RegExp(`<label\\b[^>]*for="${id}"[^>]*>([\\s\\S]*?)</label>`).exec(dialog)?.[1] ?? '')).toBe('Share to Everyone')
    const sub = described(dialog, input, 'aria-describedby')
    expect(sub).toContain('Friends with a Photo Academy account can see it.')
    expect(sub).toContain('Location is always removed.')
  })

  it('sits after the technique/destination fields and before the Post button, and never submits on its own (no name)', () => {
    expect(dialog.indexOf('role="switch"')).toBeGreaterThan(dialog.indexOf('id="upload-destination"'))
    const post = dialog.search(/<button\b[^>]*class="[^"]*post[^"]*"/)
    expect(post).toBeGreaterThan(-1)
    expect(dialog.indexOf('role="switch"')).toBeLessThan(post)
    expect(input).not.toMatch(/\bname=/)
  })
})

// --- archive: Shared only ---------------------------------------------------------------------------------------
const courses = [{ slug: 'composition', title: 'Composition' }]
const destinations: Destination[] = [{ slug: 'composition/follow-me', title: 'Follow me', courseTitle: 'Composition', kind: 'drill', covers: [] }]
const items = [{ id: A, thumbUrl: 'https://r2.test/a', name: 'Follow me, 12 October 2026' }]
const none = { course: null, assignment: null, device: null, shared: false }
// Variables, not literals, so these compile before ArchiveFilters has `shared`.
const SHARED = { ...none, shared: true }
const SHARED_PHONE = { ...SHARED, device: 'phone' as const }
const archive = (over: Partial<ArchiveViewProps> = {}) =>
  renderToStaticMarkup(createElement(ArchiveView, { items, total: 3, totalKnown: true, filters: none, courses, destinations, ...over }))
const formOf = (html: string) => /<form\b[^>]*aria-label="Filter shots"[^>]*>[\s\S]*?<\/form>/.exec(html)?.[0] ?? ''
const checkbox = (html: string) => tag(formOf(html), /<input\b[^>]*name="shared"[^>]*>/)

describe('ArchiveView: Shared only filter', () => {
  it('adds a native checkbox name=shared value=1 labelled "Shared only", clear when the filter is off', () => {
    const html = archive()
    const box = checkbox(html)
    expect(box).toContain('type="checkbox"')
    expect(box).toContain('value="1"')
    expect(box).not.toMatch(/\bchecked\b/)
    const id = /\bid="([^"]+)"/.exec(box)?.[1] ?? ''
    expect(strip(new RegExp(`<label\\b[^>]*for="${id}"[^>]*>([\\s\\S]*?)</label>`).exec(formOf(html))?.[1] ?? '')).toBe('Shared only')
  })

  it('is ticked when the URL has shared=1', () => {
    expect(checkbox(archive({ filters: SHARED, items, total: 3 }))).toMatch(/\bchecked\b/)
  })

  it('comes after Device and before Apply filters', () => {
    const form = formOf(archive())
    expect(form.indexOf('name="shared"')).toBeGreaterThan(form.indexOf('name="device"'))
    expect(form.indexOf('name="shared"')).toBeLessThan(form.indexOf('Apply filters'))
  })

  it('counts "1 of 3 shots" and offers Clear filters when only shared is on', () => {
    const html = archive({ filters: SHARED })
    expect(html).toContain('1 of 3 shots')
    expect(strip(html)).toContain('Clear filters')
  })

  it('shows the None shared line and Clear filters when shared is the only filter and nothing matches', () => {
    const html = archive({ filters: SHARED, items: [] })
    expect(strip(html)).toContain('None of your shots are shared yet. Tap Private on a shot to share it to Everyone.')
    expect(strip(html)).toContain('Clear filters')
    expect(formOf(html)).not.toBe('') // the form stays
    expect(strip(html)).not.toContain('No shots match these filters.')
  })

  it('shows L8 "No shots match these filters." when shared is combined with another filter and nothing matches', () => {
    const html = archive({ filters: SHARED_PHONE, items: [] })
    expect(strip(html)).toContain('No shots match these filters.')
    expect(strip(html)).not.toContain('None of your shots are shared yet')
  })

  it('does not show the None shared line when no filter is on and the archive has Shots', () => {
    expect(strip(archive())).not.toContain('None of your shots are shared yet')
  })
})
