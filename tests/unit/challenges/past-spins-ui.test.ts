import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PastSpins, type PastSpinThumbs } from '@/domains/challenges/ui/PastSpins'

// S5 red-first (spec §2 past spins thumbnails, §3, §6, §9). `PastSpins` gains `thumbs`: per spin id, up to two thumb
// URLs in posting order (null = unsigned) and the shot count; `thumbs === null` means the read failed. A spin id
// absent from a non-null record has no shots. Exported type: `PastSpinThumbs` from ui/PastSpins.tsx. Frame choice and
// the link name are pinned in past-spins.test.ts; this proves the markup uses them.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const spin = (n: number, prompt: string, twist: string | null = null) => ({ id: id(n), prompt_text: prompt, modifier_text: twist, spun_at: '2026-10-12T10:00:00Z', timer_ends_at: null })
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
const render = (thumbs: PastSpinThumbs | null) =>
  renderToStaticMarkup(createElement(PastSpins, { spins: [spin(1, 'Something red', 'Low angle'), spin(2, 'Doors'), spin(3, 'Windows')], thumbs }))
const rows = (html: string) => [...html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1] ?? '')
const linksIn = (html: string) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: /href="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? '', name: text(/aria-label="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? (m[2] ?? '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim() }))

const thumbs: PastSpinThumbs = {
  [id(1)]: { urls: ['https://r2.test/a', 'https://r2.test/b'], count: 5 },
  [id(2)]: { urls: ['https://r2.test/c'], count: 1 },
  [id(3)]: { urls: [], count: 0 },
}

describe('PastSpins rows with thumbnails', () => {
  const html = render(thumbs)
  it('is the "Recent spins" region of rows, each one link to its spin', () => {
    expect(html).toMatch(/<section\b[^>]*aria-labelledby="recent-spins"/)
    expect(html).toMatch(/<h2\b[^>]*id="recent-spins"[^>]*>Recent spins<\/h2>/)
    expect(linksIn(html).map((l) => l.href)).toEqual([`/spin/${id(1)}`, `/spin/${id(2)}`, `/spin/${id(3)}`])
  })
  it('names each row link by the prompt and the count in words', () => {
    expect(linksIn(html).map((l) => l.name)).toEqual(['Something red, 5 shots', 'Doors, 1 shot', 'Windows, no shots yet'])
  })
  it('puts the count in the link aria-label, not in a hidden span (no stray space before the comma)', () => {
    const labels = [...html.matchAll(/<a\b[^>]*aria-label="([^"]*)"/g)].map((m) => m[1])
    expect(labels).toEqual(['Something red, 5 shots', 'Doors, 1 shot', 'Windows, no shots yet'])
  })
  it('keeps the strip out of the tab order: one link per row, no buttons', () => {
    for (const r of rows(html)) {
      expect(r.match(/<a\b/g)).toHaveLength(1)
      expect(r).not.toContain('<button')
    }
  })
  it('renders each photo as a decorative image (empty alt) from its signed URL, at most two per row', () => {
    const [one, two, three] = rows(html)
    expect([...one!.matchAll(/<img[^>]*src="([^"]*)"/g)].map((m) => m[1])).toEqual(['https://r2.test/a', 'https://r2.test/b'])
    expect([...two!.matchAll(/<img[^>]*src="([^"]*)"/g)].map((m) => m[1])).toEqual(['https://r2.test/c'])
    expect(three).not.toContain('<img')
    for (const img of html.match(/<img\b[^>]*>/g) ?? []) expect(img).toMatch(/alt=""/)
  })
  it('hides the strip from assistive tech (the link name carries the count)', () => {
    const [one] = rows(html)
    expect(one).toContain('<img')
    const before = one!.slice(0, one!.indexOf('<img'))
    expect(before.lastIndexOf('aria-hidden="true"')).toBeGreaterThan(before.lastIndexOf('</a>'))
  })
  it('keeps the S4 content of the row: twist line and when', () => {
    expect(text(html)).toContain('Low angle')
    expect(text(html)).toContain('12 October 2026')
  })
})

describe('PastSpins unsigned thumbnails and failures', () => {
  it('shows an ImageOff frame, not a count or an empty frame, for a shot whose thumb did not sign', () => {
    const html = render({ [id(1)]: { urls: [null], count: 1 }, [id(2)]: { urls: [], count: 0 }, [id(3)]: { urls: [], count: 0 } })
    const [one, two] = rows(html)
    expect(one).toContain('lucide-image-off')
    expect(one).not.toContain('<img')
    expect(two).not.toContain('lucide-image-off')
    expect(linksIn(html)[0]!.name).toBe('Something red, 1 shot')
  })
  it('treats a spin missing from the record as having no shots', () => {
    const html = render({ [id(1)]: { urls: ['https://r2.test/a'], count: 1 } })
    expect(linksIn(html).map((l) => l.name)).toEqual(['Something red, 1 shot', 'Doors, no shots yet', 'Windows, no shots yet'])
  })
  it('shows no strips and no count when the thumbs read failed, and the rows still work', () => {
    const html = render(null)
    expect(linksIn(html).map((l) => l.name)).toEqual(['Something red', 'Doors', 'Windows'])
    expect(linksIn(html).map((l) => l.href)).toEqual([`/spin/${id(1)}`, `/spin/${id(2)}`, `/spin/${id(3)}`])
    expect(html).not.toContain('<img')
    expect(html).not.toContain('lucide-image-off')
    expect(text(html)).not.toMatch(/shots? yet|Couldn't/)
  })
  it('leaves the S4 failed and empty lines alone', () => {
    expect(text(renderToStaticMarkup(createElement(PastSpins, { spins: null, thumbs: null })))).toContain("Couldn't load your recent spins. Reload to try again.")
    expect(text(renderToStaticMarkup(createElement(PastSpins, { spins: [], thumbs: {} })))).toContain('No spins yet.')
  })
})
