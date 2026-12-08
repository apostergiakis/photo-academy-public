// Shared data and HTML helpers for the B7 Bingo tests (not a test file). Fake ids only.
export const BOARD = '66666666-6666-4666-8666-666666666666'
export const ANNA = '00000000-0000-4000-8000-0000000000a1'
export const BEN = '00000000-0000-4000-8000-0000000000b2'
export const CLEO = '00000000-0000-4000-8000-0000000000c3'

export const cid = (n: number) => `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`
export const sid = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`

export const TEXTS = [
  'Something red', 'Window light', 'A shadow', 'Leading lines', 'Something small', 'A reflection', 'Your hand', 'Two circles', 'Something old',
]
/** A 3 x 3 card, position order. */
export const CELLS = TEXTS.map((text, position) => ({ id: cid(position), position, text }))
/** A 5 x 5 card, position order. */
export const CELLS_5 = Array.from({ length: 25 }, (_, position) => ({ id: cid(position), position, text: `Prompt ${position}` }))

export const postHref = (cell: number) => `?post&board=${BOARD}&cell=${cid(cell)}`
export const shotHref = (shot: number) => `/shots/${sid(shot)}?from=board:${BOARD}:card`

// --- HTML helpers (static markup, no DOM), same style as board-page-ui.test.ts ---------------------------------------------------

export const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
/** Visible-and-hidden text with tags dropped and no space inserted, so a name split over spans reads as one string. */
export const flat = (html: string) => text(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
export const plain = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
export const tags = (html: string, tag: string) =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
export const attr = (attrs: string, name: string) => {
  const v = new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i').exec(attrs)?.[1]
  return v === undefined ? undefined : text(v)
}
/** Links with their accessible name: aria-label, else the text inside. */
export const links = (html: string) =>
  tags(html, 'a').map((a) => ({ ...a, href: attr(a.attrs, 'href') ?? '', id: attr(a.attrs, 'id'), name: attr(a.attrs, 'aria-label') ?? flat(a.inner) }))
export const linkNamed = (html: string, name: string | RegExp) => links(html).find((l) => (typeof name === 'string' ? l.name === name : name.test(l.name)))
export const imgs = (html: string) => tags(html, 'img').map((i) => ({ src: attr(i.attrs, 'src'), alt: attr(i.attrs, 'alt') }))
/** The `<ol>` carrying this aria-label, with its `<li>`s. */
export const listNamed = (html: string, label: string) => {
  const ol = tags(html, 'ol').find((o) => attr(o.attrs, 'aria-label') === label)
  return ol ? { ...ol, items: tags(ol.inner, 'li') } : undefined
}
/** The `<section id="card">` contents, or '' when absent. */
export const cardSection = (html: string) => /<section\b(?=[^>]*\bid="card")[^>]*>([\s\S]*?)<\/section>/.exec(html)?.[1] ?? ''
