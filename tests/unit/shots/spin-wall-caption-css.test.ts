import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { spinWallLayout, type WallShot } from '@/domains/shots/domain/walls'
import { SpinWall } from '@/domains/shots/ui/SpinWall'

// S5 rework round 2 (red-first). Cause: `.spinGrid li { position: relative }` anchors the share badge, whose
// `.badgeForm` is `position: absolute; bottom: 0; left: 0` (share.module.css). The "Outside time" caption is a
// sibling inside the same <li>, below the thumb, so the badge's 44 px hit area sits at the bottom of the <li>,
// on top of the caption. Spec §2: the caption is under the photo and readable. The fix must put the badge and
// the caption in different boxes (e.g. a positioned wrapper around thumb + badge only).
const sid = '00000000-0000-4000-8000-000000000001'
const flagged: WallShot = { id: sid, createdAt: '2026-10-12T10:00:00Z', takenAt: null, assignmentSlugs: [], thumbUrl: 'https://r2.test/t1' }
const html = renderToStaticMarkup(createElement(SpinWall, { spinId: 'x', layout: spinWallLayout([flagged], () => true) })).replace(/<svg[\s\S]*?<\/svg>/g, '<i></i>') // icons stripped so the tag walk stays balanced

/** Walk the tags to find the element containing `needle`'s opening tag, and return its direct-child tag names path. */
const parentOf = (markup: string, needle: RegExp) => {
  const at = markup.search(needle)
  const stack: { tag: string; start: number }[] = []
  for (const m of markup.slice(0, at).matchAll(/<(\/?)([a-z0-9]+)\b[^>]*?(\/?)>/gi)) {
    const [, close, tag, self] = m
    if (self || /^(img|input|br)$/i.test(tag ?? '')) continue
    if (close) stack.pop()
    else stack.push({ tag: tag ?? '', start: m.index ?? 0 })
  }
  return stack.at(-1)
}

describe('spin wall flagged shot: badge and Outside time caption', () => {
  it('renders a flagged shot with both the badge and the caption', () => {
    expect(html).toContain('Outside time')
    expect(html).toContain('Private. Share to Everyone')
  })

  it('puts the share badge and the caption in different parent boxes, so the badge cannot cover the caption', () => {
    const badge = parentOf(html, /<form\b/)
    const caption = parentOf(html, /<p\b[^>]*><i><\/i>Outside time/)
    expect(badge).toBeDefined()
    expect(caption).toBeDefined()
    expect(badge!.start).not.toBe(caption!.start)
  })

})
