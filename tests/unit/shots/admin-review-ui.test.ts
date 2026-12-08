import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ReviewState } from '@/domains/shots/domain/admin-review'
import { ReportQueue, type ReportQueueProps } from '@/domains/shots/ui/ReportQueue'
import { ReviewReportsLink } from '@/domains/shots/ui/ReviewReportsLink'
import ReportsError from '@/app/(app)/admin/reports/error'

// E4 design spec §2-§6, §9: the queue, its one shared confirm dialog, the Me Admin box and the error page, as the server renders
// them (dialog closed). Opening, focus, Escape, pending ("Restoring…"/"Removing…", aria-busy) and the focus move to the status line
// after `ok` need showModal() and a browser: the verifier checks them by hand (as for L8 Delete and E3 Report).
//
// Contract (key names free, strings and roles fixed by the spec):
//   ui/ReportQueue.tsx (client): props { items, action, initial? }. items = reportQueue() rows. action = resolveShotReports.
//     `initial` is a TEST SEAM the spec does not name: { confirm?: { shotId, action }, state?: ReviewState }. It renders the single
//     shared dialog already pointed at that Shot/action, and/or with that result already in state (what a click and a server answer
//     would produce), because renderToStaticMarkup cannot click. The row list and the status line are the queue's; the count line and
//     breadcrumbs are the route's (admin-review-route.test.ts).
//   ui/ReviewReportsLink.tsx (server): props { count: number | null } (null = the count failed).
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1] ?? '', label: strip(m[2] ?? '') }))
const split = (html: string) => {
  const m = /<dialog\b[^>]*>[\s\S]*?<\/dialog>/.exec(html)
  return { dialog: m?.[0] ?? '', outside: m ? html.replace(m[0], '') : html }
}
// Rows = the slices of the markup (dialog removed) that start at each <li aria-labelledby>, so nested reason <li>s stay inside their row.
const rowsOf = (html: string) => {
  const outside = split(html).outside
  const starts = [...outside.matchAll(/<li\b[^>]*aria-labelledby=/g)].map((m) => m.index ?? 0)
  return starts.map((at, i) => outside.slice(at, starts[i + 1] ?? outside.length))
}
/** The text of the element carrying `id` (up to its own closing tag). */
const byId = (html: string, id: string) => {
  const m = new RegExp(`<(\\w+)\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</\\1>`).exec(html)
  return m ? strip(m[2] ?? '') : null
}

const items: ReportQueueProps['items'] = [
  { shotId: A, thumbUrl: 'https://r2.test/a-thumb', reasons: [{ reason: 'offensive', count: 2 }, { reason: 'off_topic', count: 1 }], reportCount: 3, firstReportedAt: '2026-10-17T12:00:00Z' },
  { shotId: B, thumbUrl: null, reasons: [{ reason: 'other', count: 1 }], reportCount: 1, firstReportedAt: '2026-10-16T12:00:00Z' },
]
const action: ReportQueueProps['action'] = async () => ({ status: 'idle' })
const render = (over: Partial<ReportQueueProps> = {}) => renderToStaticMarkup(createElement(ReportQueue, { items, action, ...over }))

