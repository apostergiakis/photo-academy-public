import { describe, expect, it } from 'vitest'
import { brokenLinks } from '../../../scripts/check-links'

const existing = new Set(['/repo/docs/a.md', '/repo/docs/sub/b.md', '/repo/README.md'])
const exists = (p: string) => existing.has(p)
const check = (text: string) => brokenLinks('/repo/docs/a.md', text, exists, '/repo')

describe('brokenLinks', () => {
  it('passes relative links to files that exist, with or without a #fragment', () => {
    expect(check('[b](sub/b.md) [readme](../README.md#setup) [self](a.md)')).toEqual([])
  })

  it('reports a relative link to a missing file', () => {
    expect(check('See [gone](sub/gone.md) and [ok](sub/b.md).')).toEqual(['sub/gone.md'])
  })

  it('resolves root-relative links from the repo root', () => {
    expect(check('[r](/README.md) [x](/missing.md)')).toEqual(['/missing.md'])
  })

  it('resolves a site-root asset link under public/', () => {
    existing.add('/repo/public/lessons/x/y.webp')
    expect(check('![fig](/lessons/x/y.webp)')).toEqual([])
  })

  it('reports a site-root asset link that is in neither the repo root nor public/', () => {
    expect(check('![fig](/lessons/x/missing.webp)')).toEqual(['/lessons/x/missing.webp'])
  })

  it('checks reference-style definitions', () => {
    expect(check('[b][1]\n\n[1]: sub/missing.md')).toEqual(['sub/missing.md'])
  })

  it('ignores external links, mailto and same-page anchors', () => {
    expect(check('[w](https://example.com/x.md) [m](mailto:a@b.c) [h](#heading) <https://example.com>')).toEqual([])
  })

  it('ignores links inside fenced and inline code', () => {
    expect(check('```md\n[x](nope.md)\n```\n\n`[y](nope2.md)`')).toEqual([])
  })

  it('ignores links in indented and tilde fences', () => {
    expect(check('- item\n\n  ```md\n  [x](nope.md)\n  ```\n\n~~~\n[y](nope2.md)\n~~~')).toEqual([])
  })

  it('does not read footnote definitions as links', () => {
    expect(check('Text[^1]\n\n[^1]: some note')).toEqual([])
  })

  it('reports a stray % path as missing instead of throwing', () => {
    expect(check('[p](100%.md)')).toEqual(['100%.md'])
  })

  it('decodes percent-encoded paths', () => {
    existing.add('/repo/docs/with space.md')
    expect(check('[s](with%20space.md)')).toEqual([])
  })
})
