# Progress: before/after pairs, a year ago, self-critique, rhythm — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-16
> **Status:** Completed. P1–P6 merged; P6, the PRD's E2E subtask, in #104. Owner approved every recommended gate
> and the strongest-tier P1 run (2026-10-16).
> **PRD:** [docs/prd/07-progress.md](../../prd/07-progress.md)
> **Plan task:** none. Spec §8 schedules PRD 7 after PRD 6; the owner asked for the Blueprint now (2026-10-16).

## 1. Problem Statement

A learner can't see whether they are improving or when they last went out to shoot. PRD 7 adds four private,
owner-only features:

- **Before/after pairs:** an older and a newer shot of the same subject, kept side by side.
- **A year ago:** an in-app card for shots taken about a year ago, with a Reshoot that pairs the new shot with the
  old one.
- **Self-critique:** an optional one-line note per shot ("What would I change?").
- **Rhythm:** four dots and "N of the last 4 weeks".

It matters because it makes improvement visible and gives a calm reason to go out again, with no streaks, guilt or
notifications (PRODUCT.md principle 5, spec §2).

### Constraints

- **Privacy lives in RLS** (ADR 0004, 0009). Both new tables are owner-only and each gets an RLS test (ADR 0022).
  They add no read path to the shot rule in ADR 0009.
- **PRD 6 will widen who can read a shot** (`is_shared`, board members). A self-critique and a pair must stay
  owner-only after that. So their select policies read their own `owner_id`, never `exists(select from shots)` (the
  `shot_links` read pattern, which widens with `shots`).
- **Every query that lists "my" shots filters `owner_id = user.id`** as well as RLS, so after PRD 6 they don't pick
  up other people's shared shots. This is a scope filter, not access control
  ([shots README](../../../src/domains/shots/README.md), walls rule).
- **Delete cascades.** Deleting a shot removes its pairs and note through `on delete cascade`, with no change to
  `deleteShot` (PRD 7 acceptance criterion).
