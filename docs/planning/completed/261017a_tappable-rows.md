# Tappable rows for Learn lists — Micro-blueprint

> **Type:** Micro-blueprint · **Created:** 2026-10-17 · **Status:** Completed — U1 merged in #75

- **Goal:** Learn lists (course page lessons and assignments, Learn home courses, lesson-page outline) look and
  behave like tappable rows on a phone, so a learner can see at a glance what opens a page.
- **Owner request (2026-10-17):** "when in a course, i see the lessons and assignment list. this looks like text,
  and is not clear that these are clickable … perhaps we need to redesign". Then: "Start the tappable-rows redesign
  (course page, Learn home course list, lesson outline) as a micro-blueprint subtask through the full pipeline."
- **Mirror:** `src/domains/learning/ui/CourseCard.tsx` — the Learn home row already stretches its title link over
  the whole row (`::after` inset, `:focus-within` ring). The new rows reuse that shape everywhere.
- **What:**
  - New shared row component in `src/domains/learning/ui/` (whole row is one link; the title is its accessible
    name; status marker left, Lucide `ChevronRight` right).
  - `LessonOutline.tsx` (full and compact variants) and `AssignmentList` use it; `CourseCard.tsx` gains the
    chevron and row states.
  - `learn.module.css`: grouped list with hairline dividers, hover and pressed tint, focus ring, 56 px rows,
    reduced motion.
  - Course page "Up next": the next unread lesson from N2's `resumeLesson` (no new derivation), passed from
    `src/app/(app)/learn/[course]/page.tsx` to `CourseView` as a prop. Same URL, no data change.
- **Diagnosis (orchestrator + ui-ux-pro-max review):** link colour equals `--fg` and the Ink accent is black, so
  colour gives no cue; underline only on hover (phones have none); `<ol>` reads as a table of contents; no
  chevron; only the title text is the hit area.
- **Verify:** `./run checks`
- **Required skills:** `ui-implementation`, `react-best-practices`, `writing-lint-clean-markdown`
- **Agent:** implementer
- **Branch / Base:** `feat/tappable-rows` / `main`
- **Design spec:** [`docs/design/specs/U1-tappable-rows.md`](../../design/specs/U1-tappable-rows.md)
- **Docs to update (ADR 0015):** `src/domains/learning/README.md` (new component in public UI list if exported),
  `docs/design/visual-direction.md` only if a new list pattern becomes a rule; this Blueprint and its record.
- **Rules to honour:** AGENTS.md code rules (Lucide only, no emoji, kickers, glass or gradient text; WCAG 2.2 AA;
  phone and laptop widths); ADR 0014 (UI stays in `learning/ui`, route stays thin); N2 rule that ticks never sit
  inside link names and keep a text alternative.
- **Security / boundary check:** none, because the change is presentation only: no data access, input or route
  handler changes.
- **Tests (red first):** component tests with `renderToStaticMarkup`:
  - each row is one link whose accessible name is the title only (meta, "Read", "Complete" outside it), with a
    chevron that is `aria-hidden`; fails today because there is no chevron and no row link class;
  - the next unread lesson on the course page shows "Up next" and a "Start" or "Continue" link, and no other row
    does; fails today because `CourseView` has no such prop;
  - negative: no "Up next" when all lessons are read or the resume lesson is in another course; read rows keep the
    word "Read".
- **Acceptance criteria:**
  - [x] Course page lesson rows, assignment sub-rows, Learn home course rows and the lesson-page outline each
    render as a full-width row link with a right chevron and a left status marker (lessons, assignments).
  - [x] Each row's link name is its title; "Read", "Complete", reading time and shot counts are text outside the
    name.
  - [x] Assignment sub-rows are indented under their lesson with a Lucide kind icon (Camera drill, Flag
    checkpoint, Award capstone).
  - [x] The course page marks the next unread lesson (from `resumeLesson`) "Up next" with a Start or Continue
    link; nothing is marked when the resume lesson is outside the course or everything is read.
  - [x] Rows are at least 56 px high, touch targets at least 44 px, focus ring visible, hover and pressed tints
    from existing tokens, no motion under `prefers-reduced-motion`.
  - [x] Verified at 390, 768 and 1440 px, light and dark, Ink plus vermilion and cobalt, keyboard only.
  - [x] Existing URLs unchanged; `./run checks` green.
- **Escalate if:** the row needs a new domain derivation, a new route, a data change, or a shared component
  outside `learning/ui`.

## Execution Record

See [records/261017a_tappable-rows/U1.md](../records/261017a_tappable-rows/U1.md).