describe('ReportQueue: rows', () => {
  it('lists the Shots as <ul aria-label="Reported shots"> of <li aria-labelledby> rows, in the order given (oldest first is the server\'s job)', () => {
    const html = render()
    expect(html).toMatch(/<ul\b[^>]*aria-label="Reported shots"/)
    const rows = rowsOf(html)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toContain('a-thumb')
  })

  it('names each row by its h2 ("3 reports", "1 report") through aria-labelledby', () => {
    const rows = rowsOf(render())
    const headings = rows.map((r) => {
      const labelId = /<li\b[^>]*aria-labelledby="([^"]+)"/.exec(r)?.[1]
      expect(labelId).toBeTruthy()
      return byId(r, labelId!)
    })
    expect(headings).toEqual(['3 reports', '1 report'])
    expect(rows[0]).toMatch(/<h2\b/)
  })

  it('shows the first-reported date under the heading in the L6 format', () => {
    const [a, b] = rowsOf(render())
    expect(strip(a!)).toContain('First reported 17 October 2026')
    expect(strip(b!)).toContain('First reported 16 October 2026')
  })

  it('lists the reasons in <ul aria-label="Reasons"> as "label · count", in REPORT_REASONS order, with no zero-count reason', () => {
    const [a] = rowsOf(render())
    const list = /<ul\b[^>]*aria-label="Reasons"[^>]*>([\s\S]*?)<\/ul>/.exec(a!)?.[1] ?? ''
    expect([...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => strip(m[1] ?? ''))).toEqual(["It's off topic for this assignment · 1", "It's offensive · 2"])
    expect(strip(a!)).not.toContain('Something else')
  })

  it('shows the thumbnail uncropped with the alt "Reported shot, first reported <date>", and not inside a link (§10.1: no lightbox)', () => {
    const [a] = rowsOf(render())
    const img = /<img\b[^>]*>/.exec(a!)?.[0] ?? ''
    expect(img).toContain('a-thumb')
    expect(text(img)).toContain('alt="Reported shot, first reported 17 October 2026"')
    expect(a).not.toMatch(/<a\b/)
  })

  it('has Restore and Remove from Everyone in each row: type=button, aria-haspopup=dialog, named by their words, icon aria-hidden, described by the row heading', () => {
    const rows = rowsOf(render())
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      const bs = buttons(row)
      expect(bs.map((b) => b.label)).toEqual(['Restore', 'Remove from Everyone'])
      const headingId = /<li\b[^>]*aria-labelledby="([^"]+)"/.exec(row)?.[1]
      for (const b of bs) {
        expect(b.attrs).toContain('type="button"')
        expect(b.attrs).toContain('aria-haspopup="dialog"')
        expect(b.attrs).not.toMatch(/\bdisabled\b/)
        expect(/aria-describedby="([^"]+)"/.exec(b.attrs)?.[1]?.split(' ')).toContain(headingId)
      }
      expect([...row.matchAll(/<button\b[^>]*>\s*<svg\b[^>]*aria-hidden="true"/g)]).toHaveLength(2)
    }
  })

  it('shows the unavailable tile instead of an <img> when the signed URL is null, and still offers both actions enabled', () => {
    const [, b] = rowsOf(render())
    expect(b).not.toMatch(/<img\b/)
    expect(strip(b!)).toContain('Image unavailable')
    expect(strip(b!)).toContain('Reported shot, first reported 16 October 2026, image unavailable')
    expect(buttons(b!).map((x) => x.label)).toEqual(['Restore', 'Remove from Everyone'])
    for (const x of buttons(b!)) expect(x.attrs).not.toMatch(/\bdisabled\b/)
  })

  it('shows no reporter, owner or id text in the visible rows', () => {
    const visible = strip(split(render()).outside)
    expect(visible).not.toMatch(/reporter|username|photographer/i)
    expect(visible).not.toContain(A)
  })

  it('renders an empty polite status region (role=status, aria-atomic, tabIndex -1) even with no result, so a later result is announced', () => {
    const { outside } = split(render())
    const m = /<(\w+)\b([^>]*role="status"[^>]*)>([\s\S]*?)<\/\1>/.exec(outside)
    expect(m).not.toBeNull()
    expect(m![2]).toContain('aria-atomic="true"')
    expect(m![2]).toContain('tabindex="-1"')
    expect(strip(m![3] ?? '')).toBe('')
  })

  it('with no rows and no result shows the empty block: "No open reports." and "When a member reports a shot, it shows here." and the Back to Me link', () => {
    const html = render({ items: [] })
    expect(html).not.toMatch(/aria-label="Reported shots"/)
    const s = strip(html)
    expect(s).toContain('No open reports.')
    expect(s).toContain('When a member reports a shot, it shows here.')
    expect(/<a\b[^>]*href="\/me"[^>]*>[\s\S]*?Back to Me/.exec(html)).not.toBeNull()
  })

  it('does not show the empty block while rows exist', () => {
    expect(strip(render())).not.toContain('No open reports.')
  })
})