- **Shots are immutable and created only through `create_shot`** (shots README). PRD 7 doesn't change either.
- **Signed URLs only through `shotImageUrls`** (ADR 0005). Pair and year-ago thumbnails use it.
- **Copy rule** ([PRD 7 §Copy rule](../../prd/07-progress.md#copy-rule)): no streaks, no loss framing, no
  countdowns, no comparison with others. Zero weeks reads "Ready when you are". Every subtask's code review checks
  its strings against it.
- **No notifications of any kind.** No push, email, badge or nav dot for "A year ago" (spec §11 rejected list).
- **Free tier.** Row counts stay bounded by the 2,000-shot quota (see `unique(after_shot_id)`, G1).
- **No timezone is stored** (PRD 4 adds an optional `home_timezone` later). Date windows are computed on the server
  in UTC by pure functions with `now` injected.
- **E2E only in the closing subtask** (ADR 0022). Everything else is proven by unit, component and RLS tests.
- **Phone and laptop, WCAG 2.2 AA, Lucide icons, C1 Editorial** ([visual-direction.md](../../design/visual-direction.md)).
  No mockup shows any PRD 7 UI, so each design spec derives its layout from the L6 lightbox and L8 archive.
- **Assumption:** "Pair view and rhythm on the Me / My shots screens" (PRD 7) means My shots, as spec §7 says. Me
  stays settings-only (G3).

### Prior Art

- **ADR 0014:** four contexts. The glossary's `progress` context for "Before/after pair" and "Rhythm" is not one of
  them; the Learn Blueprint lists resolving it as cleanup owed by PRD 7
  ([261015b_learn.md](../completed/261015b_learn.md), §5 Cleanup owed).
- **`shot_links`** ([20261016054504_shots.sql](../../../supabase/migrations/20261016054504_shots.sql)): the
  sibling child table of `shots` with owner-checked insert, cascade delete and a per-shot count trigger. Its RLS
  test [shot-links-rls.test.ts](../../../tests/db/shot-links-rls.test.ts) is the test to mirror.
- **L7** (built on `feat/learn-progress`, PR pending): `lesson_progress` and `assignment_progress`, owned by
  `learning`, sticky. PRD 7 reads neither and duplicates neither. Completion stays a `learning` fact; rhythm is a
  `shots` fact (it counts shots, not completed assignments).
- **L8** (not started, [Learn Blueprint](../completed/261015b_learn.md) L8): the My shots archive grid at `/shots`,
  `shots/server/archive.ts` `myShots`, delete from the lightbox. P3, P4 and P5 build on it.
- **N1–N3** ([261016c_learn-navigation-progress.md](../completed/261016c_learn-navigation-progress.md)): ticks, resume and
  bookmarks are lesson progress in `learning`. No overlap with PRD 7 beyond the word "progress".
- **L6 G4:** the self-check list in the lightbox is read-only; persistence was "proposed for PRD 7" with no design.
  PRD 7's scope doesn't list it. This Blueprint defers it (G5).
- **Upload sheet** (L5, [L5-upload-sheet.md](../../design/specs/L5-upload-sheet.md), DL-0019): opened by `?post`,
  destination preselected from the path, offline queue in IndexedDB (`shots/client/queue.ts`), confirm through
  `POST /api/uploads/confirm` → `confirmUpload`. Reshoot extends this path (P4).
- **`shotDate`** (`shots` index) already falls back from `taken_at` to `created_at`, as "A year ago" needs.
- **DL-0013** (completion is sticky) is cited by L7 but missing from the decision log on `main` at the time of
  writing. It doesn't affect PRD 7; reported separately.

## 2. Decision Summary

**Chosen approach:** two owner-only tables in the `shots` context, everything else derived.

- **One migration (P1)** adds `shot_notes` and `shot_pairs`. Same-owner is enforced by RLS `with check` that names
  `owner_id = auth.uid()` on both the row and the referenced shots (the `shot_links` precedent). Reads use the
  table's own `owner_id`.
- **Self-critique (P2):** an owner-only editor in the lightbox, a Zod-validated server action. The save updates
  `self_critique`, inserts if no row was updated, and retries the update once on `23505`; it never upserts (the
  update grant is `self_critique` only). Clearing the text deletes the note.
- **Pairs (P3):** "Pair with…" from the lightbox reuses the L8 archive grid in a pick mode. The server orders the
  pair by shot date, so "before" is the older shot. A Pairs section on My shots shows each pair side by side.
- **A year ago and Reshoot (P4):** a pure window function over the owner's shots; Reshoot opens the upload sheet
  with `?post&reshoot=<shotId>`. The queue item carries `pairWith`, and `confirmUpload` inserts the pair after
  `create_shot`.
- **Rhythm (P5):** a pure function over the owner's linked shots from the last 28 days, in rolling 7-day windows.
  No table, nothing stored.

**Rationale:**

- Only the two things that must survive across devices are stored; everything else is a query plus a pure function
  with no data shape to migrate.
- The `shots` context owns the shot, its links and therefore every derived progress view. A fifth `progress`
  context would need a superseding ADR for no gain.
- Keeping reshoot pairing in `confirmUpload` (app side) leaves `create_shot`, an existing function on the strongest
  tier, untouched.

**Reversibility:**

- P1 is moderate: two additive tables, dropped by a later migration. No existing table, policy or function changes.
- P2–P5 are easy: code only. P4's queue field is optional, so queued items written before or after it still parse.

**Human discussion required before implementation:** Yes, for P1 (new RLS policies and a migration: strongest
tier). P4 is not strongest tier but changes `confirmUpload`, a trust boundary, so `security-auditor` reviews it.
P2, P3, P5 and P6: no.

**Rejected alternatives:**

- **A `progress` bounded context.** ADR 0014 has four contexts; pairs, notes and rhythm are all about shots.
- **Learning owns rhythm.** It would read `shots` and later `challenges` (spin and board links) across context
  boundaries, while `shots` already owns `shot_links`.
- **Composite FKs for same-owner** (`unique(id, owner_id)` on `shots`, then `(shot_id, owner_id)` references). It
  alters an existing table (strongest tier) and is harder to undo, because the FKs depend on the new index. Its only
  gain is guarding service-role inserts, which don't exist on this path. RLS `with check` that names
  `s.owner_id = auth.uid()` also survives PRD 6's widening, because `owner_id` on a shot can never change.
- **`create_shot(p_pair_with)`.** A function drop-recreate-regrant migration (strongest tier, moderate to undo)
  for what one extra insert in `confirmUpload` does.
- **A rhythm or streak table.** PRD 7 says derived, and storing a count invites streak mechanics.
- **Self-critique in the upload sheet.** The sheet posts several files at once and queues offline; a note per file
  there adds queue fields and states for an optional line. The lightbox is one tap away (G2).
- **Self-check answers in `shot_notes`.** Self-check is a `learning` concept tied to an assignment; mixing it into a
  shots table crosses contexts (G5).
- **Calendar weeks for rhythm.** Needs a week start and a timezone we don't store (G4).

**Decision record:** three `DL-NNNN` entries in [decision-log.md](../../ai-methodology/decision-log.md), numbered
DL-0024 to DL-0026, written by `technical-writer` in P1:

- **DL-0024, progress belongs to `shots`.** Before/after pairs, self-critique, a year ago and rhythm live in the `shots`
  context; the glossary's `progress` label was a slip, not a fifth context. `shot_notes` and `shot_pairs` read by
  their own `owner_id`, never through `shots` visibility.
- **DL-0025, rhythm definition.** Rolling 7-day windows ending now, by `shots.created_at`. A shot counts when it has at least
  one `shot_links` row. Spin and board destinations stay `shot_links` rows; a PRD that adds a separate link table
  updates the rhythm query and its test.
- **DL-0026, self-check persistence is deferred out of PRD 7.** When built it belongs to `learning`.

**Owner gates.** Recommendations the owner confirms at review. None blocks writing the Blueprint; each changes one
subtask if the owner picks otherwise.

| Gate | Question | Recommendation | If the owner disagrees |
|---|---|---|---|
| G1 | Can one newer shot be the "after" in more than one pair? | **No:** `unique(after_shot_id)`. Each newer shot has one "before"; an old shot can be the "before" of many. It also caps pairs at 2,000 per user with no trigger. | Drop the unique and add a per-owner count trigger like the shots quota (P1). |
| G2 | Is the lightbox enough for "add a self-critique after uploading"? | **Yes:** owner-only editor in the lightbox; the upload sheet's done state links to the shot. | Add a note field per file to the upload sheet and queue (P2 grows by a queue field). |
| G3 | Where do rhythm and pairs show? | **My shots** (spec §7): rhythm and "A year ago" above the grid, Pairs as a section. **Plus a one-line rhythm on Learn home** under the Continue card, linking to My shots (§3 Learner journey). The year-ago card stays on My shots only. Me stays settings. | My shots only (drop the Learn home line), or also put the year-ago card on Learn home (P4). |
| G4 | What is a "week" for rhythm, and which date counts? | **Rolling 7-day windows ending now, by upload time (`created_at`).** No timezone or week start needed; uploading old photos counts as practice that week. | Calendar Mon–Sun weeks in UTC, or by `taken_at ?? created_at` (P5 function only). |
| G5 | Does PRD 7 persist self-check answers (L6 G4)? | **No, defer.** PRD 7 doesn't list it; it belongs to `learning`. The glossary's "ticks" wording is fixed to match the read-only list. | A separate `learning` subtask with its own table and RLS test, added after P6. |
| G6 | Does "A year ago" keep showing a shot already reshot? | **No:** hide shots that are already the "before" in a pair. | Show them with a "Reshot" link to the pair (P4). |
| G7 | Can a Reshoot upload several files? | **No:** reshoot mode turns off multi-select, so the one new shot pairs with the old one. | Pair only the first file (surprising) or every file (needs G1 changed). |
| G8 | Who decides which shot is "before"? | **The server, by shot date** (`taken_at ?? created_at`, older first). No swap control. | Add a swap control on the pair (P3). |
| G9 | How is the "shared viewer can't read a self-critique" acceptance criterion proven before sharing exists? | **P1 proves owner-only reads on the table's own column; PRD 6's sharing subtask adds the shared-viewer cases** for `shot_notes` and `shot_pairs` to its RLS test. The DB tests can't widen a policy at runtime (no SQL client in `tests/db`). | P1 adds a psql-based test fixture that plants a widened `shots` policy (adds test infrastructure). |

**Owner approval, 2026-10-16** (also the strongest-tier run confirmation for P1): "Accept every recommended option
in the Spin, Community and Progress G-gate tables, including the yaml dependency, the shot_links production change
and ADR 0032. Start S1, E1 and P1 in parallel." G1–G9 are approved as recommended.

**Unresolved risks:**

- **PRD 6 widens `shots` read access before or after P1.** Mitigation: P1 policies never reference `shots` in
  `using` for select; P2 and P3 fetch notes and pairs only when `shot.owner_id === user.id`, and the query also
  filters `owner_id`; G9's contract is in the shared notes for the PRD 6 planner.
- **A reshoot queued while its old shot is deleted.** The pair insert would fail RLS or the FK on every retry and
  jam the queue. Mitigation: `confirmUpload` treats `42501` or `23503` on the pair insert as "saved, not paired" and
  returns success; P4 tests it.
- **PRD 4 changes `shot_links`** (nullable `assignment_slug`, spin reference, new primary key). Rhythm's query
  depends only on "a `shot_links` row exists for the shot", which survives that. Mitigation: the DL entry and the
  shared note ask PRD 4 and PRD 5 to keep destinations in `shot_links`.
- **"A year ago" is empty until about October 2027** for real data. Mitigation: the card renders nothing when empty;
  unit tests inject `now`, and the P6 E2E uploads a JPEG with a year-old EXIF date.

## 3. Learner journey

Added at the owner's request (2026-10-16; [DL-0022](../../ai-methodology/decision-log.md)). It is the **script for
the PRD 7 demo**: the owner walks it on their phone in production, then on the laptop. Each step says what to do,
what should happen, and which subtask or earlier Blueprint delivers it. **Now what?** marks a point where a learner
would be stuck; each one has a fix or an out-of-scope line. Steps marked **(gap fix)** were added because of this
walkthrough.

**Before the demo:** have two or three photos on the phone from roughly this date last year (their EXIF date
drives "A year ago"), and one new photo of the same subject as an old one.

### Phone: first shots and a self-critique

1. Open Learn and an assignment brief from the Continue card (L7). *Expect:* the next incomplete assignment.
2. Tap Post and choose one new photo. *Expect:* the assignment is preselected; the row ends "Posted" (L5).
3. **Now what?** Tap "Add a note" on the Posted row (P2, **gap fix**). *Expect:* the shot's lightbox opens with
   "What would I change?" focused.
4. Type a one-line critique and save (P2). *Expect:* it shows after reload; the character count stops at 280.
5. Open My shots from the bottom tabs (L8). *Expect:* rhythm at the top, one dot filled, "1 of the last 4 weeks"
   (P5).

### Phone: the first before/after pair

1. Post the photo of the same subject as an older shot (L5), then open it from the wall (L6).
2. **Now what? "How do I put this next to my first try?"** On My shots with no pairs yet, read the hint "Pair an
   early shot with a newer one…" (P3, **gap fix**).
3. In the lightbox tap "Pair with…" and pick the older shot from the grid, filtered by assignment (P3, L8).
   *Expect:* back on the lightbox, "After" with the older shot as "Before" (G8).
4. Open My shots. *Expect:* the Pairs section shows the two side by side, older on the left (P3).
5. Tap "Pair with…" again on the same newer shot and pick a third shot. *Expect:* "already paired", nothing saved
   (G1).

### Phone: a year ago and Reshoot

1. Post one of last year's photos to any assignment (L5). *Expect:* My shots shows "A year ago" with it (P4). No
   notification, badge or nav dot appears anywhere (PRD 7).
2. Tap Reshoot on the card (P4). *Expect:* the upload sheet says "Reshoot", preselects the old shot's assignment and
   takes one file (G7).
3. Post a new photo. *Expect:* it pairs with the old one; the old shot leaves the card (G6).
4. **Now what? "I shot it after the card disappeared."** Open any older shot's lightbox and tap Reshoot (P4,
   **gap fix**). *Expect:* the same reshoot sheet.
5. Turn on airplane mode, start a reshoot, then delete the old shot on the laptop, turn the network back on.
   *Expect:* the new shot posts, unpaired; the queue empties (P4).

### Laptop: rhythm, pairs and where to find things

1. Open Learn home. *Expect:* under the Continue card, the rhythm line "N of the last 4 weeks" linking to My shots
   (P5, **gap fix**, G3).
2. Open My shots at 1440 px. *Expect:* rhythm, "A year ago", Pairs side by side and the grid (P3–P5, L8).
3. Open a pair's older side. *Expect:* the week-one self-critique is there (P2).
4. **Where do I find X?** Course progress: course cards (L7). An old lesson: bookmarks (N3) or the outline (N2). An
   old shot: My shots filters (L8). Every self-critique in one list: **out of scope** (§5 Cut from scope).
5. Delete a paired shot (L8). *Expect:* its pair and note disappear (P1 cascade).

### Rhythm over weeks (not demoable in one sitting)

1. A week with no linked shot reads the same, never "you missed" (P5, copy rule).
2. **Now what? "I haven't shot in a while."** Zero weeks reads "Ready when you are" and links to the next
   assignment from Continue (P5, **gap fix**). Demo: a fresh test account shows the zero state.

### Privacy check

1. Sign in as a second member on another phone and open the first member's shot URL. *Expect:* no shot, no note, no
   pair (P1, P6).

### Step coverage

| Step | Covered by | Gap fix |
|---|---|---|
| Continue, Mark as read, next lesson, resume, bookmarks, ticks | L7, N1–N3 | no |
| Post from the assignment, offline queue | L5 | no |
| "Add a note" from the Posted row | P2 | **yes** |
| Self-critique in the lightbox | P2 | no |
| My shots archive, filters, delete | L8 | no |
| Rhythm on My shots | P5 | no |
| Rhythm line on Learn home | P5 | **yes** |
| Rhythm zero state links to the next task | P5 | **yes** |
| Pair with…, pair view, Pairs section | P3 | no |
| Pairs hint when empty and the learner has 2+ shots | P3 | **yes** |
| A year ago card, Reshoot from the card | P4 | no |
| Reshoot from any own shot's lightbox | P4 | **yes** |
| Year-ago card on Learn home | out of scope (G3) | no |
| A list of all my self-critiques | out of scope (§5 Cut from scope) | no |
| Notifications of any kind | out of scope (PRD 7) | no |

## 3a. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, [docs/prd/07-progress.md](../../prd/07-progress.md) |
| Spec | [design spec](../../superpowers/specs/2026-10-15-photo-academy-design.md) §2, §4 (`shot_pairs`, `shot_notes`, privacy), §7 (My shots), §11 |
| Decisions | ADR 0004, 0005, 0009, 0014, 0020, 0022; DL-0018, DL-0019; this Blueprint's DL entries |
| Engineering | [practices.md](../../engineering/practices.md), [glossary.md](../../engineering/glossary.md), [data-model.md](../../engineering/data-model.md) |
| Design | [visual-direction.md](../../design/visual-direction.md); specs [L5-upload-sheet.md](../../design/specs/L5-upload-sheet.md), [L6-wall-lightbox.md](../../design/specs/L6-wall-lightbox.md) and L8's spec once merged; mockups [02-wall-lightbox-upload.html](../../design/mockups/02-wall-lightbox-upload.html), [05-learn-home-me.html](../../design/mockups/05-learn-home-me.html) |
| Standards | AGENTS.md |

**Key patterns to follow:**

- Child table of `shots` with owner-checked insert, cascade and RLS test: `shot_links` in
  [20261016054504_shots.sql](../../../supabase/migrations/20261016054504_shots.sql) and
  [shot-links-rls.test.ts](../../../tests/db/shot-links-rls.test.ts). Copy the insert check, **not** the select
  policy.
- Pure date and model functions in `shots/domain/` with `now` injected, unit-tested with no database (e.g.
  `lightboxModel`, L8's `archive.ts`).
- Server actions: `getUser()`, then Zod, then the user's client under RLS
  (`src/domains/identity/server/update-gear-profile.ts`; L8's `delete-shot-action.ts`).
- Signed thumbnails only through `shotImageUrls` after an RLS re-select (`shots/server/`).
- Upload context from the URL, like `?post` (`shots/ui/UploadSheet.tsx`, `domain/upload-sheet-model.ts`).

**Key files in the codebase:**

- `supabase/migrations/20261016054504_shots.sql`: `shots`, `shot_links`, `create_shot`, quota trigger.
- `src/domains/shots/server/uploads.ts`: `confirmSchema` and `confirmUpload` (P4).
- `src/domains/shots/client/queue.ts` and `client/flush.ts`: `QueueItem`, `enqueue`, `retry` (rebuilds the item
  field by field) and the confirm body (P4).
- `src/domains/shots/ui/Lightbox.tsx` and `src/app/(app)/shots/[id]/page.tsx`: lightbox details column (P2, P3).
- `src/app/(app)/shots/page.tsx`: My shots, replaced by L8's archive (P3–P5).
- `tests/db/helpers.ts` and `tests/db/shots-fixtures.ts`: `makeUser`, `ownShot`, error-code constants.

## 4. Subtasks

### P1 — Progress tables: `shot_notes` and `shot_pairs`

**What:**

- **Migration** via `./run db:migration progress_notes_pairs`:
  - `public.shot_notes`:
    - `shot_id uuid primary key references public.shots(id) on delete cascade`;
    - `owner_id uuid not null references auth.users(id) on delete cascade`;
    - `self_critique text not null check (char_length(self_critique) between 1 and 280)`.
  - `public.shot_pairs`:
    - `id uuid primary key default gen_random_uuid()`;
    - `owner_id uuid not null references auth.users(id) on delete cascade`;
    - `before_shot_id uuid not null references public.shots(id) on delete cascade`;
    - `after_shot_id uuid not null references public.shots(id) on delete cascade`;
    - `created_at timestamptz not null default now()`;
    - `check (before_shot_id <> after_shot_id)`;
    - `unique (after_shot_id)` (G1);
    - index on `(owner_id, created_at desc)` for the Pairs list, and on `before_shot_id` for the cascade and the
      year-ago filter.
- **RLS**, enabled on both, `revoke all` from `anon` and `authenticated` first, then grant only what each policy
  needs:
  - `shot_notes`: select and delete `using (owner_id = auth.uid())`; insert `with check (owner_id = auth.uid() and
    exists (select 1 from public.shots s where s.id = shot_id and s.owner_id = auth.uid()))`; update `using
    (owner_id = auth.uid())` and the same `with check`; column grants `insert (shot_id, owner_id, self_critique)`,
    `update (self_critique)`.
  - `shot_pairs`: select and delete `using (owner_id = auth.uid())`; insert `with check` that `owner_id =
    auth.uid()` and both shots exist with `s.owner_id = auth.uid()`; no update policy or grant; column grant
    `insert (owner_id, before_shot_id, after_shot_id)`.
  - Neither select policy references `public.shots` (PRD 6 trap, §1 Constraints).
- `./run db:types`.
- **Docs:** data-model.md, glossary fix, DL entries, shots README owned tables (see below).

**Verify:** `./run db:reset && ./run test:db && ./run db:rls-check`

**Required skills:** Database & RLS, Security Review, Test Generation, Documentation:

- `.agents/skills/supabase-migrations/SKILL.md`
- `.agents/skills/rls-testing/SKILL.md`
- `.agents/skills/secure-coding/SKILL.md`
- `.agents/skills/writing-lint-clean-markdown/SKILL.md`

**Agent:** test-writer (red RLS tests), then supabase-migration-engineer. **security-auditor reviews (strongest
tier).** technical-writer for the docs.

**Branch:** `feat/progress-tables`

**Base:** `main`. Independent of L7 and L8. If L7's migration merges first, regenerate types after rebasing.

**Status:** merged · PR #68

**Acceptance criteria:**

- [x] The owner can insert, select, update and delete a note on their own shot; another user and anon can do none
  of these, and can't create a note on the owner's shot or with the owner's `owner_id`.
- [x] A note longer than 280 characters or empty is rejected by the CHECK.
- [x] The owner can insert, select and delete a pair of two of their own shots; another user and anon can do none
  of these. A pair mixing one own shot and one foreign shot is refused. `before = after` is refused. A second pair
  with the same `after_shot_id` is refused (G1). Nobody can update a pair.
- [x] Deleting a shot (as the owner, through the shots delete policy) removes its note and every pair it is in.
- [x] Deleting a user removes their notes and pairs.
- [x] `./run db:rls-check` passes (RLS on every public table).
- [x] Tests pass: `tests/db/shot-notes-rls.test.ts`, `tests/db/shot-pairs-rls.test.ts`.

**Design spec:** none — no user-visible change.

**Docs to update (ADR 0015):**

- `docs/engineering/data-model.md`: both tables, policies, grants, indexes, cascades.
- `docs/engineering/glossary.md`: context `progress` → `shots` for "Before/after pair" and "Rhythm"; "same
  technique" → "same subject" (PRD 7); add **Self-critique**, **A year ago**, **Reshoot**; Self-check wording to
  the read-only list (G5).
- `src/domains/shots/README.md`: owned tables; the rule that notes and pairs are read only for the owner.
- `docs/ai-methodology/decision-log.md`: the three DL entries in §2.

**Context pointers:** spec §4 `shot_pairs` and `shot_notes`; `shot_links` migration and RLS test; ADR 0009

**Testing requirements:**

- Positive: owner × select, insert, update (notes), delete on both tables; cascade on shot delete and user delete.
- Negative:
  - user B × select, insert, update, delete on A's rows;
  - anon × all;
  - B inserts a note on A's shot, or a row with `owner_id = A`;
  - a pair of A's shot and B's shot, inserted by either;
  - `before = after`; duplicate `after_shot_id`; update on a pair;
  - a 281-character and an empty note.
- Red first: neither table exists, so every case fails.
- RLS: signed in as real test users with the anon key (`makeUser`); `admin()` only arranges fixtures and reads back
  cascade state.
- E2E: none.
- Contract: database → `shots` server. The table, column-grant and error-code shape P2–P4 rely on (note save is
  update-then-insert with one retry on `23505`, never upsert; `update (self_critique)` only, so an upsert on
  `shot_id` is refused with `42501`; `23505` on a second `after_shot_id`; `42501` on a foreign shot) is pinned
  on the DB side by both RLS test files, and on the app side by `./run db:types` plus typecheck. Cascade from
  `shots` (owned by L3's migration) is pinned by the delete cases.

**Security considerations:**

- Same-owner is enforced in the policy, never trusted from the client.
- Select reads the table's own `owner_id`, so PRD 6's wider `shots` reads never expose a note or pair (G9 covers
  the shared-viewer test).
- No service role, no security-definer function, no change to `shots` or `create_shot`.

---

### P2 — Self-critique in the lightbox

**What:**

- `shots/domain/self-critique.ts`: Zod schema (trim; 0–280 characters; empty means delete).
- `shots/server/self-critique.ts`: `saveSelfCritique(shotId, text)` server action. `getUser()`, Zod, then with the
  user's client update `self_critique` where `shot_id` is the shot, insert if no row was updated, and retry the
  update once on `23505` (a concurrent insert); delete the note when the text is empty. Never upsert: the update
  grant is `self_critique` only, so a full-row upsert is refused with `42501`. Revalidate `/shots/[id]`.
- `shotDetail` now returns `isOwner` and `note`; it selects the note with `.eq('owner_id', user.id)`, only when the
  viewer owns the shot.
- `shots/ui/SelfCritique.tsx`: a small client island in the lightbox details column, after Self-check. Label
  "What would I change?", one-line textarea, live character count, Save; shows the saved text with Edit when one
  exists. Rendered only when the viewer owns the shot. It reads the `#self-critique` hash itself (`FocusFromHash`
  only handles `#shot-<id>`).
- The upload sheet's Posted row gains an "Add a note" link (`PostedNoteLink`) to `shotHref(shotId, pathname)` plus
  `#self-critique`, so it carries `?from=` and Back returns to the wall; the field is focused on arrival (no new
  sheet field; G2; §3 Learner journey). Posted rows remember each item's Shot id across refreshes
  (`rememberShotIds`, `postedRows`).

**Verify:** `./run test tests/unit/shots`

**Required skills:** Implementation, Design, Security Review, Test Generation:

- `.agents/skills/nextjs-supabase-patterns/SKILL.md`
- `.agents/skills/ui-implementation/SKILL.md`
- `.agents/skills/react-best-practices/SKILL.md`
- `.agents/skills/secure-coding/SKILL.md`

**Agent:** ui-designer, then test-writer, then implementer. code-reviewer and security-auditor review (a new server
action and user-written text rendered back).

**Branch:** `feat/self-critique`

**Base:** `main` after P1 merges.

**Status:** merged · PR #74

**Acceptance criteria:**

- [ ] On their own shot, the owner can add, edit and clear a self-critique; it persists across reload and devices.
- [x] Each Posted row in the upload sheet links to that shot's lightbox with the self-critique field focused.
- [x] The field is optional; 281 characters or more can't be saved, and the count says how many remain.
- [x] Clearing the text and saving removes the note.
- [x] The editor doesn't render, and no note is fetched, when the viewer doesn't own the shot.
- [x] The text is rendered as plain text (React escaping; no Markdown, no `dangerouslySetInnerHTML`).
- [x] Copy passes the PRD 7 copy rule (code review).
- [ ] Verifier (manual): 390 and 1440 px, light and dark, keyboard save, labelled field, visible focus.
- [x] Tests pass: `tests/unit/shots/{self-critique-schema,save-self-critique}.test.ts` and a `SelfCritique`
  component test.

**Design spec:** `docs/design/specs/P2-self-critique.md`, from the L6 lightbox details column
([L6-wall-lightbox.md](../../design/specs/L6-wall-lightbox.md), mockup `02-wall-lightbox-upload.html`). No mockup
shows the field.

**Docs to update (ADR 0015):**

- `src/domains/shots/README.md`: new export and action.
- `docs/design/specs/L6-wall-lightbox.md`: cross-link to the new section.
- `docs/engineering/data-model.md`: `shot_notes` now written by `saveSelfCritique` (added; the field missed it).

**Context pointers:** PRD 7 user story 3; spec §4 `shot_notes`; P1 policies

**Testing requirements:**

- Positive: save, edit, clear-deletes; 280 characters exactly; whitespace is trimmed.
- Negative: 281 characters; a non-uuid `shotId`; a signed-out caller (auth error); another user's `shotId` (RLS
  refuses, the action reports a generic error and writes nothing).
- Red first: no schema, action or component exists.
- RLS: covered by P1.
- E2E: none (P6).
- Contract: two seams. (1) `saveSelfCritique` → `shot_notes`: the unit test asserts the update touches only
  `self_critique`, that an insert follows a zero-row update, and that `23505` retries the update once, matching
  P1's grants; P1's RLS test pins the DB side (including the refused upsert). (2) Upload sheet (L5) → lightbox: the
  Posted row's href `/shots/<id>#self-critique` must match the field's `id` that `FocusFromHash` targets, pinned by
  one component test that renders both from the same exported constant.

**Security considerations:**

- `getUser()` before any write; `owner_id` comes from the session, never the form.
- Zod bounds the text; the DB CHECK is the backstop.
- Errors don't echo the note or the shot id.

---

### P3 — Before/after pairs: "Pair with…", pair view, Pairs on My shots

**What:**

- `shots/domain/pairs.ts`: `orderPair(a, b)` puts the older shot (`shotDate`) first (G8); `pairsModel` for the
  Pairs section.
- `shots/server/pairs.ts` (`server-only`; the `'use server'` form actions `createPairAction` and `deletePairAction`
  are in `shots/server/pairs-actions.ts`; the pure UI-state functions are in `pairs.ts` in `domain/`):
  - `createPair(shotA, shotB)`: `getUser()`, Zod (two distinct uuids), read both shots with
    `.eq('owner_id', user.id)` to order them, insert with the user's client. A duplicate `after_shot_id` (G1)
    returns a clear "already paired" state, not a crash.
  - `deletePair(pairId)` (unpair).
  - `pairSource(shotId)`: the caller's own shot for pick mode, `null` for a foreign or bad id (the page then drops
    `pairWith`).
  - `myPairs()` and `pairFor(shotId)` with `.eq('owner_id', user.id)`; thumbnails through `shotImageUrls`.
- **"Pair with…":** a lightbox action that opens the L8 archive grid in pick mode (`/shots?pairWith=<id>`, the
  source shot excluded). Picking a shot calls `createPair` and returns to the lightbox.
- **Pair view:** the lightbox shows "Before" or "After" with the partner's thumbnail, linked to its lightbox, plus
  Unpair. Only for the owner.
- **Pairs section on My shots:** each pair side by side, older on the left, labelled "Before" and "After" with
  dates; tapping a side opens its lightbox. When there are no pairs: hidden if the learner has fewer than two
  shots, otherwise a one-line hint on how to pair (§3 Learner journey).

**Verify:** `./run test tests/unit/shots`

**Required skills:** Implementation, Design, Security Review, Test Generation:

- `.agents/skills/nextjs-supabase-patterns/SKILL.md`
- `.agents/skills/ui-implementation/SKILL.md`
- `.agents/skills/react-best-practices/SKILL.md`
- `.agents/skills/secure-coding/SKILL.md`

**Agent:** ui-designer, then test-writer, then implementer. code-reviewer and security-auditor review (server
actions and signed thumbnail reads).

**Branch:** `feat/before-after-pairs` (renamed by the orchestrator; was `feat/shot-pairs`)

**Base:** `main` after P1 and L8 merge (it reuses L8's archive grid and `myShots`).

**Status:** merged · PR #86

**Acceptance criteria:**

- [x] From the lightbox of their own shot, the owner can pick another of their shots and the pair is saved, with
  the older shot as "Before".
- [ ] The pair shows on both shots' lightboxes and in the Pairs section on My shots, and survives reload.
- [ ] Unpair removes it from both places.
- [x] With no pairs and two or more shots, My shots shows the pairing hint; with fewer than two, nothing.
- [x] Pairing a shot that is already an "after" shows "already paired" and writes nothing (G1).
- [x] Pairs and the pick mode never show another user's shots, even with a crafted `pairWith` id.
- [ ] Deleting either shot (L8) removes the pair from My shots (P1 cascade).
- [x] Copy passes the copy rule (code review). Images have alt text naming Before or After and the date.
- [ ] Verifier (manual): 390, 768 and 1440 px, light and dark, keyboard path through pick mode.
- [x] Tests pass: `tests/unit/shots/{order-pair,pairs-model,create-pair,delete-pair}.test.ts` and component tests
  for the pair view and Pairs section.

**Design spec:** `docs/design/specs/P3-shot-pairs.md`, from the L6 lightbox and L8 archive specs. No mockup shows
pairs.

**Docs to update (ADR 0015):**

- `src/domains/shots/README.md`: exports and the pick-mode URL.

**Context pointers:** PRD 7 user story 1; spec §4 `shot_pairs`; L8 spec; DL-0019 (URL-driven sheet state)

**Testing requirements:**

- Positive: ordering by `taken_at`, by `created_at` fallback, and ties; create; delete; `myPairs` mapping.
- Negative: same id twice; a non-uuid; signed out; a foreign shot id (RLS refuses, generic error); duplicate
  `after` (G1 state).
- Red first: no pairs module exists.
- RLS: covered by P1.
- E2E: none (P6).
- Contract: two seams. (1) `createPair` → `shot_pairs`: `23505` on `after_shot_id` maps to "already paired";
  the unit test pins the mapping and P1's duplicate case pins the code. (2) Lightbox → L8 archive pick mode: the
  `pairWith` URL parameter is parsed by L8's `parseArchiveFilters` (extended here) and built by one `pairPickHref`
  helper, pinned by a round-trip unit test.

**Security considerations:**

- The server re-reads both shots filtered by `owner_id` before inserting; RLS is the gate.
- `pairWith` from the URL is a uuid parsed by Zod and used only to exclude a shot and to call `createPair`.
- Thumbnails are signed only after the RLS re-select in `shotImageUrls`.

---

### P4 — A year ago and Reshoot

**What:**

- `shots/domain/year-ago.ts`: `yearAgoWindow(now)` returns the UTC date range ±7 days around the same date last
  year (29 Feb → 28 Feb); `yearAgoShots(shots, pairs, now)` keeps shots whose `taken_at ?? created_at` falls in it
  and drops shots that are already a "before" (G6).
- `shots/server/year-ago.ts`: the owner's candidate shots (`.eq('owner_id', user.id)`, `taken_at` or `created_at`
  in a widened range, then the pure filter), with thumbnails through `shotImageUrls`.
- **Card on My shots**, above the grid: "A year ago" with up to a few thumbnails, each with Reshoot. Renders nothing
  when empty. No badge, dot, push, email or nav change.
- **Reshoot:** from the card, and from the owner's lightbox for any shot (§3 Learner journey), opens the upload
  sheet at `?post&reshoot=<shotId>`.
  - `upload-sheet-model.ts` parses `reshoot` (uuid); the sheet preselects the old shot's first assignment link and
    turns off multi-select (G7); the header says "Reshoot".
  - `shots/server/reshoot-source.ts`: `reshootSource(shotId)` is the sheet's one owner-only read of the old shot
    (date label and first assignment link; `gone` or `unavailable` otherwise).
  - In reshoot mode the sheet clears earlier picks and `queueInputs` queues only the last ready tile.
  - `QueueItem`, `EnqueueInput`, `enqueue`, `retry` and the confirm body in `client/flush.ts` carry an optional
    `pairWith`.
  - `confirmSchema` accepts optional `pairWith` (uuid). `confirmUpload` reuses P3's `createPair` (older = the old
    shot) after `create_shot`, and also when a retried confirm finds the shot already saved. Any pair error is
    swallowed: it returns success with "not paired" and never fails the upload.

**Verify:** `./run test tests/unit/shots`

**Required skills:** Implementation, Design, Security Review, Test Generation:

- `.agents/skills/nextjs-supabase-patterns/SKILL.md`
- `.agents/skills/ui-implementation/SKILL.md`
- `.agents/skills/react-best-practices/SKILL.md`
- `.agents/skills/secure-coding/SKILL.md`

**Agent:** ui-designer, then test-writer, then implementer. code-reviewer and **security-auditor** review
(`confirmUpload` and the offline queue are a trust boundary).

**Branch:** `feat/year-ago-reshoot`

**Base:** `main` after P3 merges (it uses `shots/server/pairs.ts` and the Pairs section).

**Status:** merged · PR #98

**Acceptance criteria:**

- [x] "A year ago" shows only the owner's shots whose `taken_at` (or `created_at` when null) is within 7 days of
  today's date a year ago, and nothing outside that window.
- [x] It makes no notification of any kind: no push, email, badge or nav indicator, and renders nothing when empty.
- [x] Reshoot is offered on the card and on the lightbox of any of the owner's shots, never for other viewers.
- [x] Reshoot opens the upload sheet in reshoot mode with the old shot's assignment preselected and single-file
  selection.
- [x] Uploading the reshoot creates the pair (old = Before), online and after an offline queue flush; a retried
  confirm doesn't create a second pair or fail.
- [x] If the old shot was deleted before the queue flushed, the new shot is saved, no pair is made, and the queue
  item completes.
- [x] A shot already used as a "before" no longer appears in the card (G6).
- [x] Queue items written before this change (no `pairWith`) still flush.
- [x] Copy passes the copy rule (no countdown, no "don't miss"; code review).
- [x] Tests pass: `tests/unit/shots/{year-ago-window,year-ago-shots,confirm-upload-pair,upload-sheet-model}.test.ts`
  and queue tests for `pairWith` through `enqueue` and `retry`.

**Design spec:** `docs/design/specs/P4-year-ago-reshoot.md`, from the L8 archive spec and
[L5-upload-sheet.md](../../design/specs/L5-upload-sheet.md) (reshoot mode). No mockup shows either.

**Docs to update (ADR 0015):**

- `src/domains/shots/README.md`: the `reshoot` sheet parameter and the confirm contract.
- `docs/design/specs/L5-upload-sheet.md`: cross-link to reshoot mode.
- ADR 0020 is not edited; the confirm body change is recorded in the shots README.

**Context pointers:** PRD 7 user story 2; L5 spec and `l5-contract` (queue fields); DL-0019

**Testing requirements:**

- Positive: window edges (day −7, day +7), 29 Feb, `created_at` fallback; preselect from the source shot; pair on
  confirm; idempotent retry.
- Negative: day ±8 excluded; another user's shots excluded (owner filter); `reshoot` not a uuid (ignored, normal
  sheet); `pairWith` for a foreign or deleted shot (saved, not paired); old queue item without `pairWith`.
