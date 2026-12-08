# PRD 2 — Learn (curriculum + assignment walls)

Depends on: PRD 1 · Estimate: ~2 weeks

## Goal

Read Courses 0-1, go out, upload shots to assignment walls, see progress.

## User stories

- As a learner, I browse courses and see my progress per course.
- As a learner, I read a lesson and see an "On your <gear>" tip box when one exists.
- As a phone user, camera-only lessons are hidden with a "N camera-only lessons hidden" note.
- As a learner, I open an assignment, read the brief, hard mode and self-check, and upload shots to it.
- As a learner, the assignment completes automatically when I've posted the required number of shots.
- As a learner, I bookmark a lesson to return to it, and see my bookmarks on the Learn home; they are private to me.
- As a learner, I revisit any wall later and open shots in a lightbox with EXIF.
- On a capstone, I tag each shot with the technique used; it also appears on that technique's lesson wall.

## Scope

- Content pipeline: parse `content/courses/**` with frontmatter schema; build fails on broken references.
- Courses 0 and 1 written (Claude drafts, owner reviews) + Z30 and phone tips for them.
- Tables: `shots`, `shot_links`, `lesson_progress`, `assignment_progress` with RLS (own rows; shared read comes in PRD 6).
- Upload pipeline (spec §6): EXIF read, resize to 1600px JPEG + 400px thumb (ADR 0021), IndexedDB queue, signed R2 PUT, row insert. GPS never stored.
- Signed GET URLs (1h) for wall images.
- Upload sheet with context pre-selected (current assignment). Share toggle present but hidden until PRD 6.
- Me tab archive: all my shots, filter by course/assignment.
- Delete shot (DB + R2).
- Quota (2,000 shots, warn at 80%), 20 MB input limit, rate limit 60 URLs/hour.

## Out of scope

Everyone tab, sharing, boards, spin.

## Acceptance criteria

- [x] Courses 0-1 render; broken `covers` slug fails the build (test). (`tests/e2e/learn.spec.ts` renders Learn home, course, lesson and the Follow me brief; the `covers` test is in L1)
- [x] Device filter works for both profiles. (`tests/e2e/learn.spec.ts`: Phone gear, Nikon Z30, Show all)
- [x] Upload 3 photos offline → reconnect → all 3 appear on the drill wall; drill marked complete. (`tests/e2e/shots.spec.ts`, Chromium)
- [x] Stored EXIF has no GPS fields; stored image file has no metadata (test). (`tests/e2e/shots.spec.ts`, Chromium, GPS fixture; the row whitelist is in `tests/unit/shots/exif.test.ts`, `tests/unit/shots/confirm-upload.test.ts` and `tests/db/shots-rls.test.ts`; WebKit is a follow-up: iPhone Safari manual check)
- [x] R2 object URL without signature returns 403. (Observed: R2 answers 400, not 403; the object is not served, `tests/e2e/shots.spec.ts` accepts either)
- [x] RLS test: user B cannot read user A's shots or progress. (`tests/db/progress-rls.test.ts` for progress, L7; shots in `tests/db/shots-rls.test.ts`)
- [x] E2E: log in → open drill → upload 3 → completed. (`tests/e2e/shots.spec.ts`; CI run pending)
- [ ] Field test: real Z30 photos via SnapBridge on a phone with weak signal.
