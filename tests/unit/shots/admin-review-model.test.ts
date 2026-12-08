import { describe, expect, it } from 'vitest'
import { ADMIN_REVIEW_COPY, meLinkLabel, reasonLines, reportsLabel, reviewMessage, shotsToReview, type ReviewState } from '@/domains/shots/domain/admin-review'

// E4 design spec §5, §9 (domain/admin-review.ts). Contract (key names are free, the strings are fixed):
//   ADMIN_REVIEW_COPY: every §5 string, by value.
//   reviewMessage(state) -> null for idle, else { tone, text, link: { label, href } | null, where: 'status' | 'dialog' }.
//     States: idle | ok (with action 'restored' | 'removed') | not_admin | gone | invalid | error | offline (client only).
//   shotsToReview(n) -> "1 shot to review" | "n shots to review"; reportsLabel(n) -> "1 report" | "n reports".
//   reasonLines([{ reason, count }]) -> "label · count" in REPORT_REASONS order, reasons with 0 reports and unknown reasons left out.
//   meLinkLabel(count | null) -> "Review reports (N)" for N >= 1, else "Review reports" (zero, or the count failed: null).
describe('ADMIN_REVIEW_COPY', () => {
  it('holds the §5 strings verbatim', () => {
    const values = Object.values(ADMIN_REVIEW_COPY)
    for (const s of [
      'Admin', 'No open reports', 'Review reports', 'Reported shots are hidden from Everyone until you decide. You see the reasons, never who reported.',
      'Reported shots', 'Reasons', 'Restore', 'Remove from Everyone', 'No open reports.', 'When a member reports a shot, it shows here.', 'Back to Me',
      "Shot restored. It's back on Everyone.", 'Shot removed from Everyone. The photographer still has it in My shots.',
      'Restore this shot?', 'It goes back on Everyone for every member, and its reports are closed.',
      'Remove this shot from Everyone?', 'It stays off Everyone and its reports are closed. The photographer keeps it in My shots and can still delete it. Nothing is deleted.',
      "The photographer isn't told who reported.", 'Cancel', 'Restore shot', 'Restoring…', 'Removing…', "This shot is no longer shared, so there's nothing to review.",
      'Update the list', "Couldn't review this shot. Reload the page and try again.", "Couldn't save your decision. Try again.",
      "You're offline. Try again when you're back online.", "Couldn't load reports", 'Something went wrong loading the reports. Try again, or go back to Me.', 'Try again',
    ])
      expect(values, s).toContain(s)
  })
})

describe('reviewMessage', () => {
  it('says nothing for idle', () => {
    expect(reviewMessage({ status: 'idle' })).toBeNull()
  })
  it.each([
    [{ status: 'ok', action: 'restored' }, 'success', 'status', "Shot restored. It's back on Everyone.", null],
    [{ status: 'ok', action: 'removed' }, 'success', 'status', 'Shot removed from Everyone. The photographer still has it in My shots.', null],
    [{ status: 'not_admin' }, 'error', 'dialog', "Couldn't review this shot. Reload the page and try again.", null],
    [{ status: 'gone' }, 'error', 'dialog', "This shot is no longer shared, so there's nothing to review.", { label: 'Update the list', href: '/admin/reports' }],
    [{ status: 'invalid' }, 'error', 'dialog', "Couldn't review this shot. Reload the page and try again.", null],
    [{ status: 'error' }, 'error', 'dialog', "Couldn't save your decision. Try again.", null],
    [{ status: 'offline' }, 'error', 'dialog', "You're offline. Try again when you're back online.", null],
  ] as [ReviewState, string, string, string, { label: string; href: string } | null][])('%j -> %s in the %s: "%s"', (state, tone, where, text, link) => {
    expect(reviewMessage(state)).toEqual({ tone, where, text, link })
  })
  it('depends on the status alone: no database text, codes, names or apology words', () => {
    const dirty = { status: 'error', message: 'permission denied for table reports', code: '42501', reporter_id: 'x' } as unknown as ReviewState
    expect(JSON.stringify(reviewMessage(dirty))).not.toMatch(/permission|42501|reporter/)
    for (const status of ['not_admin', 'gone', 'invalid', 'error', 'offline'] as const)
      expect(reviewMessage({ status })?.text).not.toMatch(/sorry|oops|unfortunately|\b\d{3,}\b/i)
  })
})

describe('count formatters', () => {
  it.each([[1, '1 shot to review'], [3, '3 shots to review'], [12, '12 shots to review']])('shotsToReview(%i) = %s', (n, s) => {
    expect(shotsToReview(n)).toBe(s)
  })
  it.each([[1, '1 report'], [2, '2 reports'], [10, '10 reports']])('reportsLabel(%i) = %s', (n, s) => {
    expect(reportsLabel(n)).toBe(s)
  })
  it.each([[2, 'Review reports (2)'], [1, 'Review reports (1)'], [0, 'Review reports'], [null, 'Review reports']])('meLinkLabel(%s) = %s', (n, s) => {
    expect(meLinkLabel(n)).toBe(s)
  })
})

describe('reasonLines', () => {
  it('follows REPORT_REASONS order whatever order the reasons arrive in', () => {
    expect(reasonLines([{ reason: 'other', count: 1 }, { reason: 'offensive', count: 2 }, { reason: 'off_topic', count: 3 }])).toEqual([
      "It's off topic for this assignment · 3",
      "It's offensive · 2",
      'Something else · 1',
    ])
  })
  it('leaves out reasons with 0 reports, and a forged reason it has no label for', () => {
    expect(reasonLines([{ reason: 'offensive', count: 0 }, { reason: 'personal_or_private', count: 1 }, { reason: 'hacker', count: 4 }])).toEqual(['It shows personal or private details · 1'])
    expect(reasonLines([])).toEqual([])
  })
})
