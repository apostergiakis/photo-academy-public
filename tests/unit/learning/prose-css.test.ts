import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(process.cwd(), 'src/domains/learning/ui/learn.module.css'), 'utf8')
const rule = (selector: string) => {
  const i = css.search(new RegExp(`(^|\\n|,\\s*)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[,{]`))
  return i < 0 ? '' : css.slice(css.indexOf('{', i), css.indexOf('}', i))
}

describe('learn.module.css: list markers and figures inside Markdown bodies', () => {
  it('gives .prose ul disc and .prose ol decimal markers, after the reset so they win', () => {
    expect(rule('.prose ul')).toMatch(/list-style(-type)?:\s*disc/)
    expect(rule('.prose ol')).toMatch(/list-style(-type)?:\s*decimal/)
    expect(css.lastIndexOf('.prose ul')).toBeGreaterThan(css.indexOf('.lessonGrid ul'))
  })
  it('gives gear tip lists markers too', () => {
    expect(rule('.tipBody ul')).toMatch(/list-style(-type)?:\s*disc/)
    expect(rule('.tipBody ol')).toMatch(/list-style(-type)?:\s*decimal/)
  })
  it('keeps the navigation list reset (list-style none) outside .prose', () => {
    expect(rule('.lessonGrid ul')).toMatch(/list-style:\s*none/)
  })
  it('styles figures and tables, and no longer styles a bare .prose img', () => {
    expect(css).toMatch(/\.figure\b/)
    expect(css).toMatch(/\.prose table/)
    expect(css).not.toMatch(/\.prose img\s*\{/)
  })
  it('no longer needs !important for .selfCheck list markers', () => {
    const selfCheck = /\.page \.selfCheck\s*\{[^}]*\}/.exec(css)?.[0] ?? ''
    expect(selfCheck).toMatch(/list-style:\s*decimal/)
    expect(selfCheck).not.toContain('!important')
  })
})
