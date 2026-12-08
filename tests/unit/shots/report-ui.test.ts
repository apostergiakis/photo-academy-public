import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { REPORT_COPY, reportMessage, type ReportState } from '@/domains/shots/domain/report-reasons'
import { ReportControl } from '@/domains/shots/ui/ReportControl'

// E3 design spec §2.3, §3.3, §5.3, §6: the Report control as the server renders it (button + closed native dialog) and the
// outcome-to-message rules. Opening, focus, Escape, pending, the stale-message reset and the result line after `reported` /
// `already` need showModal() and a browser: the verifier checks them by hand (as for the L8 Delete dialog).
//
// Contract:
//   report-reasons.ts: reportMessage(state) -> null for idle, else { tone: 'success' | 'error', text, link: 'signIn' | 'backToEveryone' | null }.
//     State statuses are the reportShot contract: idle | reported | already | gone | invalid | unauthenticated | error, plus the
//     client-only 'offline' (navigator.onLine false on submit, never sent). Success lines replace the Report button; errors stay in the dialog.
//   REPORT_REASONS = [{ value, label }] with the §5.3 labels; REPORT_COPY holds the other §5.3 strings (key names are suggestions).
//   ui/ReportControl.tsx (client): props { shotId: string; action: (prev: ReportState, fd: FormData) => Promise<ReportState> }.
const A = '11111111-1111-4111-8111-111111111111'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const render = () => renderToStaticMarkup(createElement(ReportControl, { shotId: A, action: async () => ({ status: 'idle' }) satisfies ReportState }))
const split = (html: string) => {
  const m = /<dialog\b[^>]*>[\s\S]*?<\/dialog>/.exec(html)
  return { dialog: m?.[0] ?? '', outside: m ? html.replace(m[0], '') : html }
}
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1] ?? '', label: strip(m[2] ?? '') }))

describe('reportMessage', () => {
  it('says nothing for idle', () => {
    expect(reportMessage({ status: 'idle' })).toBeNull()
  })
  it.each([
    ['reported', "Reported. It's hidden while an admin looks.", 'success', null],
    ['already', "You've already reported this shot. An admin will look at it.", 'success', null],
    ['gone', "This shot isn't on Everyone any more.", 'error', 'backToEveryone'],
    ['invalid', 'Choose a reason, then report.', 'error', null],
    ['unauthenticated', "You're signed out. Sign in and try again.", 'error', 'signIn'],
    ['error', "Couldn't send the report. Try again.", 'error', null],
    ['offline', "You're offline. Try again when you're back online.", 'error', null],
  ] as const)('%s -> the spec copy, tone %s, link %s', (status, expectedText, tone, link) => {
    expect(reportMessage({ status })).toEqual({ tone, text: expectedText, link })
  })
  it('never echoes database text, codes or the reporter: the message depends on the status alone', () => {
    const dirty = { status: 'error', message: 'duplicate key value violates unique constraint', code: '23505', reporter_id: 'x' } as unknown as ReportState
    const m = reportMessage(dirty)
    expect(JSON.stringify(m)).not.toMatch(/duplicate|23505|reporter/)
    expect(m?.text).toBe("Couldn't send the report. Try again.")
  })
  it('keeps the link labels and the dialog strings in REPORT_COPY by value', () => {
    const values = Object.values(REPORT_COPY)
    for (const s of ['Report this shot?', 'Why are you reporting it?', "Only the admin sees reports. The photographer isn't told who reported.", 'Cancel', 'Report shot', 'Reporting…', 'Back to Everyone', 'Sign in', 'Report'])
      expect(values).toContain(s)
  })
  it('uses no names, no "sorry" and no error codes in any message', () => {
    for (const status of ['reported', 'already', 'gone', 'invalid', 'unauthenticated', 'error', 'offline'] as const) {
      expect(reportMessage({ status })?.text).not.toMatch(/sorry|oops|unfortunately|\b\d{3,}\b|reporter/i)
    }
  })
})