describe('ReportQueue: shared confirm dialog (markup)', () => {
  const restoring = { confirm: { shotId: A, action: 'restored' as const } }
  const removing = { confirm: { shotId: B, action: 'removed' as const } }

  it('renders exactly one closed native <dialog>, not one per row', () => {
    const html = render({ initial: restoring })
    expect(html.match(/<dialog\b/g)).toHaveLength(1)
    expect(split(html).dialog).not.toMatch(/^<dialog\b[^>]*\bopen\b/)
  })

  it('Restore: named "Restore this shot?", described by the body and the privacy line, confirm "Restore shot"', () => {
    const { dialog } = split(render({ initial: restoring }))
    const labelId = /aria-labelledby="([^"]+)"/.exec(dialog)?.[1]
    const descIds = /aria-describedby="([^"]+)"/.exec(dialog)?.[1]?.split(' ') ?? []
    expect(byId(dialog, labelId ?? '')).toBe('Restore this shot?')
    expect(dialog).toMatch(new RegExp(`<h2[^>]*id="${labelId}"`))
    const described = descIds.map((id) => byId(dialog, id)).join(' ')
    expect(described).toContain('It goes back on Everyone for every member, and its reports are closed.')
    expect(described).toContain("The photographer isn't told who reported.")
    expect(buttons(dialog).map((b) => b.label)).toEqual(['Cancel', 'Restore shot'])
  })

  it('Remove from Everyone: named "Remove this shot from Everyone?", body says "Nothing is deleted.", privacy line, confirm "Remove from Everyone"', () => {
    const { dialog } = split(render({ initial: removing }))
    const labelId = /aria-labelledby="([^"]+)"/.exec(dialog)?.[1]
    const descIds = /aria-describedby="([^"]+)"/.exec(dialog)?.[1]?.split(' ') ?? []
    expect(byId(dialog, labelId ?? '')).toBe('Remove this shot from Everyone?')
    const described = descIds.map((id) => byId(dialog, id)).join(' ')
    expect(described).toContain('It stays off Everyone and its reports are closed. The photographer keeps it in My shots and can still delete it. Nothing is deleted.')
    expect(described).toContain("The photographer isn't told who reported.")
    expect(buttons(dialog).map((b) => b.label)).toEqual(['Cancel', 'Remove from Everyone'])
  })

  it('has Cancel as a plain button and the confirm as a submit, neither styled as destructive', () => {
    for (const initial of [restoring, removing]) {
      const { dialog } = split(render({ initial }))
      const bs = buttons(dialog)
      expect(bs[0]!.attrs).toContain('type="button"')
      expect(bs[1]!.attrs).toContain('type="submit"')
      expect(dialog).not.toMatch(/danger|destructive/i)
    }
  })

  it('posts only the Shot id and the action: hidden shotId and action carry the confirming Shot and its action, nothing else', () => {
    for (const [initial, shotId, act] of [[restoring, A, 'restored'], [removing, B, 'removed']] as const) {
      const { dialog } = split(render({ initial }))
      const fields = [...dialog.matchAll(/<input\b[^>]*>/g)].map((m) => m[0])
      const byName = Object.fromEntries(fields.map((f) => [/name="([^"]+)"/.exec(f)?.[1], /value="([^"]*)"/.exec(f)?.[1]]))
      expect(byName).toEqual({ shotId, action: act })
      for (const f of fields) expect(f).toContain('type="hidden"')
      expect(dialog).not.toMatch(/<textarea|<select/)
    }
  })

  it('shows no alert before a result exists', () => {
    expect(split(render({ initial: restoring })).dialog).not.toContain('role="alert"')
  })
})

