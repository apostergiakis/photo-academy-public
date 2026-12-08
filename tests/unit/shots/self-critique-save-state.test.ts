import { describe, expect, it } from 'vitest'
import { afterSave, beforeSave, SELF_CRITIQUE_COPY as COPY, type SaveSelfCritiqueResult } from '@/domains/shots/domain/self-critique'

describe('beforeSave (spec P2: offline is checked before the action is called)', () => {
  const base = { pending: false, online: true, draft: 'new text', saved: null as string | null }
  it('sends when online, idle and the trimmed draft differs from the saved note', () => {
    expect(beforeSave(base)).toBe('send')
    expect(beforeSave({ ...base, draft: '  edit  ', saved: 'old' })).toBe('send')
  })
  it('shows the offline alert, sending nothing, when offline with a change', () => {
    expect(beforeSave({ ...base, online: false })).toBe('offline')
  })
  it('ignores a save while one is pending, online or not', () => {
    expect(beforeSave({ ...base, pending: true })).toBe('ignore')
    expect(beforeSave({ ...base, pending: true, online: false })).toBe('ignore')
  })
  it('ignores an unchanged or blank draft before looking at the connection, so no offline alert shows', () => {
    expect(beforeSave({ ...base, online: false, draft: ' same ', saved: 'same' })).toBe('ignore')
    expect(beforeSave({ ...base, online: false, draft: '   ', saved: null })).toBe('ignore')
  })
  it('sends a cleared draft when a note exists (it deletes the note)', () => {
    expect(beforeSave({ ...base, draft: '', saved: 'old' })).toBe('send')
  })
})

describe('afterSave (editor state once the action returned)', () => {
  it('ok with text: saved is the trimmed draft, status Saved, view state, focus on Edit', () => {
    expect(afterSave({ ok: true }, '  better crop  ')).toEqual({ ok: true, saved: 'better crop', draft: 'better crop', status: COPY.saved, editing: false, focus: 'edit' })
  })
  it('ok with empty (or whitespace) text: note removed, status Removed, editor stays open, focus kept in the field', () => {
    for (const draft of ['', '   \n ']) {
      expect(afterSave({ ok: true }, draft)).toEqual({ ok: true, saved: null, draft: '', status: COPY.removed, editing: true, focus: 'field' })
    }
  })
  it.each<SaveSelfCritiqueResult>([
    { ok: false, error: 'failed' }, { ok: false, error: 'unauthenticated' }, { ok: false, error: 'invalid' },
  ])('a $error refusal changes no saved text, draft or status: only the generic error', (result) => {
    expect(afterSave(result, 'my text')).toEqual({ ok: false, error: 'failed' })
  })
})
