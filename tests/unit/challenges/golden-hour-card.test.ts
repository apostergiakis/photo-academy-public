import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// S9 GoldenHourCard, rendered to static HTML (the repo has no DOM library, as gear-picker.test.ts and
// bookmark-button.test.ts). Red first: challenges/ui/GoldenHourCard.tsx does not exist yet.
//
// What this file CAN prove: the first paint (skeleton before hydration), the hydrated first render for each zone
// source, that rendering alone never touches geolocation, the network, storage or the actions, and (static source
// checks) where geolocation, storage and the network are referenced. What it CANNOT prove without a DOM: clicks, the
// exact-location and save and clear flows. Those are listed as todo below; see the report.
//
// The hydrated flag is a useSyncExternalStore with a false server snapshot (the SpinWhen and AppearancePicker pattern).
// renderToStaticMarkup always takes the server snapshot, so `hydrated.on` makes the override return the client one.
const hydrated = vi.hoisted(() => ({ on: false }))
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>()
  return {
    ...real,
    useSyncExternalStore: ((subscribe: never, getSnapshot: () => unknown, getServerSnapshot?: () => unknown) =>
      hydrated.on ? getSnapshot() : (getServerSnapshot ?? getSnapshot)()) as typeof real.useSyncExternalStore,
  }
})
const { GoldenHourCard } = await import('@/domains/challenges/ui/GoldenHourCard')

const NOW = new Date('2026-06-21T09:00:00Z') // 12:00 in Athens
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => decode(html.replace(/<[^>]*>/g, ''))

const spies = {
  getCurrentPosition: vi.fn(),
  watchPosition: vi.fn(),
  fetch: vi.fn(),
  storage: vi.fn(),
  save: vi.fn(async (zone: string) => ({ status: 'saved' as const, zone })),
  clear: vi.fn(async () => ({ status: 'cleared' as const })),
}
const fakeStorage = () =>
  new Proxy({}, { get: (_t, prop) => (prop === 'length' ? 0 : () => spies.storage(String(prop))) })

let browserZone: string | null = 'Europe/Athens'
const realResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions
const deviceZone = realResolvedOptions.call(new Intl.DateTimeFormat()).timeZone

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  hydrated.on = true
  browserZone = 'Europe/Athens'
  // The browser zone is read with Intl.DateTimeFormat().resolvedOptions().timeZone; pretend the device is elsewhere.
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) {
    const options = realResolvedOptions.call(this)
    return options.timeZone === deviceZone ? { ...options, timeZone: browserZone as string } : options
  })
  Object.defineProperty(globalThis.navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: spies.getCurrentPosition, watchPosition: spies.watchPosition },
  })
  vi.stubGlobal('fetch', spies.fetch)
  vi.stubGlobal('localStorage', fakeStorage())
  vi.stubGlobal('sessionStorage', fakeStorage())
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (globalThis.navigator as { geolocation?: unknown }).geolocation
  for (const spy of Object.values(spies)) spy.mockClear()
})

const render = (homeZone: string | null = null) =>
  renderToStaticMarkup(createElement(GoldenHourCard, { homeZone, saveHomeZone: spies.save, clearHomeZone: spies.clear }))
const button = (html: string, name: string) =>
  [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1] ?? '', name: strip(m[2] ?? '').trim() })).find((b) => b.name === name)
const region = (html: string, role: 'status' | 'alert') => strip(new RegExp(`<p[^>]*role="${role}"[^>]*>([\\s\\S]*?)</p>`).exec(html)?.[1] ?? '')
const text = (html: string) => strip(html)

describe('GoldenHourCard before hydration (server render and first client render)', () => {
  beforeEach(() => {
    hydrated.on = false
  })

  it('renders the region heading and a skeleton: no times, no approx text, no controls', () => {
    const html = render('Asia/Tokyo')
    expect(html).toMatch(/<section[^>]*aria-labelledby="([^"]+)"[\s\S]*<h2[^>]*id="\1"[^>]*>Golden and blue hour<\/h2>/)
    expect(text(html)).not.toMatch(/\d\d:\d\d/)
    expect(text(html)).not.toContain('approx')
    expect(html).not.toContain('<button')
    expect(html).not.toContain('<select')
    expect(html).not.toContain('<dl')
  })

  it('is identical whatever the browser zone is, so the server and client first renders cannot mismatch', () => {
    browserZone = 'Europe/Athens'
    const athens = render()
    browserZone = 'Asia/Tokyo'
    expect(render()).toBe(athens)
  })

  it('does not touch geolocation, the network, storage or the actions', () => {
    render()
    expect(spies.getCurrentPosition).not.toHaveBeenCalled()
    expect(spies.fetch).not.toHaveBeenCalled()
    expect(spies.storage).not.toHaveBeenCalled()
    expect(spies.save).not.toHaveBeenCalled()
  })
})