describe('ReportControl: button', () => {
  it('renders one quiet "Report" button outside the dialog: type=button, aria-haspopup=dialog, named by its word, icon aria-hidden', () => {
    const { outside } = split(render())
    const trigger = buttons(outside).filter((b) => b.label === 'Report')
    expect(trigger).toHaveLength(1)
    expect(trigger[0]!.attrs).toContain('type="button"')
    expect(trigger[0]!.attrs).toContain('aria-haspopup="dialog"')
    expect(/<button\b[^>]*>[^]*?<svg\b[^>]*aria-hidden="true"[^]*?Report/.exec(outside)).not.toBeNull()
  })
  it('shows no result line before anything is reported', () => {
    expect(render()).not.toMatch(/role="status"[^>]*>[^<]*Reported/)
    expect(strip(render())).not.toContain("It's hidden while an admin looks")
  })
})

describe('ReportControl: dialog (markup)', () => {
  it('is a closed native <dialog> named "Report this shot?" and described by the privacy line', () => {
    const { dialog } = split(render())
    expect(dialog).toMatch(/^<dialog\b/)
    expect(dialog).not.toMatch(/^<dialog\b[^>]*\bopen\b/)
    const labelId = /aria-labelledby="([^"]+)"/.exec(dialog)?.[1]
    const descId = /aria-describedby="([^"]+)"/.exec(dialog)?.[1]
    expect(labelId).toBeTruthy()
    expect(descId).toBeTruthy()
    expect(dialog).toMatch(new RegExp(`<h2[^>]*id="${labelId}"[^>]*>Report this shot\\?</h2>`))
    const body = new RegExp(`id="${descId}"[^>]*>([^<]*)<`).exec(dialog)?.[1]
    expect(text(body ?? '')).toBe("Only the admin sees reports. The photographer isn't told who reported.")
  })

  it('groups four required radios named "reason" in a fieldset with the legend "Why are you reporting it?", none checked, in G4 order', () => {
    const { dialog } = split(render())
    expect(dialog).toMatch(/<fieldset\b[^>]*>\s*<legend\b[^>]*>Why are you reporting it\?<\/legend>/)
    const radios = [...dialog.matchAll(/<input\b[^>]*type="radio"[^>]*>/g)].map((m) => m[0])
    expect(radios).toHaveLength(4)
    for (const r of radios) {
      expect(r).toContain('name="reason"')
      expect(r).toMatch(/\brequired\b/)
      expect(r).not.toMatch(/\bchecked\b/)
    }
    expect(radios.map((r) => /value="([^"]+)"/.exec(r)?.[1])).toEqual(['off_topic', 'personal_or_private', 'offensive', 'other'])
  })

  it('labels each radio with its §5.3 words, the input inside its <label>', () => {
    const { dialog } = split(render())
    const labels = [...dialog.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)].map((m) => ({ inner: m[1] ?? '', words: strip(m[1] ?? '') }))
    expect(labels.map((l) => l.words)).toEqual(["It's off topic for this assignment", 'It shows personal or private details', "It's offensive", 'Something else'])
    for (const l of labels) expect(l.inner).toMatch(/<input\b[^>]*type="radio"/)
  })

  it('posts only the Shot id and the reason: one hidden shotId, no reporter, owner or free-text field', () => {
    const { dialog } = split(render())
    const names = [...dialog.matchAll(/<(?:input|textarea|select)\b[^>]*name="([^"]+)"/g)].map((m) => m[1])
    expect([...new Set(names)].sort()).toEqual(['reason', 'shotId'])
    expect(dialog).not.toMatch(/<textarea/)
    expect(/<input\b[^>]*type="hidden"[^>]*name="shotId"[^>]*value="([^"]+)"/.exec(dialog)?.[1] ?? /<input\b[^>]*name="shotId"[^>]*value="([^"]+)"/.exec(dialog)?.[1]).toBe(A)
  })

  it('has Cancel then Report shot: Cancel a plain button, the confirm a submit, no red/destructive wording', () => {
    const bs = buttons(split(render()).dialog)
    expect(bs.map((b) => b.label)).toEqual(['Cancel', 'Report shot'])
    expect(bs[0]!.attrs).toContain('type="button"')
    expect(bs[1]!.attrs).toContain('type="submit"')
    expect(split(render()).dialog).not.toMatch(/danger|destructive/i)
  })

  it('shows no alert before a result exists', () => {
    expect(split(render()).dialog).not.toContain('role="alert"')
  })
})