- Red first: no window function, no `reshoot` parameter, no `pairWith` in the schema or queue.
- RLS: covered by P1 (the pair insert's same-owner check is what refuses a foreign `pairWith`).
- E2E: none (P6).
- Contract: three seams. (1) Offline queue (IndexedDB) → confirm route: `pairWith` survives `enqueue`, `retry` and
  the confirm body, pinned by a queue test that round-trips an item with and without it and a `confirmSchema` test
  that accepts both. (2) `confirmUpload` → database: `42501` and `23503` on the pair insert mean "saved, not
  paired", pinned by `confirm-upload-pair.test.ts` and P1's foreign-shot RLS case. (3) Card and lightbox → upload
  sheet: `reshootHref(shotId)` builds `?post&reshoot=<id>` and `upload-sheet-model` parses it, pinned by one
  round-trip test.

**Security considerations:**

- `pairWith` is untrusted client input: Zod uuid, and RLS `with check` refuses any shot the user doesn't own.
- The confirm route stays idempotent; the pair insert never runs before `create_shot` succeeds.
- No new signed URLs beyond `shotImageUrls`; no service role.

---

### P5 — Rhythm dots on My shots

**What:**

- `shots/domain/rhythm.ts`: `rhythm(createdAts, now)` returns four booleans (oldest window first) for rolling
  7-day windows ending at `now`, and `count` 0–4 (G4). Nothing is stored; there is no streak value anywhere.
- `shots/server/rhythm.ts`: the owner's shots from the last 28 days that have at least one `shot_links` row
  (`shot_links!inner`, `.eq('owner_id', user.id)`, `created_at >= now − 28 days`), selecting only `created_at`.
- `shots/ui/Rhythm.tsx`: four dots (filled or outlined, not colour alone) with the text "N of the last 4 weeks",
  and "Ready when you are" at zero. At the top of My shots (G3). The dots are decorative; the text carries the
  meaning for screen readers.
- **Learn home line** (G3, §3 Learner journey): the same text and dots under the Continue card, linking to My
  shots. The route composes it from the `shots` index through `RhythmLine` in `(app)/_components/up-next.tsx`;
  `learning` doesn't import `shots`. The line is hidden in pick mode and on the empty archive.
- **Zero state** links to the Continue target (L7 `nextUp`) as well as reading "Ready when you are".

**Verify:** `./run test tests/unit/shots && ./run test:db`

**Required skills:** Implementation, Design, Test Generation:

- `.agents/skills/nextjs-supabase-patterns/SKILL.md`
- `.agents/skills/ui-implementation/SKILL.md`
- `.agents/skills/rls-testing/SKILL.md`

**Agent:** ui-designer, then test-writer, then implementer. code-reviewer reviews; no security-auditor (it reads
the user's own shots through RLS, like walls).

**Branch:** `feat/rhythm-dots` (renamed by the orchestrator's brief)

**Base:** `main` after L7 and L8 merge (Continue card and My shots). Independent of P1–P4; it can run in parallel with them, merging `origin/main`
and keeping both sides on My shots.

**Status:** merged · PR #99

**Acceptance criteria:**

- [x] Rhythm shows "N of the last 4 weeks" for N = 1 to 4 and "Ready when you are" for 0, with four dots matching.
- [x] Learn home shows the rhythm line under the Continue card, linking to My shots.
- [x] At zero, the rhythm links to the next assignment from Continue.
- [x] A window counts only when it has at least one shot with a `shot_links` row; another user's shots never count.
- [x] No streak value is stored or shown; no copy uses streak, loss or comparison framing (code review against the
  copy rule).
- [ ] Verifier (manual): 390 and 1440 px, light and dark, screen reader reads the text once, not the dots.
- [x] Tests pass: `tests/unit/shots/{rhythm,rhythm-copy}.test.ts`, a `Rhythm` component test and
  `tests/db/rhythm-query.test.ts`.

**Design spec:** `docs/design/specs/P5-rhythm.md`, from the L8 archive spec and the mockup section rhythm in
`05-learn-home-me.html`. No mockup shows the dots.

**Docs to update (ADR 0015):**

- `src/domains/shots/README.md`: new export.
- The rhythm DL entry if the owner changed G4.

**Context pointers:** PRD 7 user story 4 and §Copy rule; spec §2 and §11 (no streak mechanics)

**Testing requirements:**

- Positive: 0, 1, 2, 3, 4 windows; several shots in one window count once; window edges at exactly 7, 14, 21 and
  28 days.
- Negative: shots older than 28 days; a shot with no link (if any exist); another user's shot (owner filter); a
  copy test that rejects "streak", "missed", "broke", "lose" and "don't" in every rhythm string.
- Red first: no rhythm module exists.
- RLS: no new table; `shots` and `shot_links` RLS already covered.
- E2E: none (P6).
- Contract: two seams. (1) `shots` → database and PRD 4/5: rhythm counts a shot with any `shot_links` row. Pinned by
  `tests/db/rhythm-query.test.ts`, which replicates the server query (like `walls-rls.test.ts`) as real users: a
  linked shot counts, an unlinked one doesn't (inserted with `admin()`, since `create_shot` needs a link), another
  user's never does. PRD 4 or 5 adding a separate link table updates this test (rhythm DL entry). (2) `learning`
  (L7) → Learn home: the zero state links to L7's `nextUp` href; the route passes it as a prop, so `Rhythm`'s
  component test pins the shots side and L7's `nextUp` tests pin the learning side. `learning` never imports
  `shots`.

**Security considerations:**

- Reads only the user's own shots with the user's client; selects `created_at` only.

---

### P6 — Progress E2E and copy review

**What:**

- One Playwright flow, `tests/e2e/progress.spec.ts`, with axe, against the local stack:
  - sign up a test user with the invite code;
  - upload two shots to an assignment;
  - pair them from the lightbox and see the pair on My shots;
  - add a self-critique and see it after reload;
  - see "1 of the last 4 weeks";
  - with a shot dated a year ago, see "A year ago", Reshoot, and see the new pair. The run uploads a JPEG whose EXIF
    `DateTimeOriginal` is one year back (amended in P6: the e2e container never gets the service-role key, so
    `admin()` isn't available there, and the EXIF path is how a real learner's old photo arrives).
- A second user opens the first user's shot URL and sees no shot, no note and no pair.
- A copy review of every PRD 7 string against the copy rule, recorded in the PR.
- Tick PRD 7's acceptance criteria with evidence; move this Blueprint to `completed/` when the PRD is done.

**Verify:** `./run test:e2e` (the PR carries the `e2e` label so CI runs it)

**Required skills:** Verification, Test Generation:

- `.agents/skills/e2e-verification/SKILL.md`

**Agent:** test-writer, then verifier.

**Branch:** `test/progress-e2e`

**Base:** `main` after P2–P5 merge.

**Status:** in review · PR #104

**Acceptance criteria:**

- [x] The flow passes at 390 and 1440 px with no axe violations.
- [x] The second user sees none of the first user's progress.
- [x] Every PRD 7 acceptance criterion is ticked with a pointer to its evidence (RLS test, unit test or this flow).

**Design spec:** none — no user-visible change.

**Docs to update (ADR 0015):**

- `docs/prd/07-progress.md`: acceptance ticks.
- This Blueprint: move to `docs/planning/completed/`.

**Context pointers:** ADR 0022; e2e-verification skill

**Testing requirements:**

- Positive: the flow above.
- Negative: the second user.
- Red first: the spec file doesn't exist.
- E2E: this subtask.
- Contract: none — this flow is itself the end-to-end check across `shots`, `learning` (L7 Continue), the database
  and R2; it adds no new seam.

**Security considerations:**

- Test users only, created through sign-up. No `admin()` and no secret in the e2e container: the year-old date comes
  from the uploaded file's EXIF.

## 5. Execution Plan

**Estimated scope:**

- P1: about 120–160 lines of SQL, plus two RLS test files.
- P2: about 150–200 lines.
- P3: about 350–450 lines.
- P4: about 300–400 lines.
- P5: about 100–150 lines.
- P6: one E2E spec.

**One subtask = one run of autonomous execution = one draft PR.**

- **Order:**
  - P1 can start now; it needs the owner's go-ahead on G1 and G9 and their strongest-tier confirmation.
  - P2 starts after P1.
  - P3 starts after P1 and L8; P4 after P3.
  - P5 starts after L8 and runs in parallel with P2–P4.
  - P6 is last.
  - P1's production migration is pushed by the orchestrator after merge, under the owner's standing push grant.
- **Overlap with PRD 4 (Spin), planned in parallel:**
  - PRD 4 extends `shot_links` to reference a spin. Rhythm needs only "a `shot_links` row exists", so it keeps
    working if spins stay in `shot_links`; if PRD 4 adds a separate link table, PRD 4 updates `shots/server/rhythm.ts`
    and its test (rhythm DL entry).
  - PRD 4's timer and PRD 7's year-ago both use `taken_at ?? created_at`; reuse `shotDate`.
  - PRD 4's optional `home_timezone` could later make rhythm weeks local; not needed now (G4).
  - Both may add upload-sheet context parameters (`?post&spin=…`, `?post&reshoot=…`): the sheet model should
    parse each independently.
- **Overlap with PRD 6 (Community), planned in parallel:**
  - PRD 6 widens `shots` select. P1's select policies don't read through `shots`, and P2–P5 filter by owner; PRD 6's
    sharing subtask adds the shared-viewer RLS cases for `shot_notes` and `shot_pairs` (G9).
  - PRD 6 makes the lightbox serve non-owners. Notes, pairs, "Pair with…" and Reshoot render only for the owner;
    PRD 6 must keep that branch.
  - PRD 6 reactions are owner-only feedback; self-critique is the owner's own note. Neither shows on shared views.
  - PRD 6 adds a share toggle to Me. PRD 7 doesn't touch Me (G3), so there is no conflict there.
- **Cut from scope:**
  - Self-check persistence (G5), to a later `learning` subtask if wanted.
  - A list of all self-critiques, and the year-ago card on Learn home (§3 Learner journey).
  - Ghost overlay, recap collage, reminders, sharing pairs (PRD 7 out of scope).
- **Cleanup owed:**
  - DL-0013 is cited by L7 but missing from the decision log (reported to the orchestrator; L7's docs step owns it).
  - The glossary's Self-check entry says "ticks"; P1 fixes it to match the read-only list.

## 6. Execution Record

One status line per subtask; the run record, gates, revisions and deviations live in each subtask's record file
([DL-0022](../../ai-methodology/decision-log.md)). The files are created when each subtask's run starts; each path becomes a link then (the link check fails on a
missing file).

- **P1** — merged · PR: #68 · record [P1.md](../records/261016f_progress/P1.md)
- **P2** — merged · PR: #74 · record [P2.md](../records/261016f_progress/P2.md)
- **P3** — merged · PR: #86 · record [P3.md](../records/261016f_progress/P3.md)
- **P4** — merged · PR: #98 · record [P4.md](../records/261016f_progress/P4.md)
- **P5** — merged · PR: #99 · record [P5.md](../records/261016f_progress/P5.md)
- **P6** — in review · PR: #104 · record [P6.md](../records/261016f_progress/P6.md)

---

## Appendix

### Planning record

| Step | Agent | Notes |
|---|---|---|
| Dissect | Explore ×2 | Shots schema, upload and queue path, lightbox, RLS tests; Learn and navigation Blueprints, L6 G4, spec, mockups, glossary, PRD 4 and 6 |
| Brainstorm, Analyse | architect | Context choice, RLS `with check` vs composite FKs, `unique(after_shot_id)`, reshoot in `confirmUpload`, queue failure trap, rolling weeks, subtask cut |
| Decide, Decompose | self | Blueprint written by the planning session |

### Investigation Notes

- `shots`: `owner_id`, nullable `taken_at`, `created_at`; owner-only select, insert and delete; no update; index
  `(owner_id, created_at desc)`; quota 2,000 per user.
- `shot_links` select policy reads through `shots` and warns about recursion; no spin or board tables exist yet.
- `deleteShot` removes R2 objects then the row; cascades handle children.
- `/shots` is a placeholder until L8; the lightbox is a read-only server component that assumes the viewer owns the
  shot.
- The offline queue's `retry` rebuilds items field by field, so a new field must be added there explicitly.
- No mockup shows rhythm, pairs, "A year ago" or self-critique.

### Analysis Matrix

| Criterion | Tables in `shots`, RLS `with check` (chosen) | Composite FKs | `create_shot` pairs |
|---|---|---|---|
| Privacy after PRD 6 | Safe: select on own `owner_id` | Safe | Same |
| Strongest tier | New policies only | Alters `shots` | Alters a function |
| Reversibility | Moderate (drop two tables) | Moderate–hard | Moderate |
| Pattern alignment | Mirrors `shot_links` | New pattern | New pattern |
| Decisive factor | Privacy holds without touching existing objects | | |