describe('GoldenHourCard approx times for the browser zone (no permission prompt)', () => {
  it('is a region named Golden and blue hour, with the next line as a paragraph and approx', () => {
    const html = render()
    expect(html).toMatch(/<section[^>]*aria-labelledby="([^"]+)"[\s\S]*<h2[^>]*id="\1"[^>]*>Golden and blue hour<\/h2>/)
    const paragraphs = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => strip(m[1] ?? ''))
    expect(paragraphs.some((p) => /^Golden hour \d\d:\d\d–\d\d:\d\d · approx\.$/.test(p))).toBe(true)
  })

  it('has Morning and Evening h3 groups, each a definition list of Blue hour and Golden hour terms', () => {
    const html = render()
    expect([...html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => strip(m[1] ?? ''))).toEqual(['Morning', 'Evening'])
    expect((html.match(/<dl\b/g) ?? []).length).toBe(2)
    expect([...html.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>/g)].map((m) => strip(m[1] ?? ''))).toEqual(['Blue hour', 'Golden hour', 'Golden hour', 'Blue hour'])
    const values = [...html.matchAll(/<dd\b[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => strip(m[1] ?? ''))
    expect(values).toHaveLength(4)
    for (const v of values) expect(v).toMatch(/^\d\d:\d\d–\d\d:\d\d$/)
  })

  it('says the times are approx. for the browser zone', () => {
    expect(text(render())).toContain("Approx. for Athens (Europe), from your browser's timezone.")
  })

  it('has "Use my exact location" and a collapsed "Change timezone" with aria-expanded and aria-controls, and no select yet', () => {
    const html = render()
    expect(button(html, 'Use my exact location')?.attrs).toContain('type="button"')
    const change = button(html, 'Change timezone')
    expect(change?.attrs).toContain('aria-expanded="false"')
    expect(change?.attrs).toContain('aria-controls=')
    expect(html).not.toContain('<select')
  })

  it('announces nothing on first render: the status region is empty and there is no alert', () => {
    const html = render()
    expect(region(html, 'status')).toBe('')
    expect(region(html, 'alert')).toBe('')
  })

  it('on first render makes no geolocation request, no network call, no storage access and no action call', () => {
    render()
    render('Asia/Tokyo')
    expect(spies.getCurrentPosition).not.toHaveBeenCalled()
    expect(spies.watchPosition).not.toHaveBeenCalled()
    expect(spies.fetch).not.toHaveBeenCalled()
    expect(spies.storage).not.toHaveBeenCalled()
    expect(spies.save).not.toHaveBeenCalled()
    expect(spies.clear).not.toHaveBeenCalled()
  })

  it('renders no coordinates anywhere', () => {
    expect(text(render())).not.toMatch(/\d{1,3}\.\d{2,}|°/)
  })
})

describe('GoldenHourCard zone sources', () => {
  it('a saved Home zone is used instead of the browser zone', () => {
    const t = text(render('Asia/Tokyo'))
    expect(t).toContain('Approx. for Tokyo (Asia), your home zone.')
    expect(t).not.toContain('Athens')
  })

  it('a saved zone that is no longer listed falls back to the browser zone', () => {
    expect(text(render('Mars/Base'))).toContain("Approx. for Athens (Europe), from your browser's timezone.")
  })

  it('a legacy browser zone name still resolves: Asia/Calcutta shows Kolkata', () => {
    browserZone = 'Asia/Calcutta'
    expect(text(render())).toContain("Approx. for Kolkata (Asia), from your browser's timezone.")
  })

  it('an unknown browser zone and no saved zone shows the picker open, not times', () => {
    browserZone = 'UTC'
    const html = render()
    expect(text(html)).toContain("Choose your timezone to see today's golden and blue hour.")
    expect(html).not.toContain('<dl')
    expect(html).not.toMatch(/\d\d:\d\d–\d\d:\d\d/)
    expect(html).toMatch(/<label[^>]*for="([^"]+)"[^>]*>Timezone<\/label>[\s\S]*<select[^>]*id="\1"/)
    expect(html).toMatch(/<option[^>]*disabled[^>]*>Choose a timezone<\/option>/)
    expect(button(html, 'Change timezone')?.attrs).toContain('aria-expanded="true"')
    expect(button(html, 'Clear home zone')).toBeUndefined()
  })

  it('an unknown zone still does not touch geolocation, the network, storage or the actions, and does not focus anything', () => {
    browserZone = 'UTC'
    const html = render()
    expect(html).not.toContain('autofocus')
    expect(spies.getCurrentPosition).not.toHaveBeenCalled()
    expect(spies.fetch).not.toHaveBeenCalled()
    expect(spies.storage).not.toHaveBeenCalled()
    expect(spies.save).not.toHaveBeenCalled()
    expect(spies.clear).not.toHaveBeenCalled()
  })
})

