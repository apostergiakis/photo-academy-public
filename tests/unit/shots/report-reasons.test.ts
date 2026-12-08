import { describe, expect, it } from 'vitest'
import { REPORT_REASONS } from '@/domains/shots/domain/report-reasons'

// E3: the fixed report reasons (G4). Free text would need moderation of its own (secure-coding X1), so the set is closed.
// Contract: REPORT_REASONS is a readonly array of { value, label } in this order. The values are also the DB check
// constraint on reports.reason and the Zod enum in reportShot; reports-rls.test.ts proves the DB side, report-shot.test.ts the action.
describe('REPORT_REASONS', () => {
  it('holds exactly the four reasons, in display order', () => {
    expect(REPORT_REASONS.map((r) => r.value)).toEqual(['off_topic', 'personal_or_private', 'offensive', 'other'])
  })

  it('gives every reason a distinct, non-empty, human label that is not the raw key', () => {
    const labels = REPORT_REASONS.map((r) => r.label)
    for (const r of REPORT_REASONS) {
      expect(r.label.trim()).not.toBe('')
      expect(r.label).not.toBe(r.value)
      expect(r.label).not.toMatch(/_/)
    }
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('has no extra fields on a reason (value and label only)', () => {
    for (const r of REPORT_REASONS) expect(Object.keys(r).sort()).toEqual(['label', 'value'])
  })
})
