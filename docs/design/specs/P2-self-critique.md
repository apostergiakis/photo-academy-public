# P2 Self-critique in the lightbox — design spec

## 1. Subtask and sources

- Blueprint: [261016f_progress.md, P2](../../planning/completed/261016f_progress.md), "Self-critique in the lightbox"; §3 Learner journey, "Phone: first shots and a self-critique" steps 3–4 and "Laptop" step 3. Gate G2 (owner-approved 2026-10-16): owner-only editor in the lightbox; the upload sheet's Posted row links to it.
- [PRD 07](../../prd/07-progress.md) user story 3 and [§Copy rule](../../prd/07-progress.md#copy-rule); glossary: Self-critique, Self-check, Shot.
- [L6-wall-lightbox.md](L6-wall-lightbox.md) (lightbox layout, details column), [L5-upload-sheet.md](L5-upload-sheet.md) (Posting list rows), L8 delete block in `shots-ui.module.css`.
- Mockup: [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html) "Laptop: lightbox" details panel. No mockup shows the field; it follows the Self-check block's type and spacing.
- [visual-direction.md](../visual-direction.md); `.agents/skills/ui-implementation/SKILL.md`; craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied).

## 2. Layout

The section sits in the lightbox details column, DOM order: `h1` date → device line → EXIF → Self-check (when present) → **Self-critique** → Also on → Delete shot. Rendered only when the viewer owns the shot.

Section contents, top to bottom:

1. `h2` "Self-critique" (existing `.h2`: Instrument Serif 24 px, 28 px from 768 px, 32 px above, 12 px below).
2. **Edit state:** label (Inter 500 15 px, `--fg`) → hint (13 px `--muted`, 4 px below) → textarea (8 px below) → footer row (8 px below): count on the left, buttons on the right.
3. **View state:** the saved text (Inter 400 15 px, line height 1.5, `--fg`, `white-space: pre-line`) → Edit button below it.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Position | under the photo, full width of the details column | one column, details max 62ch | right details column, 320 px (296 px content after the 24 px rule padding) |
| Textarea | 100 % wide, 3 rows, `resize: vertical`, 16 px text (stops iOS zoom), padding 10 × 12 px, 1 px `--muted` border, 8 px radius, `--bg` fill | same | same |
| Footer row | flex, `space-between`, `align-items: center`, 8 px gap; buttons stay on the row (Cancel + Save fit at 358 px) | same | same; at 296 px Cancel + Save still fit (about 190 px) |
| Save | 44 px high, padding 0 20 px, 10 px radius, `--accent` fill, `--bg` text, 600 15 px | same | same |
| Cancel | 44 px high, padding 0 16 px, no fill, 1 px `--muted` border, 10 px radius, `--fg` 500 15 px | same | same |
| Edit | the L8 `.delete` treatment: text button, `Pencil` 18 px + "Edit", 500 14 px `--fg`, min 44 px high, 4 px above | same | same |

Nothing collapses or moves between breakpoints; the details column itself moves (L6 §2). The photo stays the first thing on screen; the section adds no fill, card or border around itself.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Not the owner | `shot.owner_id !== user.id` | no section, no note fetched | none |
| Empty (no note) | owner, no `shot_notes` row | edit state, empty textarea, count "280 characters left", Save disabled, no Cancel | type, then Save |
| Editing | typing in the empty state, or Edit | edit state with text; Save enabled when the trimmed text differs from the saved text; Cancel only when a note exists | Save |
| At limit | 280 characters | `maxLength=280` stops input (paste is cut at 280); count "No characters left" in 500 weight `--fg` | Save |
| Saving | Save pressed, request pending | Save reads "Saving…" and is disabled, Cancel disabled, textarea `readOnly`, section `aria-busy="true"`; text stays visible | none |
| Saved (view) | save succeeded with text, or page load with a note | view state: saved text + Edit; status announces "Self-critique saved" | Edit |
| Removed | save succeeded with empty text (note existed) | empty state; status announces "Self-critique removed" | type |
| Error | action returns an error (network, RLS refusal, validation) | edit state kept with the learner's text; `role="alert"` line under the footer with `AlertCircle` 16 px | Save again |
| Offline | `navigator.onLine` is false at submit (checked before calling the action, as in `DeleteShot`) | edit state kept; alert line with `WifiOff` 16 px; nothing sent, nothing queued | Save when back online |
| Arrived by `#self-critique` | URL hash equals `SELF_CRITIQUE_ID` | edit state (even if a note exists, prefilled), textarea focused, caret at end, scrolled into view | type, then Save |
| Loading | page navigation | unchanged L6 `shots/[id]/loading.tsx`; the note arrives with the server render, so no extra skeleton | none |

