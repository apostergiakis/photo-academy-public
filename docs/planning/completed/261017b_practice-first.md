# Practice first — Micro-blueprint

> **Type:** Micro-blueprint · **Created:** 2026-10-17 · **Status:** Completed — U2 merged in #82

- **Goal:** A learner cannot skip a drill by accident. The lesson ends with the drill, the pager says "skip" while
  the drill is open, the course page shows read-but-not-practised lessons as half done, and Continue, Up next and
  Resume point at the open drill of the lesson just read. Nudge only: nothing is gated (spec principle).
- **Owner request (2026-10-17, after U1 merged):** "it is very easy to skip over assignments just by going to
  lessons. And the way they look now, they're kind of hidden. So if you don't click on them at the end of a course,
  you don't see them." Then: "just go!"
- **Diagnosis (orchestrator):** in `LessonView` (`src/domains/learning/ui/views.tsx`) `LessonPager` renders inside
  the article, before the Assignments rail; on a phone the reader reaches "Next lesson" before the drill. Drills look
  secondary (small sub-rows), and a read lesson looks finished on the course page (filled disc, "Read").
- **Mirror:**
  - `ContinueCard.tsx` (card with `ThumbStrip`, primary `Open drill` and a secondary link) for the practise step.
  - `ListRow.tsx` (U1) for course rows and milestone rows: extend, don't fork.
  - `resumeLesson` / `nextUp` in `domain/progress.ts` for the new derivation.
- **What:**
  1. **Domain** (`learning/domain`):
     - `practiseFirst(catalog, gear, progress)` in `progress.ts`: the first incomplete visible drill of the most
       recently read visible lesson, as a `NextUp`; null when that lesson has no open drill.
     - `nextUp` returns `practiseFirst` when it is not null, else today's result.
     - `coursePageModel` adds per lesson `drillsDone` / `drillsTotal` and `milestones` (checkpoints and capstones
       placed after the last covered visible lesson); unplaced ones stay in `checkpoints` / `capstones`.
     - `lessonPageModel` adds `practiseOpen` (a drill of this lesson is incomplete) and `drillShots` (total shots
       the lesson's drills ask for).
  2. **Lesson page** (`views.tsx`, new `PractiseStep.tsx`): practise step after the body and tip, before the pager,
     holding drill card(s) and the existing Mark as read; title line "Ends with a drill: N shots" linking to it;
     `LessonPager` gains a quiet next link while `practiseOpen`. Per-drill posted counts come from the shots the
     page already loads (`lessonWall`), passed in by the route.
  3. **Course page** (`LessonOutline.tsx`, `views.tsx`): two-part status marker (unread number, half ring, full
     tick) with text alternatives and "Drill N of M" in the meta; milestone rows inside the list; Up next row
     action becomes "Practise" (to the drill) when `practiseFirst` lands in this course.
  4. **Learn home** (`ResumeLine.tsx`): "Practise <title> before moving on" when `practiseFirst` is not null.
- **Verify:** `./run checks`
- **Required skills:** `ui-implementation`, `react-best-practices`, `writing-lint-clean-markdown`
- **Agent:** implementer
- **Branch / Base:** `feat/practice-first` / `main`
- **Design spec:** [`docs/design/specs/U2-practice-first.md`](../../design/specs/U2-practice-first.md)
- **Size:** about 400 production lines (domain ~80, UI ~170, CSS ~150), under the 500-line promotion threshold, so
  one subtask (U2), not the U2a / U2b split.
- **Docs to update (ADR 0015):** `src/domains/learning/README.md` (new export, model fields); the design spec;
  the N2 and L7 specs get a superseded note where Resume, Continue or Up next behaviour changed; this Blueprint and
  its record.
- **Rules to honour:** spec principle "nudge, never gate"; ADR 0014 (domain pure, route thin, UI in
  `learning/ui`); N2 rule that ticks never sit inside link names; colour never the only signal; no DB change
  (reuse L7 progress, N2 `readOrder`, L6 walls); U1 `ListRow` extended, not forked.
- **Security / boundary check:** none. No new data access: the per-drill counts reuse the shots `lessonWall`
  already reads under RLS; no input, action or route handler changes.
- **Contract:** `practiseFirst(...) → NextUp | null`; `NextUp` gains `practise: boolean`; `nextUp` prefers it;
  `coursePageModel(...).lessons[i]` gains `drillsDone`,
  `drillsTotal`, `milestones: AssignmentItem[]`; `lessonPageModel(...)` gains `practiseOpen`,
  `drillShots`; `LessonView` gains `drillSlots?: Record<string, Thumb[]>` (spec open question 1); `LessonPager` gains
  `quietNext?`.
- **Tests (red first):**
  - unit (`tests/unit/learning/practise-first.test.ts`): `practiseFirst` picks the latest read lesson's first open
    drill; null when its drills are complete, when it has none, when nothing is read, when the drill is hidden for
    the gear; `nextUp` prefers it over an earlier open drill; milestones placed after the last covered visible
    lesson, unplaced ones stay at the bottom; `drillsDone` / `drillsTotal`; `practiseOpen`.
  - component (`renderToStaticMarkup`): practise step before the pager with Open drill and Mark as read; "and N
    more" with several drills; pager "Skip to next lesson" while open, "Next lesson" once done; title line links to
    the step; course marker states and text alternatives; milestone rows in position; Resume line practise copy.
  - negatives: lesson without drills has no practise step, no title line and a normal pager.
- **Acceptance criteria:**
  - [x] Lesson page: practise step after the body, before the pager, with drill title, frame slots, "N of M shots",
    primary Open drill and secondary Mark as read; several drills handled per spec.
  - [x] Pager next link is a quiet "Skip to next lesson" while a drill of the lesson is incomplete; primary "Next
    lesson" once complete.
  - [x] "Ends with a drill: N shots" under the lesson title links to the practise step; absent without drills.
  - [x] Course page marker: unread, read with drill open (half ring plus "Drill N of M"), read and complete (full
    tick), each with a text alternative.
  - [x] Continue, Up next and Resume prefer the open drill of the most recently read lesson, with "Practise <title>
    before moving on"; unit-tested in the domain.
  - [x] Checkpoints and capstones render as milestone rows after their last covered lesson.
  - [x] Verified at 390, 768 and 1440 px, light and dark, keyboard only; `./run checks` green; L9 E2E selectors
    still match.
- **Escalate if:** a DB change, a new route, gating behaviour, or a component outside `learning/ui` is needed.

## Execution Record

See [records/261017b_practice-first/U2.md](../records/261017b_practice-first/U2.md).
