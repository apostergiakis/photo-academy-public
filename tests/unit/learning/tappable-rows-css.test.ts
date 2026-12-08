import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// U1 review round 1: CSS cascade regressions the markup tests cannot see.
const css = readFileSync(join(process.cwd(), 'src/domains/learning/ui/learn.module.css'), 'utf8')
const body = (selector: string) => {
  const i = css.indexOf(`${selector} {`)
  return i < 0 ? '' : css.slice(css.indexOf('{', i), css.indexOf('}', i))
}

describe('learn.module.css: tappable rows cascade', () => {
  it('pins course row children to column 1 at zero specificity, so the tablet .courseMeta column 2 wins', () => {
    expect(css).not.toMatch(/(^|\n)\.courseRow > :not\(\.chevron\)\s*\{/)
    expect(body(':where(.courseRow > :not(.chevron))')).toMatch(/grid-column:\s*1/)
    const tablet = css.slice(css.indexOf('@media (min-width: 768px)'))
    expect(tablet).toMatch(/\.courseMeta \{[^}]*grid-column:\s*2/)
  })

  it('sets row meta 2 px under the title (spec §2)', () => {
    expect(body('.rowText .meta')).toMatch(/margin:\s*2px 0 0/)
  })
})
