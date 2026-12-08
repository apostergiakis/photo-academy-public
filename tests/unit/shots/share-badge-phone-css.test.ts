import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ShareBadgeForm } from '@/domains/shots/ui/ShareBadgeForm'
import { ShareBadge } from '@/domains/shots/ui/ShareBadge'

// E1b (red-first). At 390 px the spin wall frames are ~114 px wide: the labelled pill (~78 px) plus its 44 px hit
// area covers the thumb centre, so a centred tap toggles sharing. Below 640 px the pill is icon only (the word is
// hidden by CSS, the button keeps its aria-label), so the hit area stays in the bottom-left 44 px.
const css = readFileSync(join(process.cwd(), 'src/domains/shots/ui/share.module.css'), 'utf8')
const phone = /@media \(max-width: 639px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
const noop = async () => ({ status: 'idle' as const })

describe('share badge at phone width', () => {
  it('wraps the word so CSS can hide it, and keeps the button name', () => {
    const html = renderToStaticMarkup(createElement(ShareBadgeForm, { shotId: 's1', shared: false, context: 'other', action: noop }))
    expect(html).toMatch(/aria-label="Private\. Share to Everyone"/)
    expect(html).toMatch(/<span class="[^"]*word[^"]*">Private<\/span>/)
  })

  it('hides the word below 640 px without touching the 44 px hit area', () => {
    expect(phone).toMatch(/\.word\s*\{[^}]*display:\s*none/)
    expect(phone).not.toMatch(/min-(width|height)/)
    expect(css).toMatch(/\.badge\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/)
  })

  it('keeps the icon-only badge pills 24 px square (not the feedback marker pill)', () => {
    expect(phone).toMatch(/\.badge \.pill,\s*\.badgeStatic \.pill\s*\{[^}]*width:\s*24px/)
    expect(phone).toMatch(/\.badgeStatic \.pill\s*\{[^}]*width:\s*24px/)
  })

  it('wraps the hidden pill word too, with its screen-reader text still present', () => {
    const html = renderToStaticMarkup(createElement(ShareBadge, { shotId: 's1', shared: false, hidden: true, context: 'other' }))
    expect(html).toMatch(/<span class="[^"]*word[^"]*">Hidden<\/span>/)
    expect(html).toContain('Hidden from Everyone')
  })
})
