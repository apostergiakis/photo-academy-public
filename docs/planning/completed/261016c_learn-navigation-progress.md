# Learn navigation, gear "show all", resume and bookmarks — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-16
> **Status:** Current. N1 in review; N2 in review; N3 in review. The orchestrator approves it under the owner's PRD 2 grant; N4 needs the owner's
> confirmation when its run starts (strongest tier).
> **PRD:** [docs/prd/02-learn.md](../../prd/02-learn.md). This extends PRD 2 with owner feedback.
> **Plan task:** none. Owner feedback on the deployed Learn pages, 2026-10-16.

## 1. Problem Statement

The owner used the deployed Learn pages and asked for four things:

- **Gear "show all".** Once a gear profile is chosen it cannot be cleared, so they can't go back to seeing every
  lesson.
- **Next and previous navigation.** A lesson doesn't lead to the next lesson, and the last lesson doesn't lead to
  the next course.
- **Completed and resume.** They can't see at a glance what they've completed, or pick up where they left off.
- **Bookmarks.** They can't bookmark a lesson to come back to.

Their words: "when selecting gear, there is no option to unselect and see all courses … there is also no
bookmarking, and progress tracking. i would like to resume my lessons, and see what i have completed … navigation
in each lesson to the next one, and then the same at the end of a course."

### Constraints

- **Privacy lives in RLS** (ADR 0004, 0009). The one new table gets owner-only policies and an RLS test (ADR 0022).
- **Lesson slugs are stored keys.** The format is `<course>/<stem>` ([DL-0018](../../ai-methodology/decision-log.md)),
  already used by `shot_links`, and by L7's `lesson_progress` once it lands. A renamed content file would leave
  rows pointing at nothing, so slugs are permanent once published.
- **Order comes from content.** Lesson and course order come from frontmatter `order` (ADR 0007); navigation reads
  it and stores nothing.
- **Gear filtering stays as it is.** It filters lessons by `device` and keeps every course visible
  (`learning/domain/page-model.ts`).
- **No E2E here.** Unit, component and RLS tests are the gate; L9 is the Learn E2E (ADR 0022).
- **Phone and laptop, WCAG 2.2 AA, Lucide icons only.** Follow
  [visual-direction.md](../../design/visual-direction.md).
- **Assumption, not asked:** "see all courses" means "see all lessons". Courses are never hidden today; only
  lessons for the other device are.

### Prior Art

- **L7** (in review, [Learn Blueprint](../completed/261015b_learn.md)) adds:
  - `lesson_progress` (explicit "Mark as read", sticky) and `assignment_progress`;
  - course counts;
  - the Continue card (next incomplete assignment) and the Up next card.
  
  This Blueprint builds on L7 and doesn't change its scope.
- **Spec 4.4** ([4.4-gear-picker.md](../../design/specs/4.4-gear-picker.md)) §3 says "there is no 'unset'". N1
  reverses this, on the owner's request.
- **`lessonPageModel`** already builds the ordered, device-filtered `outline`
  (`src/domains/learning/domain/page-model.ts`). It has no neighbour helper and no next-course data.
- **Bookmarks, last-visited and reading position** exist nowhere in code, PRDs, the spec or the mockups. Searched
  2026-10-16.

## 2. Decision Summary

**Chosen approach:** derive everything that can be derived, and store only bookmarks.

- **N1, gear "show all":** an explicit `none` choice sets `gear_profile` to null. No migration: the column is
  nullable and the update grant exists.
- **N2, navigation and resume:** previous and next come from the catalog order already in the page models.
  Completion ticks and "Resume" come from L7's tables, with no new writes.
- **N3, bookmarks:** one owner-only table, `lesson_bookmarks`.

**Rationale:**

- Each derived piece has no data shape to migrate or undo.
- Bookmarks are the one thing that must survive across phone and laptop, which needs the database.

**Reversibility:**

- N1 and N2 are easy to undo: code only.
- N3 is moderate: an additive table that can be dropped by a later migration.

**Human discussion required before implementation:** Yes, for N3 only (an RLS policy and a migration are on the
strongest tier). N1 and N2: no.

**Rejected alternatives:**

