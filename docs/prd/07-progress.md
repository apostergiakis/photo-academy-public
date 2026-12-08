# PRD 7 — Progress (before/after, revisit, rhythm)

Depends on: PRD 2 · Estimate: ~1 week · Can start once PRD 2 has shipped

## Goal

Make improvement visible and give a calm reason to go out again, without streaks, guilt or push notifications.

## User stories

- As a learner, I pair an older shot with a newer one of the same subject as a **before/after pair** and see the pair later.
- As a learner, I see a "A year ago" card for shots I took about a year ago and can reshoot the same scene; the new shot is paired with the old one.
- As a learner, I can add an optional one-line **self-critique** after uploading a shot ("What would I change?").
- As a learner, I see my **rhythm** as dots: "N of the last 4 weeks".

## Scope

- `shot_pairs` table (owner-only): `before_shot_id`, `after_shot_id`, both owned by the same user. Created from My shots ("Pair with...") or from a reshoot.
- "A year ago" card on My shots: shots whose `taken_at` (fallback `created_at`) is within 7 days of today's date a year ago. In-app only; **no push, email or badge**. "Reshoot" opens the upload sheet and pairs the result with the old shot on upload.
- `shot_notes` table (owner-only): `shot_id`, `owner_id`, `self_critique` (up to 280 characters), optional. Kept out of `shots` so other viewers of a shared shot never receive it.
- Rhythm: derived from existing rows, no new table. A week counts when it has at least one new shot linked to an assignment, spin or board. Show four dots for the last four weeks and the text "N of the last 4 weeks".
- Pair view and rhythm on the Me / My shots screens.

## Copy rule

Rhythm and revisit copy is neutral and encouraging. No streak counters, no "you broke", "you missed", "don't lose" or loss framing, no countdown pressure, no comparison with other users. Zero weeks reads as an invitation ("Ready when you are"), not a failure. Copy is reviewed against this rule before merge.

## Out of scope

Ghost overlay for reshoots, recap collage, push or email reminders, streak freezes, public progress (all later or rejected, see spec §11). Sharing pairs with others.

## Acceptance criteria

Ticked at P6 ([Execution Record](../planning/records/261016f_progress/P6.md)). Evidence paths are from the repo root.

- [x] A user can pair two of their own shots; pairing someone else's shot is rejected (RLS test).
  Evidence: `tests/db/shot-pairs-rls.test.ts` (owner, another user, identity spoof); `tests/e2e/progress.spec.ts`
  pairs two shots from the lightbox.
- [x] "A year ago" appears only for shots in the window, makes no notification of any kind, and a reshoot creates the
  pair. Evidence: `tests/unit/shots/year-ago-window.test.ts`, `year-ago-shots.test.ts` (window, G6, copy rule bans
  notification wording), `year-ago-ui.test.ts`; `confirm-upload-pair.test.ts`; `tests/e2e/progress.spec.ts` (card,
  Reshoot, new pair, card empties). No push, email, badge or nav dot exists in the code.
- [x] A self-critique is optional, limited to 280 characters, and unreadable by anyone but its owner even when the
  shot is shared (RLS test). Evidence: `tests/db/shot-notes-rls.test.ts` (281-character CHECK, another user,
  viewer of a shared shot), `tests/unit/shots/save-self-critique.test.ts`, `self-critique-schema.test.ts`;
  `tests/e2e/progress.spec.ts` (persists after reload; a second user sees none).
- [x] Rhythm shows "N of the last 4 weeks" for 0 to 4, with no streak value stored or shown. Evidence:
  `tests/unit/shots/rhythm.test.ts`, `rhythm-ui.test.ts`, `rhythm-line.test.ts` ("Ready when you are" at zero),
  `tests/db/rhythm-query.test.ts`; no table stores rhythm; `tests/e2e/progress.spec.ts` sees "1 of the last 4
  weeks".
- [x] Copy review: no string breaks the copy rule (checked in review). Evidence: the P6 copy review in the
  [Execution Record](../planning/records/261016f_progress/P6.md#copy-review); `rhythm-copy.test.ts` and
  `year-ago-shots.test.ts` ban the words in code.
- [x] Deleting a shot removes its pairs and note. Evidence: the cascade cases in `tests/db/shot-pairs-rls.test.ts`
  and `tests/db/shot-notes-rls.test.ts`.

## Security notes

All three features are private to the owner. `shot_pairs` and `shot_notes` get RLS owner-only policies and tests; they add no read path to the shot rule in [ADR 0009](../adr/0009-privacy-model.md).