describe('GoldenHourCard without geolocation', () => {
  it('does not render "Use my exact location" when the browser has no geolocation, and keeps Change timezone', () => {
    delete (globalThis.navigator as { geolocation?: unknown }).geolocation
    const html = render()
    expect(button(html, 'Use my exact location')).toBeUndefined()
    expect(button(html, 'Change timezone')).toBeDefined()
    expect(text(html)).toMatch(/Golden hour \d\d:\d\d–\d\d:\d\d · approx\./)
  })
})

describe('GoldenHourCard interactions (need a DOM; not provable in this repo today)', () => {
  // The repo has no jsdom, happy-dom or @testing-library; adding one is a dependency change that needs the owner.
  // Until then these are covered by the model tests (statusFor, alertFor, canSave, locationNotice, resolvePosition),
  // the readExactLocation tests (denied, unavailable, single call, rounding) and S10 (Playwright).
  it.todo('click Use my exact location calls getCurrentPosition once; before the click it was called 0 times')
  it.todo('denied location keeps the zone result with approx and shows the blocked notice')
  it.todo('unavailable location keeps the zone result and shows the could-not-get notice')
  it.todo('picking a zone recomputes the times and does NOT call saveHomeZone')
  it.todo('Save as my home zone calls saveHomeZone with the picked zone; Clear home zone calls clearHomeZone')
  it.todo('a save error shows the alert and keeps the pick; an offline save sends nothing')
  it.todo('no fetch and no localStorage or sessionStorage write during any interaction')
})

describe('GoldenHourCard.tsx source (static)', () => {
  const raw = readFileSync(join(process.cwd(), 'src/domains/challenges/ui/GoldenHourCard.tsx'), 'utf8')
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

  it("is a client component and takes zone lookups from the client-safe identity entry, never the barrel's runtime", () => {
    expect(raw.trimStart()).toMatch(/^['"]use client['"]/)
    expect(code).toMatch(/from\s+['"]@\/domains\/identity\/client['"]/)
    const identityImports = [...code.matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s+['"](@\/domains\/identity[^'"]*)['"]/gm)]
    for (const [, typeOnly, from] of identityImports) {
      expect(typeOnly !== undefined || from === '@/domains/identity/client').toBe(true)
    }
  })

  it('imports no server module, server-only, next navigation, or another context internals', () => {
    for (const banned of [/server-only/, /from\s+['"][^'"]*\/server\//, /from\s+['"]next\//, /from\s+['"]@supabase/, /@\/domains\/(?!challenges)[a-z]+\/(domain|server|ui)\//]) {
      expect(code).not.toMatch(banned)
    }
  })

  it.each(['fetch', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie', 'console', 'XMLHttpRequest', 'sendBeacon', 'revalidatePath'])(
    'does not reference %s',
    (name) => {
      expect(code).not.toMatch(new RegExp(`\\b${name}\\b`))
    },
  )

  it('never puts a position in the URL', () => {
    expect(code).not.toMatch(/\b(useRouter|useSearchParams|router\.(push|replace)|history\.(push|replace)State|location\.(href|assign|replace|search|hash))\b/)
  })

  it('reads the device position only through readExactLocation, never getCurrentPosition or watchPosition directly', () => {
    expect(code).toMatch(/\breadExactLocation\b/)
    expect(code).not.toMatch(/\bgetCurrentPosition\b/)
    expect(code).not.toMatch(/\bwatchPosition\b/)
  })

  it('does not read geolocation inside an effect (effects do not run in static render, so this is checked in source)', () => {
    const calls: string[] = []
    for (const m of code.matchAll(/use(?:Layout)?Effect\(/g)) {
      let depth = 1
      let end = m.index + m[0].length
      while (depth > 0 && end < code.length) {
        const ch = code[end++]
        if (ch === '(') depth++
        else if (ch === ')') depth--
      }
      calls.push(code.slice(m.index, end))
    }
    for (const effect of calls) expect(effect).not.toMatch(/readExactLocation|geolocation/)
  })
})