- **A "show all" URL or session toggle that keeps the gear for tips.** It adds a second filter state for one
  owner wish. Clearing gear is what was asked; the trade-off is that gear tips disappear, and that is said in the
  UI.
- **Recording lesson visits automatically to power Resume.** It writes on every page view, which a server render
  shouldn't do, and needs a client beacon. Derived from `read_at` instead.
- **Bookmarks in `localStorage`.** They wouldn't follow the learner from phone to laptop.
- **One `bookmarks` table for lessons and assignments.** A lesson and an assignment can share the same
  `<course>/<stem>`, so it would need a `kind` column. Assignments already surface through Continue, Up next and
  their lesson. If wanted later, a separate `assignment_bookmarks` table is purely additive.
- **Folding N2 into L7.** L7 is already in review; changing its scope mid-run costs more than a follow-up PR.

**Decision record:** one new `DL-NNNN` entry (the next free number when the first of these lands) in
[decision-log.md](../../ai-methodology/decision-log.md). It records:

- Navigation and resume are derived from catalog order and `lesson_progress`, with no extra writes.
- `read_at` is insert-only, so re-reading an old lesson doesn't move Resume.
- Bookmarks are an owner-only `lesson_bookmarks` table keyed by catalog lesson slug.
- Clearing gear sets `gear_profile` to null and hides gear tips.
- Lesson and assignment slugs are permanent once published.

**Unresolved risks:**

- **Resume depends on "Mark as read".** If the learner never taps it, Resume falls back to the course's first
  lesson. Mitigation: the copy says "Next unread lesson", and Mark as read sits next to Next (N2).
- **A renamed content file orphans its rows.** Mitigation: the DL entry states slugs are permanent; orphaned rows
  are ignored at render (filtered against the catalog), never shown as broken links.

## 3. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/02-learn.md |
| Spec | docs/superpowers/specs/2026-10-15-photo-academy-design.md §4 (progress), §7 (Learn) |
| Decisions | ADR 0004, 0007, 0009, 0014, 0022; DL-0012, DL-0013, DL-0018 |
| Engineering | docs/engineering/practices.md, docs/engineering/glossary.md, docs/engineering/data-model.md |
| Design | docs/design/visual-direction.md; docs/design/specs/{4.4-gear-picker,L2-learn-pages}.md and L7's `L7-progress.md` once merged; mockups `01-navigation.html`, `05-learn-home-me.html` |
| Standards | AGENTS.md |

**Key patterns to follow:**

- Page models are pure functions in `learning/domain/page-model.ts`. Views only render them
  (`learning/ui/views.tsx`).
- Server actions authenticate with `getUser()` and validate with Zod (`identity/server/update-gear-profile.ts`).
- An owner-only table with a migration and its RLS test: L7's `lesson_progress` and
  `tests/db/progress-rls.test.ts`, once merged.

**Key files in the codebase:**

- `src/domains/identity/domain/gear.ts`, `src/domains/identity/server/update-gear-profile.ts` and
  `src/domains/identity/ui/GearPicker.tsx`: the gear choice.
- `src/domains/learning/domain/page-model.ts`: `resolveGear`, `learnHomeModel`, `coursePageModel` and
  `lessonPageModel` (with `outline`).
- `src/domains/learning/ui/views.tsx` and `LessonOutline.tsx`: the lesson and course rendering.
- `tests/unit/learning/learn-page-model.test.ts` and `tests/unit/identity/update-gear-profile.test.ts`: the test
  patterns.

## 4. Subtasks

### N1 — Gear "Show all lessons" (clear gear profile)

**What:**

- `identity/domain/gear.ts`: `parseGearChoice` accepts the explicit value `none` and returns `null`. An empty or
  missing field is still an error; never treat it as null.
- Widen `GearPickerState.saved.slug` to `string | null`.
- `update-gear-profile.ts`: write `gear_profile = null` for `none`, and revalidate `/learn` (layout) as well as
  `/me`.
- `GearPicker.tsx`: add a third option, "Show all lessons", with the same submit-button pattern. It is selected
  when the saved value is null.
- Learn home's gear line, in the none state, keeps "Showing all lessons." In the set state it adds a "Show all"
  link to `/me`.
- No migration.

**Verify:** `./run test tests/unit/identity && ./run test tests/unit/learning`