describe('ReportQueue: results', () => {
  const alertOf = (state: ReviewState, act: 'restored' | 'removed' = 'restored') => {
    const { dialog } = split(render({ initial: { confirm: { shotId: A, action: act }, state } }))
    const m = /<(\w+)\b[^>]*role="alert"[^>]*>([\s\S]*?)<\/\1>\s*(?=<div|<\/form|<button)/.exec(dialog) ?? /<(\w+)\b[^>]*role="alert"[^>]*>([\s\S]*?)<\/\1>/.exec(dialog)
    return { dialog, tag: m?.[0] ?? null, words: m ? strip(m[2] ?? '') : null }
  }

  it.each([
    ['not_admin', "Couldn't review this shot. Reload the page and try again."],
    ['invalid', "Couldn't review this shot. Reload the page and try again."],
    ['error', "Couldn't save your decision. Try again."],
    ['offline', "You're offline. Try again when you're back online."],
  ] as const)('%s -> the dialog alert reads the spec copy, buttons enabled', (status, copy) => {
    const { dialog, tag, words } = alertOf({ status })
    expect(tag).toContain('tabindex="-1"')
    expect(words).toBe(copy)
    for (const b of buttons(dialog)) expect(b.attrs).not.toMatch(/\bdisabled\b/)
  })

  it('gone -> the alert reads the gone line and offers the "Update the list" link to /admin/reports', () => {
    const { dialog, words } = alertOf({ status: 'gone' })
    expect(words).toContain("This shot is no longer shared, so there's nothing to review.")
    expect(/<a\b[^>]*href="\/admin\/reports"[^>]*>\s*Update the list\s*<\/a>/.exec(dialog)).not.toBeNull()
  })

  it.each(['error', 'not_admin', 'invalid', 'offline'] as const)('%s offers no "Update the list" link (only gone does)', (status) => {
    expect(alertOf({ status }).dialog).not.toContain('Update the list')
  })

  it.each([
    ['restored', "Shot restored. It's back on Everyone."],
    ['removed', 'Shot removed from Everyone. The photographer still has it in My shots.'],
  ] as const)('ok (%s) -> the status line reads "%s", with a Check icon, and the dialog shows no alert', (act, copy) => {
    const html = render({ items: [items[1]!], initial: { state: { status: 'ok', action: act } } })
    const { outside, dialog } = split(html)
    const m = /<(\w+)\b[^>]*role="status"[^>]*>([\s\S]*?)<\/\1>/.exec(outside)
    expect(strip(m?.[2] ?? '')).toBe(copy)
    expect(m?.[2]).toMatch(/<svg\b[^>]*aria-hidden="true"/)
    expect(dialog).not.toContain('role="alert"')
  })

  it('ok on the last row shows the status line and the empty block together (the status survives its row)', () => {
    const html = render({ items: [], initial: { state: { status: 'ok', action: 'removed' } } })
    const s = strip(html)
    expect(s).toContain('Shot removed from Everyone. The photographer still has it in My shots.')
    expect(s).toContain('No open reports.')
    expect(s.indexOf('Shot removed')).toBeLessThan(s.indexOf('No open reports.'))
  })
})

describe('ReviewReportsLink: Me Admin box', () => {
  const render = (count: number | null) => renderToStaticMarkup(createElement(ReviewReportsLink, { count }))
  const link = (html: string) => {
    const m = /<a\b([^>]*)>([\s\S]*?)<\/a>/.exec(html)
    return { attrs: m?.[1] ?? '', name: strip(m?.[2] ?? ''), inner: m?.[2] ?? '' }
  }

  it('is a <section aria-labelledby> region named by an h2 "Admin"', () => {
    const html = render(2)
    const id = /<section\b[^>]*aria-labelledby="([^"]+)"/.exec(html)?.[1]
    expect(id).toBeTruthy()
    expect(html).toMatch(new RegExp(`<h2[^>]*id="${id}"[^>]*>Admin</h2>`))
  })

  it.each([[2, 'Review reports (2)'], [1, 'Review reports (1)']])('N=%i: one link "%s" to /admin/reports, Flag icon aria-hidden, no "No open reports"', (n, name) => {
    const html = render(n)
    const l = link(html)
    expect(l.name).toBe(name)
    expect(l.attrs).toContain('href="/admin/reports"')
    expect(l.inner).toMatch(/<svg\b[^>]*aria-hidden="true"/)
    expect(strip(html)).not.toContain('No open reports')
  })

  it('N=0: the link is named "Review reports" and "No open reports" sits beside it, outside the link name', () => {
    const html = render(0)
    expect(link(html).name).toBe('Review reports')
    expect(link(html).attrs).toContain('href="/admin/reports"')
    expect(strip(html)).toContain('No open reports')
    expect(link(html).inner).not.toContain('No open reports')
  })

  it('count failed (null): the link alone, no count and no "No open reports"', () => {
    const html = render(null)
    expect(link(html).name).toBe('Review reports')
    expect(strip(html)).not.toMatch(/No open reports|\(\d+\)/)
  })
})

describe('admin/reports error page', () => {
  const html = renderToStaticMarkup(createElement(ReportsError, { error: new Error('permission denied for table reports'), reset: () => {} }))
  it("shows the h1 \"Couldn't load reports\", the one line, a Try again button and a Back to Me link, and never the error text", () => {
    expect(html).toMatch(/<h1\b[^>]*>Couldn(?:'|&#x27;)t load reports<\/h1>/)
    expect(strip(html)).toContain('Something went wrong loading the reports. Try again, or go back to Me.')
    expect(buttons(html).map((b) => b.label)).toEqual(['Try again'])
    expect(buttons(html)[0]!.attrs).toContain('type="button"')
    expect(/<a\b[^>]*href="\/me"[^>]*>\s*Back to Me\s*<\/a>/.exec(html)).not.toBeNull()
    expect(html).not.toMatch(/permission denied/)
  })
})
