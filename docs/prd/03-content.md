# PRD 3 — Content (Courses 2-10)

Depends on: PRD 2 content pipeline · Runs in parallel with PRDs 4-6 · Pace: ~1 course/week

## Goal

Complete the curriculum in [curriculum.md](../curriculum.md) with original text.

## Process per course

Runs the [content pipeline](../ai-methodology/specialist-team.md#content-pipeline), one PR per course:

1. `content-researcher` writes a research brief per lesson in [research/lessons/](../research/lessons/README.md).
2. `content-author` drafts `course.md`, lessons, assignments (drills, checkpoints, capstone) and Z30 and phone tip
   files for lessons where gear matters, using only facts from the briefs.
3. `content-reviewer` checks the files against the briefs; HIGH and MEDIUM findings go back to the author.
4. Owner reviews for accuracy and tone; field-tests at least one drill after merge, in batches (owner decision
   2026-10-16). Fixes from the field test land as follow-up PRs.

## Content rules

- Original writing only. External sources used for structure/inspiration; no copied text or images.
- Lessons: aim for 5-8 min read (a target; reading time is computed from the text, not a schema limit), one idea, one illustrative diagram or example where useful.
- Every lesson has ≥1 drill with: objective, constraint, shots_required, optional hard_mode, 3 self-check questions.
- Device tags accurate: anything requiring manual modes = `camera`.
- Z30 facts marked **verification required** in the [gear research](../research/2026-10-15-gear-z30-phone.md) are checked against Nikon sources before they appear in a tip.
- Every factual claim in a lesson, drill or tip traces to a `verified` or `single-source` row in that lesson's research brief.
- Images in lessons: self-made diagrams, interactive demos, or example photos under the licences and credit rules of
  [ADR 0023](../adr/0023-lesson-images-free-licence.md).

## Acceptance criteria (per course)

- [ ] Build passes schema validation.
- [ ] Every lesson has a drill; course has a capstone.
- [ ] Owner has reviewed and field-tested one drill (after merge, in a batch; recorded in the Blueprint).
- [ ] Every drill title and device tag matches [curriculum.md](../curriculum.md).
- [ ] A research brief exists for every lesson in `docs/research/lessons/`.
- [ ] `content-reviewer` reports no HIGH or MEDIUM findings.
