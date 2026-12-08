import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// S5 rework round 2 (red-first). CSS Modules merge every rule of the same class name, so the reel strip
// (Wheel.tsx: flex-direction column + transform transition) and the past-spin mini-frame strip (PastSpins.tsx:
// horizontal pair, spec §2) collided on `.strip` and the mini frames stacked vertically. Node has no DOM, so
// this reads the CSS and the two components as text.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const css = read('src/domains/challenges/ui/spin.module.css')
const classOf = (file: string, attr: RegExp) => attr.exec(read(file))?.[1]
const pastStrip = classOf('src/domains/challenges/ui/PastSpins.tsx', /aria-hidden="true" className=\{styles\.(\w+)\}/)
const reelStrip = classOf('src/domains/challenges/ui/Wheel.tsx', /className=\{styles\.(\w+)\}\s*style=\{\{\s*transform/)

/** Every declaration block whose selector list contains the plain class `.name`, at any @media depth. */
const blocks = (name: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => new RegExp(`\\.${name}(?![\\w-])`).test((m[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '')))
    .map((m) => m[2] ?? '')

describe('spin.module.css class collisions', () => {
  it('finds the class PastSpins uses for its mini-frame strip', () => {
    expect(pastStrip).toBeTruthy()
    expect(reelStrip).toBeTruthy()
  })

  it('does not reuse the reel strip class for the past-spin mini frames', () => {
    expect(pastStrip).not.toBe(reelStrip)
  })

  it('keeps the past-spin strip a horizontal row: no block of its class stacks it in a column', () => {
    const all = blocks(pastStrip ?? 'strip').join('\n')
    expect(all).toMatch(/display:\s*flex/)
    expect(all).not.toMatch(/flex-direction:\s*column/)
    expect(all).not.toMatch(/transition:/)
  })

  it('defines each top-level class once, so no two components share a merged rule', () => {
    const top = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
    const names = [...top.matchAll(/(?:^|\})\s*\.(\w+)\s*\{/g)].map((m) => m[1])
    const dupes = names.filter((n, i) => names.indexOf(n) !== i)
    expect([...new Set(dupes)]).toEqual([])
  })
})