Save disabled uses the `.post:disabled` treatment from the upload sheet (dashed `--muted` outline, no fill), so disabled reads by shape, not colour.

## 4. Interactions

- **Save:** the form submits a server action (`saveSelfCritique`) from a client handler inside `useTransition` (the action arrives as a prop from `Lightbox`). No optimistic update: the view state appears only after the action succeeds, then the route revalidates. No undo; Edit restores the editor with the saved text.
- **Keyboard save:** Enter in the textarea submits (ignored while `isComposing`, so IME input works); Shift+Enter inserts a line break. `enterKeyHint="done"` on phones. Submitting with Save disabled does nothing.
- **Clear and save:** an empty (after trim) textarea with an existing note enables Save; saving deletes the note and returns to the empty state with focus kept in the textarea.
- **Edit:** switches to the edit state prefilled with the saved text; focus moves to the textarea, caret at end.
- **Cancel:** discards the draft, returns to the view state, focus moves to Edit.
- **Focus after save with text:** the textarea unmounts, so focus moves to Edit.
- **Escape in the textarea:** `preventDefault()` so the lightbox `EscapeTo` does not navigate away and lose the draft. With a note: same as Cancel. Without one: nothing. Escape outside the field still goes Back (L6).
- **Arrival by hash:** `SelfCritique` reads `window.location.hash` once on mount; when it equals `#self-critique` it opens the edit state, focuses the textarea and calls `scrollIntoView({ block: 'center' })`. It handles this itself because `FocusFromHash` only matches `#shot-<uuid>`, is not mounted on the lightbox, and cannot switch the editor to edit state. The textarea carries `id={SELF_CRITIQUE_ID}` in every edit state, so the native hash also lands on it without script.
- **Posted row link:** "Add a note" on each Posted row of the upload sheet's Posting list goes to `shotHref(shotId, pathname)` + `#self-critique`, so Back returns to the wall the learner posted from (allowlisted `from`, else My shots). Following it drops `?post`, which closes the sheet; the queue keeps flushing (L5). Placed in the row's actions slot (where Retry and Discard sit on failed rows): under the status on phone, right-aligned from 768 px. Text link, `--fg`, underline offset 3 px, min 44 px high, no icon. A row with no `shotId` (should not happen after confirm) shows no link.
- **Motion:** none. State changes are instant, so reduced motion needs nothing.
- **Unsaved drafts** are not kept across navigation or reload (no `beforeunload`, no local storage); see Open questions.

## 5. Copy

Final strings. None names a streak, loss, countdown or another learner (PRD 7 copy rule). Errors never include the note text or the shot id.

