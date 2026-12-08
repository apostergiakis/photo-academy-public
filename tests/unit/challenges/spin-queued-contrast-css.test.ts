import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// S7 rework (red-first). The disabled rule fades `.btn[aria-disabled='true']` to opacity 0.5, which dropped the
// queued "Saved" label to 2.2-3.5:1 (spec S7 §6 needs 4.5:1 in all six themes). Saved keeps aria-disabled but
// gets its own rule: opaque, and the `--fg` on `--bg` pair (18.9:1 light, 18.9:1 dark, whatever the accent).
// Node has no DOM, so this reads the CSS and SpinView as text.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const css = read('src/domains/challenges/ui/spin.module.css').replace(/\/\*[\s\S]*?\*\//g, '')
const view = read('src/domains/challenges/ui/SpinView.tsx')

/** Declaration bodies of every block whose selector list contains `.saved`. */
const saved = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\.saved(?![\w-])/.test(m[1] ?? '')).map((m) => m[2] ?? '')

describe('queued Saved button contrast', () => {
  it('SpinView gives the queued Save button the saved class instead of primary', () => {
    expect(view).toMatch(/view\.queuedMessage\s*\?\s*styles\.saved\s*:\s*styles\.primary/)
    expect(view).toMatch(/\{\.\.\.disabledProps\(!view\.canShoot/)
  })

  it('has its own rule that is fully opaque, beating the disabled 0.5', () => {
    expect(css).toMatch(/\.btn\.saved\[aria-disabled='true'\]\s*\{[^}]*opacity:\s*1\b/)
  })

  it('uses the --fg on --bg token pair for the label', () => {
    const all = saved.join('\n')
    expect(all).toMatch(/color:\s*var\(--fg\)/)
    expect(all).toMatch(/background:\s*var\(--bg\)/)
    expect(all).not.toMatch(/opacity:\s*0?\.\d/)
  })
})