**Required skills:** Implementation, Design, Test Generation:

- `.agents/skills/nextjs-supabase-patterns/SKILL.md`
- `.agents/skills/ui-implementation/SKILL.md`
- `.agents/skills/secure-coding/SKILL.md`

**Agent:** implementer, after ui-designer. code-reviewer reviews. security-auditor reviews too, because the server
action input changes.

**Branch:** `feat/gear-show-all`

**Base:** `main`. It can start now. It conflicts with L8 only on `src/app/(app)/me/page.tsx`: merge
`origin/main` and keep both sides.

**Status:** in review — [PR #60](#60)

**Acceptance criteria:**

- [x] Choosing "Show all lessons" on Me saves `gear_profile = null`. Learn then shows every lesson with no "hidden"
  note and no gear tip.
- [x] Picking a gear again works as before. The choice persists across reload, and Learn updates without a manual
  refresh (revalidation).
- [x] An empty, missing or unknown value is rejected with the existing error state, and nothing is written.
- [ ] Keyboard and screen reader: the three options are a labelled group, and the selected state is announced.
- [x] Tests pass: `tests/unit/identity/{parse-gear-profile,update-gear-profile}.test.ts`, plus a GearPicker
  component test.

**Design spec:** a revision of `docs/design/specs/4.4-gear-picker.md` §3. It replaces "no unset", and the copy
says tips are hidden in "Show all".

**Docs to update (ADR 0015):**

- `src/domains/identity/README.md`: the gear choice now includes none.
- `docs/design/specs/4.4-gear-picker.md`.
- `docs/engineering/data-model.md`: the `gear_profile` null meaning.

**Context pointers:** spec 4.4; L2 spec §3, gear states; PRD 01 gear story

**Testing requirements:**

- Positive: `none` maps to null; null renders as "Show all" selected; Learn's none state shows every lesson.
- Negative: an empty string, a missing field, an unknown slug; a signed-out user (the action returns its auth
  error).
- Red first: `parseGearChoice('none')` is rejected today.
- RLS: unchanged. The existing `profiles-rls` update case covers owner-only update; add one case that the owner
  can set null.
- E2E: none.

**Security considerations:**

- `none` is a fixed literal, not a free-form value. Zod still bounds the input.
- `getUser()` before the write; the write goes through the user's client under RLS.

---

### N2 — Lesson and course navigation, completion ticks, resume

**What:**

- **Navigation (no database):** `lessonPageModel` returns `prev` and `next`, taken from the device-filtered
  `outline` it already builds.
  - On the last visible lesson, `next` becomes the next course: its first visible lesson. Skip courses with no
    visible lessons; after the last course, link back to Learn.
  - A wrong-device lesson, which isn't in the outline, gets no neighbours.
- **Lesson footer:** `LessonView` renders the footer: L7's "Mark as read", then Previous and Next ("Next course:
  <title>" at the end of a course). The assignment brief gets "Back to lesson" and "Next lesson".
- **Completion ticks:** read L7's `lesson_progress` and `assignment_progress` for the current user, filtered
  against the catalog. Show ticks on the course page lesson list, the assignments under each lesson, the lesson
  outline and the checkpoint and capstone rows.
- **Resume:** the next unread lesson after the most recently read one (latest `read_at`). If nothing has been read,
  use the first lesson. Shown on Learn home's Continue card next to L7's next incomplete assignment.

**Verify:** `./run test tests/unit/learning`

**Required skills:** Implementation, Design, Test Generation:

- `.agents/skills/nextjs-supabase-patterns/SKILL.md`
- `.agents/skills/ui-implementation/SKILL.md`
- `.agents/skills/react-best-practices/SKILL.md`

**Agent:** implementer, after ui-designer. code-reviewer reviews; no security-auditor, because nothing new
crosses a trust boundary (it reads the user's own progress through RLS, like L7).

**Branch:** `feat/learn-navigation`

**Base:** `main` after L7 merges. It needs L7's tables and its footer button, and both rewrite the lesson footer.

**Status:** in review — [PR #63](#63)

**Acceptance criteria:**

- [x] Every visible lesson shows Previous and Next in its footer, in catalog order for the learner's gear. The
  first lesson has no Previous.
- [x] The last visible lesson of a course shows "Next course: <title>", linking to that course's first visible
  lesson. Courses with no visible lessons are skipped. The very last lesson links back to Learn.
- [x] Completed lessons and assignments show a tick on the course page and in the lesson outline. The tick has a
  text alternative ("Read", "Complete"), not colour alone.
- [x] Learn home shows "Next unread lesson" (Resume), derived as described. With nothing read, it points to the
  first lesson.
- [x] Progress rows whose slug is no longer in the catalog are ignored, not shown as broken links.
- [ ] Verifier (manual): 390, 768 and 1440 px, light and dark; footer links reachable by keyboard.
- [x] Tests pass: `tests/unit/learning/{lesson-navigation,completion-ticks,resume}.test.ts` and an updated
  `learn-page-model.test.ts`.

**Design spec:** `docs/design/specs/N2-learn-navigation.md`, starting from L2's lesson and course layouts and
L7's spec. No existing mockup shows previous and next, so the layout is derived.

**Docs to update (ADR 0015):**

- `src/domains/learning/README.md`: model fields.
- The `L2-learn-pages.md` cross-link.
- The DL entry, the resume semantics part.

**Context pointers:** L7 section and spec; mockup `05-learn-home-me.html` (Continue card); spec §4

**Testing requirements:**

- Positive:
  - neighbours mid-course;
  - first and last lesson;
  - next course;
  - skipping an all-hidden course;
  - last course back to Learn;
  - ticks from progress rows;
  - Resume after reads, and with none.
- Negative:
  - a wrong-device lesson gets no neighbours;
  - orphaned slugs are ignored;
  - another user's progress never appears (RLS, covered by L7's tests).
- Red first: `lessonPageModel` has no `prev` or `next`; no tick or resume fields exist.
- RLS: no new table. L7's `progress-rls` covers the reads.
- E2E: none. L9 may follow a Next link.

**Security considerations:**

- It only reads the user's own progress through the user's client. No service role.
- Hrefs are built from catalog slugs, never from query input.

---

### N3 — Lesson bookmarks

**What:**

- **Migration** via `./run db:migration lesson_bookmarks`: `public.lesson_bookmarks` with columns:
  - `user_id uuid` → `auth.users` on delete cascade;
  - `lesson_slug text`, with the DL-0018 CHECK `^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$` and length ≤
    100;
  - `created_at timestamptz not null default now()`;
  - primary key `(user_id, lesson_slug)`.
- **RLS:** owner select, insert (`with check user_id = auth.uid()`) and delete. No update policy; revoke update.
- **learning context:**
  - `server/bookmarks.ts`: `toggleBookmark`, a server action using Zod `lessonSlug` (must exist in the catalog)
    and `getUser()`; insert `on conflict do nothing`, or delete.
  - `listBookmarks(user)`.
- **UI:**
  - A bookmark toggle (Lucide `Bookmark` / `BookmarkCheck`, labelled, with `aria-pressed`) in the lesson header.
  - A "Bookmarks" section on Learn home: newest first, filtered against the catalog, hidden when empty.
- Run `./run db:types`.

**Verify:** `./run db:reset && ./run test:db && ./run test tests/unit/learning`

**Required skills:** Database & RLS, Implementation, Design, Security Review, Test Generation:

- `.agents/skills/supabase-migrations/SKILL.md`
- `.agents/skills/rls-testing/SKILL.md`
- `.agents/skills/nextjs-supabase-patterns/SKILL.md`
- `.agents/skills/ui-implementation/SKILL.md`
- `.agents/skills/secure-coding/SKILL.md`

**Agent:** supabase-migration-engineer (migration and RLS tests), then implementer. **security-auditor reviews
(strongest tier).**

**Branch:** `feat/lesson-bookmarks`

**Base:** `main` after L7 merges. Both edit Learn home; the order avoids a three-way conflict with N2. It can run
in parallel with N2: merge `origin/main` and keep both sides.

**Status:** in review — [PR #62](#62)

**Acceptance criteria:**

- [x] The lesson header toggle bookmarks and un-bookmarks the lesson. The state persists across reload and
  devices. A double tap doesn't create duplicates.
- [x] Learn home lists bookmarked lessons, newest first, linking to each lesson. A bookmark whose lesson left the
  catalog is ignored.
- [x] User B can't select, insert or delete user A's bookmarks. Anon reads nothing. No one can update a row. An
  insert with another `user_id` is refused.
- [ ] The toggle is a labelled button with `aria-pressed`, reachable by keyboard, and has a visible focus state.
- [x] Tests pass: `tests/db/bookmarks-rls.test.ts` and `tests/unit/learning/{toggle-bookmark,bookmarks-model}.test.ts`.

**Design spec:** `docs/design/specs/N3-bookmarks.md`, from `05-learn-home-me.html` (Learn home section rhythm) and
the L2 lesson header. The bookmark icon is new; it uses a Lucide line icon, no emoji.

**Docs to update (ADR 0015):**

- `docs/engineering/data-model.md`: the new table, policies and grants.
- `src/domains/learning/README.md`: owned tables and exports.
- `docs/engineering/glossary.md`: the new term **Bookmark**, a lesson the learner saved to return to.
- The DL entry.
- PRD 2: add the bookmark story.

**Context pointers:** DL-0018 (slug format); L7 migration and RLS test as the sibling; ADR 0004 and 0009

**Testing requirements:**

- Positive: insert, list and delete own; idempotent double insert.
- Negative:
  - another user × select, insert and delete;
  - anon × all;
  - update denied for everyone;
  - insert with a foreign `user_id`;
  - a malformed slug (the CHECK);
  - an unknown slug (the server action rejects it before the write).
- Red first: the table and action don't exist.
- RLS: `lesson_bookmarks` × owner / other / anon × select, insert, update, delete, signed in with the anon key (not
  service role).
- E2E: none.

**Security considerations:**

- The policy enforces owner-only; the server action never trusts a client `user_id`. It takes it from
  `getUser()`.
- The slug is checked against the catalog and the DB CHECK, so no arbitrary strings are stored.
- No service role.

## 5. Execution Plan

**Estimated scope:**

- N1: about 80–120 lines of production code.
- N2: about 250–350.
- N3: about 200–300, plus the migration.

**One subtask = one run of autonomous execution = one draft PR.**

- **Order:**
  - N1 can start now; it's independent of L7 and L8.
  - N2 and N3 start after L7 merges. They can run in parallel with each other, using the merge-and-keep-both
    rule on Learn home.
  - N3's production migration is pushed by the orchestrator after merge, under the owner's standing push grant.
- **Cut from scope:**
  - assignment bookmarks (a separate additive table if wanted);
  - automatic visit tracking;
  - reading position inside a lesson.
- **Cleanup owed:** split `learning/domain/page-model.ts` into one model per page (home, course, lesson,
  assignment) once N2 lands. By then it holds gear, navigation, progress, ticks and resume, and every Learn
  subtask conflicts on it (owner process review, 2026-10-16).

## 6. Execution Record

### N1 — Gear "Show all lessons"

**Approval:** the owner, 2026-10-16: "Approved. … start N1 now". Run by an autonomous-execution session started
by the orchestrator under the owner's PRD 2 grant.

#### Run record

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| N1 | 1 Think | none (approved Blueprint) | session | none | 1 | Blueprint approved; architect corrections already in it |
| N1 | 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/4.4-gear-picker.md` §3 revised |
| N1 | 3 Tests red | test-writer | test-writer | `rls-testing`, `nextjs-supabase-patterns`, `secure-coding` | 1 | 5 unit files red for missing behaviour; 3 RLS cases green (characterisation) |
| N1 | 4 Build | implementer | implementer | `nextjs-supabase-patterns`, `ui-implementation`, `secure-coding`, `react-best-practices` | 1 | red tests green |
| N1 | 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 1 | 5 LOW, no HIGH or MEDIUM |
| N1 | 5 Security | security-auditor | security-auditor | `secure-coding`, `rls-testing` | 1 | 1 LOW, no HIGH or MEDIUM |
| N1 | 6 Test | verifier | verifier | `e2e-verification` | 1 | 4 of 5 criteria met; red-proof 58 failures without the change |
| N1 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 1 | 6 docs updated; DL-0023 added (DL-0021 and DL-0022 were taken on main) |
| N1 | 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` §9 | 1 | 3 LOW, no HIGH or MEDIUM |

Skill paths are `.agents/skills/<name>/SKILL.md`.

#### Quality gates

| Gate | Command | Result |
|---|---|---|
| Checks | `./run checks` | passed: 63 files, 2075 tests |
| Verify | `./run test tests/unit/identity && ./run test tests/unit/learning` | passed: 359 and 854 tests |
| RLS | `./run test:db` | passed: 8 files, 228 tests |
| E2E | `./run test:e2e` | not run: not this PRD's E2E subtask (ADR 0022) |
| Verifier | acceptance evidence, red-proof, 390 px, 1440 px, keyboard, axe | red-proof passed; 390 px, 1440 px and keyboard not run (sign-up needs the invite code, which the verifier may not read); axe deferred to L9 |

#### Revisions

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 1 | Test-writer reported the RLS cases written, but the edit had not landed | process | test-writer | `tests/db/profiles-rls.test.ts` |
| 1 | Identity README and data model stale (verifier) | MEDIUM | technical-writer (Stage 7) | `src/domains/identity/README.md`, `docs/engineering/data-model.md` |

#### Deviations from plan

- `parseGearChoice` returns `{ ok: true; slug: string | null } | { ok: false }`, not "`null` for `none`" as §4
  says: `null` already meant "rejected". The test-writer set the contract; DL-0023 records it.
- The keyboard and screen-reader criterion is unticked: not evidenced. The markup uses a labelled `role="group"`,
  native submit buttons and `aria-pressed` (static-render tests), but no keyboard or screen-reader run was made.
  L9's E2E with axe covers it. The orchestrator accepted this deferral to L9 on 2026-10-16.
- Component tests use `renderToStaticMarkup` (no React Testing Library in the repo). The optimistic flip and the
  offline revert are untested.
- On load error, an optimistic Show all pick stays unpressed; spec 4.4 §3 records this.
- The worktree's `.env.local` is a hard link to the main checkout's (git-ignored) so `./run test:db` runs in the
  container.

#### Findings not acted on

- LOW: `none` is a reserved form value, but `parseGearProfile` would accept a content gear profile with slug
  `none`. Follow-up: reject it in the content check.
- LOW: the `'none'` literal is repeated in `GearPicker.tsx` instead of an exported `SHOW_ALL` constant.
- LOW: two test casts (`slug: null` fixture, `showAllLink` read) carry stale "until N1" comments.
- LOW: hydration-only GearPicker behaviour has no test.
- LOW (docs): L2 spec's gear-links line (~197) and copy table omit the new "Show all" link; the glossary's Gear
  profile entry doesn't name the Show all (null) state.
- Pre-existing: spec 4.4 §2 still describes an "Appearance line" placeholder; Appearance shipped in 4.5.
- Pre-existing: `catalog-loader.test.ts` "loads the real content/ directory" timed out once at 5000 ms under the
  full parallel run; it passed in every later run.

**PR:** #60

### N2 — Lesson and course navigation, completion ticks, resume

**Approval:** the owner, 2026-10-16: "Approved. … run N2 and N3 after L7 merges". L7 merged as #58. Run by an
autonomous-execution session started by the orchestrator under the owner's PRD 2 grant.

#### Run record

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| N2 | 1 Think | none (approved Blueprint) | session | none | 1 | Blueprint approved; architect notes in the Appendix |
| N2 | 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/N2-learn-navigation.md`; 6 open questions, defaults applied |
| N2 | 3 Tests red | test-writer | test-writer | none opened (worked from spec and neighbouring tests) | 1 | 3 new files red: 56 failures for missing behaviour; 965 existing green |
| N2 | 4 Build | implementer | implementer | none opened (worked from spec, tests and code) | 1 | red tests green; stopped on one wrong assertion (`5 min read` vs fixture's `1 min read`), returned to test-writer, fixed; `./run checks` 2215 passed |
| N2 | 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 1 | 3 MEDIUM (CSS vs spec), 2 LOW; security-auditor agreed not needed |
| N2 | 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 2 | no HIGH or MEDIUM; 2 LOW |
| N2 | 6 Test | verifier | verifier | `e2e-verification` | 2 | 6 of 7 criteria met; red-proof passed (new files fail without the `src` change) |
| N2 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 2 | learning README, L2 cross-link, DL-0023 N2 update |
| N2 | 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` §9 | 2 | 1 LOW, no HIGH or MEDIUM |

Skill paths are `.agents/skills/<name>/SKILL.md`.

#### Revisions

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 1 | Test asserted `5 min read`; the fixture body gives `1 min read` | test defect | test-writer | `tests/unit/learning/completion-ticks.test.ts` |
| 1 | A lone Next spans both columns at every width; spec says phone only | MEDIUM | implementer | `src/domains/learning/ui/learn.module.css` |
| 1 | Resume line is flex, so " · course" loses its spacing | MEDIUM | implementer | `src/domains/learning/ui/learn.module.css` |
| 1 | Assignment-page pager needs 32 px above, not 24 px | MEDIUM | implementer | `src/domains/learning/ui/learn.module.css` |

#### Quality gates

| Gate | Command | Result |
|---|---|---|
| Checks | `./run checks` | passed: 82 files, 2444 tests (after merging N1 and L8) |
| Verify | `./run test tests/unit/learning` | passed: 28 files, 1026 tests |
| RLS | `./run test:db` | not run: no schema change; the worktree has no DB test env |
| E2E | `./run test:e2e` | not run: not this PRD's E2E subtask (ADR 0022) |
| Verifier | acceptance evidence, red-proof, widths, keyboard | red-proof passed; 390, 768 and 1440 px, light and dark, and keyboard not run (sign-up needs the invite code, which the verifier may not read) |

#### Deviations from plan

- Resume is a one-line link under the Learn home `h1`, not inside L7's Continue card, so the card is unchanged and
  Resume still shows when `nextUp` is null (spec N2 §2).
- The assignment brief pager exists for drills only: "Back to lesson" plus the owning lesson's Next item (which
  can be Next course or Back to Learn). Checkpoints and capstones get none; their breadcrumb leads back.
- Previous stays inside a course; only Next crosses courses.
- The designer's six open questions (spec N2 §10) took their defaults, all inside the Blueprint.
- `Progress.readOrder` (latest `read_at` first) was added; `loadProgress` selects `read_at`. No migration.
- The manual criterion is unticked: not evidenced, as for N1. L9's E2E covers it.
- The test-writer and implementer reported not opening their skill files; they worked from the spec and code.

#### Findings not acted on

- LOW: the route wiring (progress into the course and lesson models, `resumeLesson` on Learn home) has no test;
  L9's E2E covers the flows.
- LOW: `src/domains/learning/README.md` model row is missing a full stop after the new link.
- Cleanup owed, unchanged: split `learning/domain/page-model.ts` per page (§5).

**PR:** #63

### N3 — Lesson bookmarks

**Approval:** the owner, 2026-10-16, for the strongest-tier run: "Approved. … run N2 and N3 after L7 merges. I
confirm N3 (bookmarks table)." Run by an autonomous-execution session started by the orchestrator under the
owner's PRD 2 grant, after L7 (#58) merged.

#### Red evidence

| Test | Command | Why red |
|---|---|---|
| `tests/db/bookmarks-rls.test.ts` (15) | `./run test:db tests/db/bookmarks-rls.test.ts tests/db/catalog-slugs.test.ts` | PGRST205: `public.lesson_bookmarks` not found; each denial case first writes an owner row, so none pass vacuously |
| `tests/db/catalog-slugs.test.ts`, longest lesson slug bookmarks | same | PGRST205; the 3 `shot_links` cases stayed green |
| `tests/unit/seams/catalog-db-slugs.test.ts`, finds `lesson_bookmarks.lesson_slug` | `./run test tests/unit/seams` | expected false to be true: no migration declares the column |
| `tests/unit/learning/{toggle-bookmark,bookmarks-model,bookmark-button,bookmark-list}.test.ts` | `./run test tests/unit/learning` | 61 red: the stubs threw `not implemented`; 2 negative pairs green by design |

#### Revisions

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 1 | Offline path and error-boundary fallback of the toggle untested (code-reviewer) | MEDIUM | test-writer | `tests/unit/learning/bookmark-button.test.ts` |
| 1 | `load-bookmarks.test.ts` written with the code, no red seen (code-reviewer) | MEDIUM | test-writer (mutation red-proof) | `tests/unit/learning/load-bookmarks.test.ts` |
| 1 | Red evidence for the RLS and action tests not recorded (security-auditor) | MEDIUM | session (table above) | this record |
| 1 | Anon select accepts error or empty; pin 42501 (security-auditor) | LOW, taken | test-writer | `tests/db/bookmarks-rls.test.ts` |
| 1 | Spec §2 `overflow-wrap: anywhere` missing on bookmark rows (code-reviewer) | LOW, taken | implementer | `src/domains/learning/ui/learn.module.css` |
| 2 | Learning README export row and routes table omit the bookmark slots and `loadBookmarks()` (docs review) | MEDIUM | technical-writer | `src/domains/learning/README.md` |

Round 2: code-reviewer and security-auditor both clean on the complete diff (head `42d64bb`).

#### Quality gates

| Gate | Command | Result |
|---|---|---|
| Verify | `./run db:reset && ./run test:db && ./run test tests/unit/learning` | passed: 12 files, 334 RLS tests; 30 files, 1024 unit tests |
| Checks | `./run checks` | passed: 84 files, 2443 tests; typecheck and lint clean |
| E2E | `./run test:e2e` | not run: not this PRD's E2E subtask (ADR 0022) |
| Verifier | acceptance evidence, red-proof, 390 px, 1440 px, keyboard | red-proof passed (48 failures in a scratch worktree at `origin/main` with the new tests); 390 px, 1440 px and keyboard not run (sign-up needs the invite code, which the verifier may not read); axe deferred to L9 |

#### Deviations from plan

- The keyboard and visible-focus criterion is unticked: not evidenced. The toggle is a native submit button with
  `aria-pressed` and a constant name (static-render tests); its focus ring is the global `:focus-visible` rule in
  `src/app/tokens.css`, not seen on screen. L9's E2E with axe covers it, as for N1.
- The action is split from the read: `server/toggle-bookmark.ts` (`'use server'`) and `server/bookmarks.ts`
  (`loadBookmarks`, `server-only`), mirroring `mark-lesson-read.ts` and `progress.ts`. The action takes the
  desired state (`bookmarked` = `'true'` or `'false'`), so a double tap is idempotent.
- `load-bookmarks.test.ts` was red-proved by three mutations instead of red-first.

#### Findings not acted on

- LOW (security, accepted): a signed-in user can insert any number of CHECK-valid slugs straight through PostgREST;
  rows stay private to that user. The L7 progress tables carry the same risk. Revisit with a per-user row cap
  across all three learning tables if abuse shows up; invite-only sign-up keeps it small.
- LOW: the Blueprint names `listBookmarks(user)`; the build ships `loadBookmarks()` (cached, user from
  `getUser()`), matching `loadProgress`.
- LOW: the catalog check also gates removal, so a bookmark whose lesson left the catalog can't be removed through
  the action. Such rows are never shown, so nothing can try.

**PR:** #62

## Appendix

### Investigation Notes

**Gear:**

- `profiles.gear_profile` is a nullable `text` column with a format-only CHECK, a per-column select and update
  grant, and owner-only RLS.
- No onboarding forces a gear choice.
- The `none` state already means "show everything" in all four Learn page models; only clearing it is missing.

**Navigation:**

- `LessonView` ends with the body, the gear tip, an Assignments list and the "Your shots" wall.
- There are no neighbour links; "back to course" exists only as a breadcrumb, the column title and the outline.
- Lesson and course order come from the required frontmatter `order`.

**Progress:** no `lesson_progress` or `assignment_progress` table exists on `main` yet (L7).

**Mockups:** none of the mockups shows previous and next, a bookmark icon, or ticks on the course page. Mockup 05
shows the Continue card and per-course counts.

**Architect review (2026-10-16):** agreed with the derive-first approach. It corrected four things:

- use an explicit `none` value and revalidate `/learn`;
- fold neighbours into `lessonPageModel`, not a new helper;
- wait for L7 before the footer work;
- keep bookmarks lessons-only, with the DL-0018 CHECK.