| Where | String |
|---|---|
| Section `h2` | Self-critique |
| Field label | What would I change? |
| Hint | Optional. Only you can see this. |
| Count, 2–280 left | *N* characters left |
| Count, 1 left | 1 character left |
| Count, 0 left | No characters left |
| Save button | Save |
| Save, pending | Saving… |
| Cancel button | Cancel |
| Edit button (visible) | Edit |
| Edit button (accessible name) | Edit self-critique |
| Status, saved | Self-critique saved |
| Status, removed | Self-critique removed |
| Status, near limit (announced once on reaching 20) | 20 characters left |
| Error | Couldn't save your self-critique. Try again. |
| Offline | You're offline. Your text is still here; save it when you're back online. |
| Posted row link (visible) | Add a note |
| Posted row link (accessible name) | Add a note to posted shot *n* (*n* is the row's position among Posted rows, from 1) |

`*N*` uses tabular figures. The strings live in one exported copy object in `shots/domain/self-critique.ts`, as `UPLOAD_COPY` and `DELETE_COPY` do.

## 6. Accessibility

- **Structure:** `<section aria-labelledby>` named by the `h2` "Self-critique" (a region). The form holds a visible `<label for={SELF_CRITIQUE_ID}>`; the textarea has `aria-describedby` = hint id + count id, so the hint and remaining count are read on focus.
- **Live regions:** one visually hidden `role="status"` inside the section announces "Self-critique saved", "Self-critique removed", and the count only when it reaches 20 and 0 (not on every keystroke). Error and offline lines are `role="alert"` and are linked to the textarea through `aria-describedby` while shown; focus stays in the textarea.
- **Focus order (owner):** Back → … Self-check (no controls) → textarea → Cancel (when present) → Save → Also on links → Delete shot. In view state: Edit replaces the editor in the same position.
- **Focus ring:** global 2 px `--accent`, 2 px offset on textarea and buttons; the textarea's 1 px border stays, so focus is visible as an added ring, not a border colour change.
- **Targets:** Save, Cancel, Edit and the Posted row link are at least 44 px high; textarea is 3 rows (over 70 px).
- **Not by colour alone:** disabled Save is dashed; the at-limit count changes words ("No characters left") and weight; error and offline lines carry an icon and words.
- **Plain text:** the note renders as a React text node (no Markdown, no `dangerouslySetInnerHTML`).
- **Reduced motion:** no animation; `scrollIntoView` on arrival uses the default (instant) behaviour.

Contrast (tokens from `src/app/tokens.css`):

| Pair | Light | Dark |
|---|---|---|
| `--fg` on `--bg` (text, label, note) | 18.9:1 | 18.9:1 |
| `--muted` on `--bg` (hint, count, textarea and Cancel borders, needs 3:1 for borders) | 5.3:1 | 6.7:1 |
| Save `--bg` on `--accent`, Ink | 18.9:1 | 18.9:1 |
| Save, vermilion | 5.12:1 | 6.65:1 |
| Save, cobalt | 7.06:1 | 6.85:1 |
| Focus ring `--accent` on `--bg` (needs 3:1) | at least 5.1:1 in every accent | at least 6.65:1 |

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line` (not used for any input edge; fails 3:1), `--accent`, `--font-title`, `--font-body`. No new tokens, no hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `Pencil` (Edit), `AlertCircle` (error), `WifiOff` (offline).
- **New component:** `shots/ui/SelfCritique.tsx`, a client island taking `{ shotId, note: string | null }` and the action. Its styles go in `shots-ui.module.css` under a `/* P2 self-critique */` block.
- **Changed:** `Lightbox` renders `SelfCritique` after Self-check when the viewer owns the shot; `UploadSheet` Posted rows carry `shotId` and render the link.
- **Reused:** `.h2`, `.srOnly`, the L8 `.delete` text-button treatment for Edit, the `.post:disabled` dashed treatment for disabled Save, `shotHref`.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none; the `h2` and the field label carry their own weight.
- Decorative monospace: none; the count uses Inter tabular figures.
- Glass, blur, gradient text: none; no fill or shadow near the photo.
- Craft floor: no card around the section, no modal (inline editor), no spinner (button text changes), controls name their action, errors name the problem and the recovery, input border meets 3:1.

## 9. Test hooks

| Hook | Query |
|---|---|
| Shared id | exported constant `SELF_CRITIQUE_ID = 'self-critique'` from `shots/domain/self-critique.ts` (re-exported by the `shots` index); the textarea's `id` and the Posted row link's hash both use it. One component test renders both and asserts `link.hash === '#' + textarea.id` |
| Section | `getByRole('region', { name: 'Self-critique' })`; absent for a non-owner: `queryByRole('region', { name: 'Self-critique' })` is null |
| Field | `getByRole('textbox', { name: 'What would I change?' })`; `maxLength` 280; description contains "Optional. Only you can see this." |
| Count | text `/^\d+ characters? left$/` or "No characters left"; "280 characters left" when empty |
| Save | `getByRole('button', { name: 'Save' })`; disabled when unchanged; "Saving…" while pending |
| Cancel | `getByRole('button', { name: 'Cancel' })`; absent when no note exists |
| Edit | `getByRole('button', { name: 'Edit self-critique' })`; receives focus after a save with text |
| Saved text | the note text as a text node inside the region; no element with `innerHTML` from the note |
| Status | `getByRole('status')` inside the region: "Self-critique saved", "Self-critique removed" |
| Error | `getByRole('alert')` text "Couldn't save your self-critique. Try again."; does not contain the note text |
| Offline | `getByRole('alert')` text starts "You're offline." |
| Hash arrival | with `location.hash = '#self-critique'`: `document.activeElement` is the textbox, also when a note exists |
| Posted row link | `getByRole('link', { name: 'Add a note to posted shot 1' })`; `href` matches `/^\/shots\/<uuid>\?from=.*#self-critique$/` |

Unit tests pin the copy object and the count function (`280 → "280 characters left"`, `1 → "1 character left"`, `0 → "No characters left"`) to §5 exactly.

## 10. Open questions

All three are resolved: see the Decisions section of the [P2 Execution Record](../../planning/records/261016f_progress/P2.md). Drafts are not persisted, Enter saves, and the link reads "Add a note".

1. **Unsaved drafts.** A draft is lost on navigation, reload or Escape-then-Back, and offline saves are not queued (the learner retries). Accept for a one-line optional note, or keep a draft per shot in `sessionStorage`?
2. **Enter saves.** Enter submits and Shift+Enter adds a line break, treating the note as one line. Alternative: Enter adds a line and only Save submits.
3. **"Add a note" wording.** The journey's link copy says "note" while the section says "Self-critique" (glossary). Kept as approved in §3 Learner journey; confirm, or use "Add a self-critique".
