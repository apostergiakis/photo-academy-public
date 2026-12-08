import { z } from 'zod'

/** The field's DOM id and the Posted row link's hash: one constant, so the link always lands on the field. */
export const SELF_CRITIQUE_ID = 'self-critique'
/** Matches the shot_notes CHECK (1..280); the database is the backstop. */
export const SELF_CRITIQUE_MAX = 280

/** Boundary for `saveSelfCritique`. Empty text (after trim) is valid: it asks to delete the note. */
export const selfCritiqueSchema = z.object({ shotId: z.uuid(), text: z.string().trim().max(SELF_CRITIQUE_MAX) })

export const SELF_CRITIQUE_COPY = {
  heading: 'Self-critique',
  label: 'What would I change?',
  hint: 'Optional. Only you can see this.',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  edit: 'Edit',
  editName: 'Edit self-critique',
  saved: 'Self-critique saved',
  removed: 'Self-critique removed',
  nearLimit: '20 characters left',
  error: "Couldn't save your self-critique. Try again.",
  offline: "You're offline. Your text is still here; save it when you're back online.",
  addNote: 'Add a note',
  addNoteName: (n: number) => `Add a note to posted shot ${n}`,
}

/** The live character count line. */
export const charactersLeftText = (left: number): string =>
  left <= 0 ? 'No characters left' : left === 1 ? '1 character left' : `${left} characters left`

/** Save needs the trimmed draft to differ from the saved text (no saved note counts as empty). */
export const canSaveCritique = (draft: string, saved: string | null): boolean => draft.trim() !== (saved ?? '')

/** Enter saves (not while composing, not with Shift); Escape is always claimed so the lightbox's Escape does not navigate away. */
export function critiqueKeyAction(e: { key: string; shiftKey: boolean; isComposing: boolean }): 'save' | 'escape' | null {
  if (e.key === 'Escape') return 'escape'
  return e.key === 'Enter' && !e.shiftKey && !e.isComposing ? 'save' : null
}

/** True when the URL hash asks for the field (`#self-critique`). */
export const arrivedByHash = (hash: string): boolean => hash === `#${SELF_CRITIQUE_ID}`

export type SaveSelfCritiqueResult = { ok: true } | { ok: false; error: 'invalid' | 'unauthenticated' | 'failed' }

/** What `save()` does before calling the action: nothing (pending or unchanged), show the offline alert, or send. */
export function beforeSave(s: { pending: boolean; online: boolean; draft: string; saved: string | null }): 'ignore' | 'offline' | 'send' {
  if (s.pending || !canSaveCritique(s.draft, s.saved)) return 'ignore'
  return s.online ? 'send' : 'offline'
}

export type AfterSave =
  | { ok: false; error: 'failed' }
  | { ok: true; saved: string | null; draft: string; status: string; editing: boolean; focus: 'edit' | 'field' }

/** The editor's next state once the action returned: saved text and status on success, the draft kept on any failure. */
export function afterSave(result: SaveSelfCritiqueResult, draft: string): AfterSave {
  if (!result.ok) return { ok: false, error: 'failed' }
  const text = draft.trim()
  return text === ''
    ? { ok: true, saved: null, draft: '', status: SELF_CRITIQUE_COPY.removed, editing: true, focus: 'field' }
    : { ok: true, saved: text, draft: text, status: SELF_CRITIQUE_COPY.saved, editing: false, focus: 'edit' }
}
