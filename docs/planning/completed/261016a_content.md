# Content (Courses 2–10) — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-16
> **Status:** Upcoming — approved 2026-10-16 (orchestrator, on owner delegation); Q1–Q5 decided (§2)
> **PRD:** [docs/prd/03-content.md](../../prd/03-content.md)
> **Plan task:** none — content phase of spec §8, after the [Learn Blueprint](../completed/261015b_learn.md) C0 and C1

## 1. Problem Statement

After Learn, the app holds Courses 0–1 only. PRD 3 writes the rest of [curriculum.md](../../curriculum.md),
Courses 2–10: 51 lessons, 51 drills, 8 checkpoints, 9 course capstones and 6 genre mini-capstones, each lesson
backed by a research brief. It is content work only. Each course runs the
[content pipeline](../../ai-methodology/specialist-team.md#content-pipeline). A course merges once
`content-reviewer` is clean; the owner field-tests its drill in a batch after merge (owner decision, §2).

### Constraints

- Every subtask needs **Learn L1** merged: content schemas, `validateCatalog`, the content check and the
  `content-authoring` frontmatter update. Research briefs need nothing and can start now.
- Original text only, facts traced to `verified` or `single-source` brief rows, no `verification required` text in
  `content/` (PRD 03, ADR 0007). Images: owner's own photos or self-made diagrams only.
- Drill titles and device tags match curriculum.md; titles marked `*` need the owner's check before merge.
- Slugs are permanent once merged (the database references them).
- Paths per [content-authoring](../../../.agents/skills/content-authoring/SKILL.md): `courses/NN-slug/`,
  `gear/<profile>/tips/<course-slug>/<lesson-slug>.md`; briefs per
  [research/lessons/README.md](../../research/lessons/README.md).
- **Assumption — course directories.** 4a and 4b become two courses with sequential prefixes, so directories run
  `02-` … `11-` and `order` follows. Display labels are not "4a/4b". The slugs are what is permanent, not the
  numbers.
- No code, no tables, no E2E (ADR 0022: content PRs gate on `./run checks` and the reviewer).

### Prior Art

- Learn Blueprint C0 and C1 in [261015b_learn.md](../completed/261015b_learn.md) — the subtask shape this
  Blueprint copies.
- [Gear research](../../research/2026-10-15-gear-z30-phone.md) (verified Z30 and lens specs, open items),
  [drill research](../../research/2026-10-15-drills.md), [curriculum gaps](../../research/2026-10-15-curriculum-gaps.md).
- No content subtask has merged yet, so C0/C1 are the first runs of the pipeline. Their lessons learned should be
  folded in here before K-subtasks start (§5).

## 2. Decision Summary

**Chosen approach:** one content-pipeline subtask per course (K2–K10), with Course 4 split into K4a (camera) and
K4b (phone) and Course 8 split into two PRs by genre. Research briefs run ahead in waves, and owner field tests run
after merge, batched into themed outings.

**Rationale:** PRD 03 sets one PR per course. A per-course PR keeps the reviewer's brief-to-lesson trace a
manageable size (3–7 lessons). Course 8 is the exception: at 10 lessons and 16 assignments it is twice the size of
the others.

**Reversibility:** Easy before merge. After merge, slugs are fixed; text can still change freely.

**Human discussion required before implementation:** No. Q1–Q5 are decided (§2); K8a waits for the K8.0 catalog
change.

**Rejected alternatives:**

- One PR per lesson — 51 PRs, and checkpoints and capstones would cross PR boundaries.
- All of PRD 3 in one PR — too large to review against 51 briefs.
- Field test before each merge (PRD 03 as written) — the owner chose post-merge batches instead (§2 Owner
  decisions), so ten PRs do not queue on outings.

**Decision record:** K8.0 updates spec §5 for the Q1 capstone rule and adds a DL entry with the next free number.

**Unresolved risks:**

- **Owner field test is the throughput bottleneck.** 11 PRs each need a real outing; the PRD's pace is
  ~1 course a week. Mitigation: field tests run after merge in batches (§5), and a drill that fails in the field
  gets a follow-up fix PR. Risk accepted: a merged drill may be wrong until its batch runs.
- **Course 8 mini-capstones may not fit the L1 catalog rules.** The spec says "Capstone (course)" and L1 enforces
  checkpoint arity 2–4. Portrait and Wildlife have one lesson each, and six capstones in one course break
  "capstone = its course". See Q1.
- **iPhone-leaning phone facts.** K4b's Live Photo long exposure is iOS-only; Android variants are open. See Q4.
- **Editing tools change often.** K9 depends on app features (presets, RAW editing) that are not yet sourced. See
  Q2.
- **Z30 verification-required items** may stay unresolved. Mitigation: per the pipeline, an unsourced fact is
  removed from the lesson, not softened, and the lesson still ships.

### Owner questions (answer before the subtask that needs them)

| # | Question | Needed by | Default if unanswered |
|---|---|---|---|
| Q1 | Course 8 mini-capstones: allow a `capstone` whose `covers` is a subset of its own course's lessons (1–2 genre lessons)? | K8a (and L1 if not yet merged) | Yes. Added to L1 if it is still open; otherwise a small micro-blueprint code change before K8a |
| Q2 | Course 9 editing: which editor does the course teach? | K9 | Tool-agnostic steps, examples in the phone's built-in Photos editor and one free app the researcher sources; Z30 RAW via Nikon's free desktop software only if sourced |
| Q3 | Street ethics: which country's norms, or general etiquette only? | K8a | General etiquette and consent, a plain "not legal advice" line, no legal claims |
| Q4 | Which phones do the friends use (iPhone / Android models)? | K4b | iPhone-first; an Android line only where a tier-1 source (Google or Samsung support) covers it, otherwise "check your camera app" |
| Q5 | Split Course 8 into two PRs (K8a Portrait/Street/Landscape, K8b Night/Close-up/Wildlife)? | K8a | Yes |

### Owner decisions (2026-10-16)

Approved by the orchestrator on the owner's delegation ("You approve them"):

- **Q1:** yes — but **not** added to Learn L1, which is mid-run. It ships as **K8.0**, a micro-blueprint code
  change, before K8a.
- **Q2–Q5:** the stated defaults.
- **Field test after merge:** a content PR merges once `content-reviewer` reports no HIGH or MEDIUM. The owner
  field-tests drills in batches after merge (§5); fixes land as follow-up PRs. The field test is tracked in the
  Execution Record, not as a merge gate.

Drill titles marked `*` (owner check, per course) are listed in each subtask.

## 3. Context for Agents

**Required reading before any K subtask:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/03-content.md |
| Curriculum | docs/curriculum.md (the course's section, §Gear profiles, §Signature exercises) |
| Research | docs/research/2026-10-15-gear-z30-phone.md, 2026-10-15-drills.md, lessons/README.md |
| Decisions | ADR 0007; this Blueprint §2 |
| Method | docs/ai-methodology/specialist-team.md#content-pipeline |
| Standards | AGENTS.md |

**Key patterns to follow:** the merged C0 and C1 PRs (file layout, tip files, brief style); the merged L1
`src/domains/learning/domain/content.ts` for frontmatter fields.

### Common to every K subtask

Each subtask below states only what differs. Everything here applies to all of them.

- **Verify:** `./run checks` green and `content-reviewer` reports no HIGH or MEDIUM.
- **Required skills:** Content — `.agents/skills/lesson-research/SKILL.md`,
  `.agents/skills/content-authoring/SKILL.md`, `.agents/skills/content-review/SKILL.md`,
  `.agents/skills/writing-lint-clean-markdown/SKILL.md`.
- **Agent:** content-author (after content-researcher; content-reviewer validates; owner field-tests after
  merge).
- **Base:** `main` after L1 merges. Research briefs can start now on their own branch or in the subtask branch.
- **Status:** not started.
- **Acceptance criteria (PRD 03 per course):**
  - [ ] Build passes schema validation (`./run checks`)
  - [ ] Every lesson has its drill; checkpoints and capstone as listed in the subtask
  - [ ] Every drill title and device tag matches curriculum.md (or the owner approved the `*` title)
  - [ ] A research brief exists for every lesson; `docs/research/lessons/README.md` lists them
  - [ ] `content-reviewer` reports no HIGH or MEDIUM
  - [ ] `rg -n 'verification required' content/` returns nothing
- **After merge (Execution Record, not a merge gate):** owner field-tests the named drill in its batch (§5);
  any fix is a follow-up PR.
- **Design spec:** none — content only; pages are Learn L2.
- **Docs to update (ADR 0015):** `docs/research/lessons/README.md` (brief list); curriculum.md only if the owner
  renames a `*` drill; the gear research note when a brief resolves one of its verification-required items.
- **Testing requirements:** positive — content check green; negative — the reviewer traces every claim to a brief
  row; red first, RLS and E2E — n/a.
- **Security considerations:** original text only (ADR 0007); no personal data or identifiable strangers in
  examples or images.

## 4. Subtasks

Size: **S** ≈ 1–3 lessons, **M** ≈ 4–6, **L** ≈ 7, **XL** ≈ 10 (≈ 1, 2, 3 and 4–5 focused agent sessions,
excluding owner field test).

### K2 — Course 2 "Lenses and Perspective"

**What:** `content/courses/02-lenses-and-perspective/`: 3 lessons (`perspective-and-compression`,
`wide-angle-distortion`, `subject-background-distance`), 3 drills, checkpoint **Layered tele** (covers 2–3
lessons; phone: tele lens), capstone **One subject, five distances**. `nikon-z30` tips: 16 mm stretch, 250 mm
compression, "background blur without a fast lens". Briefs in `docs/research/lessons/lenses-and-perspective/`.

**Research needs:** 50-250 minimum focus at 250 mm (retailer sheet only — find a Nikon source or drop the number);
phone tele vs digital crop on pinch zoom; the *Crop vs walk* hard mode (signature exercise 2). Do **not** mention
prime lens prices.

**`*` titles:** Lean test, Distance dial. **Field test:** Distance dial (`any`). **Branch:**
`feat/content-course-2`. **Size:** S.

---

### K3 — Course 3 "Light"

**What:** `03-light/`: 7 lessons (`hard-vs-soft-light`, `light-direction`, `golden-and-blue-hour`, `shadows`,
`silhouettes`, `dynamic-range-and-hdr`, `high-key-and-low-key`), 7 drills, checkpoints **Shadow geometry** and
**Light lap**, capstone **Same subject at three times of day**.

**Research needs:** Z30 live highlight warning / zebras for stills and live histogram while shooting (both
verification required; drop them if unsourced); Active D-Lighting or any Z30 in-camera HDR (verification
required); phone HDR behaviour (iOS Smart HDR, Android HDR+); built-in flash (likely none) only if a lesson needs it.

**`*` titles:** Bright room, dark room. **Field test:** Walk around (`any`). **Branch:** `feat/content-course-3`.
**Size:** L.

---

### K4a — Course 4a "Exposure: camera"

**What:** `04-exposure-camera/`, every lesson `camera`: 7 lessons (`exposure-triangle`, `aperture-and-dof`,
`shutter-speed-and-motion`, `iso-and-noise`, `a-s-p-modes`, `metering-and-compensation`, `manual`), 7 drills,
checkpoint **f-stop story**, capstone **One scene in A, S and M, plus a motion pair**. `nikon-z30` tips on every
lesson.

**Research needs (heaviest Z30 load):** exposure-compensation control, metering modes (verified) and their menu
path, ISO range and Auto ISO, live histogram and highlight warning (verification required), standalone silent
mode (verification required), VR-off-on-tripod (verification required), aperture range across the 16-50 zoom
(verified f/3.5–6.3). Topic order may follow Peterson's structure, but no text from it.

**`*` titles:** none. **Field test:** f/ ladder. **Branch:** `feat/content-course-4a`. **Size:** L.

---

### K4b — Course 4b "Exposure: phone"

**What:** `05-exposure-phone/`, every lesson `phone`: 6 lessons (`tap-to-focus`, `exposure-lock`,
`portrait-mode-pitfalls`, `night-mode`, `macro-mode`, `live-photo-long-exposure`), 6 drills, checkpoint
**Night walk**, capstone **Low-light 5**. `phone` tips where iOS and Android differ.

**Research needs:** Apple support pages are tier 1 for iOS; Android rows need Google Pixel or Samsung support
pages (Q4). Live Photo long exposure is iOS-only — the Android variant is a long-exposure or night mode if sourced,
otherwise the lesson says so plainly. Macro auto-switch is on iPhone Pro models only (verify).

**`*` titles:** Closer than close, Silky water. **Field test:** Lock it (owner's phone). **Branch:**
`feat/content-course-4b`. **Size:** M.

---

### K5 — Course 5 "Motion and Sharpness"

**What:** `06-motion-and-sharpness/`: 4 lessons (`blur-vs-shake`, `burst`, `panning`, `getting-sharp-shots`),
4 drills, checkpoint **Freeze / blur**, capstone **Speed**.

**Research needs:** Z30 5 fps / 11 fps (verified); AF-C and the AF-area modes for moving subjects; electronic
shutter rolling distortion when panning; VR-off-on-tripod (shared with K4a — resolve once); phone burst (iOS
press-and-slide, Android varies).

**`*` titles:** Peak moment. **Field test:** Sharp car, streaky street. **Branch:** `feat/content-course-5`.
**Size:** M.

---

### K6 — Course 6 "Colour"

**What:** `07-colour/`: 4 lessons (`colour-harmony`, `white-balance`, `tonal-vs-colour-contrast`,
`colour-as-subject`), 4 drills, checkpoint **Colour corner**, capstone **One-colour series, 6 shots**.
`nikon-z30` tip: Picture Controls (Monochrome) for *See in grey*.

**Research needs:** Z30 white-balance presets and Picture Control names (Picture Controls verified); phone white
balance (iOS has no manual WB in the stock app — verify; Photographic Styles; Android Pro mode).

**Out of scope:** the Colour Wheel deck — it is seeded in PRD 4 (`content/decks/`). The capstone text may mention
the deck only after PRD 4 ships it.

**`*` titles:** none. **Field test:** Colour hunt. **Branch:** `feat/content-course-6`. **Size:** M.

**Status:** in review (PR link in §6).

---

### K7 — Course 7 "Seeing and Storytelling"

**What:** `08-seeing-and-storytelling/`: 4 lessons (`intent`, `working-the-scene`, `juxtaposition-and-odds`,
`sequences`), 4 drills, checkpoint **Alphabet walk** (letters A–E), capstone **A story in five**.

**Research needs:** low — mostly composition concepts; no Z30 items. Sources for structure only.

**`*` titles:** Say it in a sentence, Odd one in, Three-shot story, capstone A story in five. **Field test:** Ten
frames, one spot. **Branch:** `feat/content-course-7`. **Size:** M. **Status:** in review.

---

### K8.0 — Catalog: genre mini-capstones (micro-blueprint, code)

**What:** relax L1's `validateCatalog` capstone rule so a `capstone` may cover a subset (1 or more) of its own
course's lessons; it still may not cover lessons in another course. Spec §5 table row and the
`content-authoring` skill say so; DL entry records Q1.

**Verify:** `./run checks` and `./run test tests/unit/learning`. **Required skills:** Implementation, Test
Generation — `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/writing-lint-clean-markdown/SKILL.md`. **Agent:** implementer (after test-writer; precedent: L1's
covers-arity rule). **Branch:** `feat/catalog-mini-capstones`. **Base:** `main` after L1 merges. **Design spec:**
none — no screen. **Docs to update:** spec §5, `src/domains/learning/README.md`, content-authoring skill,
decision log.

**Acceptance criteria:**

- [ ] A fixture capstone covering one lesson of its own course passes
- [ ] A capstone covering a lesson in another course still fails, naming the file and slug
- [ ] Tests pass: `tests/unit/learning/catalog.test.ts`

**Security considerations:** none — build-time validation of trusted repo content.

**Status:** done, docs only. The rule and both acceptance tests already shipped with L1 (#17):
`COVERS_ARITY.capstone` is `[1, Infinity]` with the same-course check, tested in
`tests/unit/learning/catalog.test.ts` ("genre mini-capstone"; "capstone that covers a lesson from a different
course"). K8.0 updated spec §1 and §5, the glossary, the `content-authoring` skill and DL-0020. Branch
`feat/genre-catalog`.

---

### K8a — Course 8 "Genres", part 1: Portrait, Street, Landscape

**What:** `09-genres/course.md` and 5 lessons (`portrait`, `street-ethics` (first), `street`, `landscape`,
`hyperfocal-distance` (camera)), 5 drills, three mini-capstones (3 shots each: Portrait, Street, Landscape).

**Needs first:** K8.0 merged (docs; the catalog already accepts mini-capstones). Q3 and Q5 use their defaults.

**Research needs:** hyperfocal distance on DX with the 16-50 (calculated from verified specs, with the method
cited); consent and etiquette sources, with no legal conclusions (Q3).

**`*` titles:** Ask first, Near to far. **Field test:** Fore-mid-back. **Branch:** `feat/content-course-8a`.
**Size:** L. **Status:** in review (PR link in §6).

---

### K8b — Course 8 "Genres", part 2: Night, Close-up, Wildlife

**What:** in `09-genres/`: 5 lessons (`night`, `interval-timer-time-lapse` (camera, `nikon-z30` tip),
`close-up`, `manual-focus-and-peaking` (camera), `wildlife-50-250` (camera)), 5 drills, three mini-capstones.
**Base:** `main` after K8a merges (shares `course.md`).

**Research needs:** interval timer and peaking d8 (verified); 50-250 minimum focus at 250 mm (shared with K2 —
resolve once); VR on a tripod at night; phone night and macro (link to K4b slugs if K4b has merged). Wildlife
ethics: keep distance; no baiting.

**`*` titles:** Peaking practice. **Field test:** Park safari or City at night. **Branch:**
`feat/content-course-8b`. **Size:** L. **Status:** in review (PR link in §6).

---

### K9 — Course 9 "Editing"

**What:** `10-editing/`: 5 lessons (`workflow-and-culling`, `jpeg-vs-raw`, `crop-and-straighten`,
`exposure-and-contrast`, `colour-grading`), 5 drills, capstone **Before/after 5, plus one preset**.

**Editor (Q2 default):** tool-agnostic steps; examples in the phone's built-in Photos editor and one free app
the researcher sources.

**Research needs:** whether SnapBridge transfers only JPEG / reduced size by default (verification required — it
changes the JPEG vs RAW lesson); Z30 RAW (NEF) plus JPEG settings; iPhone ProRAW is Pro-models only; which free
editor supports presets.

**`*` titles:** Cull cut, Same shot, two files. **Field test:** Fix the tilt. **Branch:**
`feat/content-course-9`. **Size:** M. **Status:** in review (PR link in §6).

---

### K10 — Course 10 "Final Project"

**What:** `11-final-project/`: 1 lesson (`planning-a-series`), drill **Shot list**, capstone **10-photo themed
project** (shot list first).

**Research needs:** low; planning a series and editing a set down to ten.

**`*` titles:** none. **Field test:** Shot list (desk drill — quick). **Branch:** `feat/content-course-10`.
**Size:** S. **Status:** in review (PR link in §6).

## 5. Execution Plan

**Estimated scope:** 51 lessons, 51 drills, 8 checkpoints, 15 capstones (9 course and 6 genre), 51 research
briefs, tip files where gear matters. 11 content PRs. Plus one small code PR, K8.0 (Q1).

**One subtask = one run of the content pipeline = one draft PR.** Each branches from `main` after L1 (K8b after
K8a). Course directories do not overlap, so every K PR can run in parallel; the limits are reviewer capacity and
the owner.

- **Order (waves):**
  - **Now:** briefs for wave 1. Before wave 1 writes lessons, fold any C0/C1 review lessons into the brief and
    authoring prompts.
  - **Wave 1 (after L1):** K2, K3, K4a, K4b — next in learner order and carrying most of the Z30 work.
  - **Wave 2:** K5, K6, K7 — briefs while wave 1 is in review.
  - **Wave 3:** K8.0 → K8a → K8b, K9, K10. K8.0 can run any time after L1.
  - Shared facts are resolved once: VR on a tripod (K4a → K5, K8b), 50-250 minimum focus (K2 → K8b), live
    histogram and highlight warning (K3 → K4a). The later brief cites the earlier brief's row.
  - Lessons link only to lessons already on `main`.
- **Owner field-test batches, after merge** (the bottleneck — one outing covers several merged courses):

  | Batch | PRs | One outing | Drills |
  |---|---|---|---|
  | A — daylight walk | K2, K3, K6 | late afternoon into golden hour | Distance dial, Walk around, Colour hunt |
  | B — park, camera | K4a, K5, K8b | a park with water and traffic | f/ ladder, Sharp car streaky street, Park safari |
  | C — evening, phone | K4b, K7 | dusk, phone only | Lock it, Ten frames one spot |
  | D — desk plus one walk | K8a, K9, K10 | home, then a short walk | Fix the tilt, Shot list, Fore-mid-back |

  A batch runs when all its PRs have merged, or a week after the first one merged, whichever comes first. The
  owner records drill, date and result per PR in the Execution Record; a failed drill gets a follow-up fix PR.
- **Cut from scope:** Colour Wheel and other decks (PRD 4); Android tip variants beyond sourced facts (Q4);
  signature exercises as standalone assignments (not in PRD 03 acceptance).
- **Cleanup owed:** move this Blueprint `upcoming/` → `current/` → `completed/`; update the gear research note's
  verification-required list as briefs resolve items.

## 6. Execution Record

[Left empty at authoring time. Filled during and after execution.]

**Run record:**

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| K2 | C1 | content-researcher ×3 | content-researcher ×3 | lesson-research, writing-lint-clean-markdown | — | 3 briefs; 50-250 min focus at 250 mm resolved (1.0 m, Nikon lens manual) |
| K2 | C2 | content-author | content-author | content-authoring, writing-lint-clean-markdown | 1 | 3 lessons, 5 assignments, 5 tips; content check green |
| K2 | C3 | content-reviewer | content-reviewer | content-review | 1 | 3 HIGH, 6 MEDIUM, 6 LOW → reworked in C2 |
| K2 | C3 | content-reviewer | content-reviewer | content-review | 2 | 0 HIGH, 1 MEDIUM (one phrase, fixed by orchestrating session), 8 LOW recorded |
| K3 | C1 | content-researcher ×7 | content-researcher ×7 | lesson-research, writing-lint-clean-markdown | — | 7 briefs (`light/`); shared histogram fact resolved in `dynamic-range-and-hdr` |
| K3 | C2 | content-author | content-author | content-authoring, writing-lint-clean-markdown | 0 | 7 lessons, 10 assignments, 11 tips; checks green |
| K3 | C3 | content-reviewer | content-reviewer | content-review, content-authoring | 0 | 3 HIGH, 5 MEDIUM, 7 LOW |
| K3 | C2 | content-author | content-author | content-authoring | 1 | all fixed; lessons extended to ~900 words |
| K3 | C3 | content-reviewer | content-reviewer | content-review, content-authoring | 1 | 2 HIGH, 5 MEDIUM, 8 LOW |
| K3 | C2 | content-author | content-author | content-authoring | 2 | all fixed |
| K3 | C3 | content-reviewer | content-reviewer | content-review, content-authoring | 2 | 0 HIGH, 1 MEDIUM, 6 LOW; MEDIUM fixed by orchestrator (see Deviations) |
| K4a | C1 | content-researcher ×7 | content-researcher ×7 (parallel) | lesson-research, writing-lint-clean-markdown | — | 7 briefs in `docs/research/lessons/exposure-camera/` |
| K4a | C2 | content-author | content-author | content-authoring, writing-lint-clean-markdown | 1 | course, 7 lessons, 7 drills, checkpoint, capstone, 7 `nikon-z30` tips |
| K4a | C3 | content-reviewer | content-reviewer | content-review, content-authoring | 1 | 0 HIGH, 6 MEDIUM, 6 LOW → rework |
| K4a | C2 | content-author | content-author | content-authoring | 2 | 6 MEDIUM and 3 LOW fixed |
| K4a | C3 | content-reviewer | content-reviewer | content-review, content-authoring | 2 | clean: 0 HIGH, 0 MEDIUM, 4 LOW |
| K4b | C1 research | content-researcher ×6 | content-researcher ×6 | lesson-research, writing-lint-clean-markdown | 1 | 6 briefs in `docs/research/lessons/exposure-phone/` |
| K4b | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 1–2 | 6 lessons, 6 drills, Night walk, Low-light 5, 6 `phone` tips |
| K4b | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 2 | Round 1: 4 HIGH, 9 MEDIUM; round 2: clean (4 LOW) |
| K5 | C1 research | content-researcher ×4 | content-researcher ×4 (parallel) | lesson-research, writing-lint-clean-markdown | — | 4 briefs in `docs/research/lessons/motion-and-sharpness/`, each with a Visuals section; VR on a tripod cited from K4a F4 |
| K5 | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 0 | course, 4 lessons, 4 drills, Freeze / blur, Speed, 4 `nikon-z30` and 4 `phone` tips, 4 photos |
| K5 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 1 | 2 HIGH, 6 MEDIUM, 6 LOW → rework |
| K5 | C1 research | content-researcher | content-researcher | lesson-research | 1 | replacement panning photo (SUV had a Ford badge) |
| K5 | C2 author | content-author | content-author | content-authoring | 1 | all round-1 findings fixed; panning photo swapped |
| K5 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 2 | 3 HIGH (cross-brief citations), 2 MEDIUM, 8 LOW; HIGH, MEDIUM and 4 LOW applied by orchestrator in the reviewer's wording (see Deviations) |
| K7 | C1 research | content-researcher ×4 (+1 follow-up) | content-researcher ×5 | lesson-research, writing-lint-clean-markdown | — | 4 briefs in `docs/research/lessons/seeing-and-storytelling/` (84 facts); follow-up replaced the clutter photo and corrected the henna note |
| K7 | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 1–2 | course, 4 lessons, 4 drills, Alphabet walk, A story in five, 1 `phone` tip, 9 Pexels photos; checks green |
| K7 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 2 | Round 1: 3 HIGH, 7 MEDIUM, 6 LOW; round 2: 0 HIGH, 1 MEDIUM (fixed by orchestrator, reviewer's wording), 7 LOW |
| K6 | C1 research | content-researcher ×4 | content-researcher ×4 (parallel) | lesson-research, writing-lint-clean-markdown | — | 4 briefs in `docs/research/lessons/colour/`; Z30 WB presets, Preset manual route and Picture Control names resolved |
| K6 | C1 research | content-researcher | content-researcher | lesson-research | 1 | missing facts: Z30 Preset manual slot route (F37–F39), Android grey copy after shooting (F42–F45) |
| K6 | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 0 | 4 lessons, 4 drills, Colour corner, One-colour series, 4 tips, 7 figures; checks green |
| K6 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 1 | 4 HIGH, 7 MEDIUM, 10 LOW → rework |
| K6 | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 1 | all HIGH and MEDIUM plus 3 upgraded LOW fixed |
| K6 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 2 | 1 HIGH, 0 MEDIUM, 9 LOW; HIGH fixed by orchestrator with the reviewer's wording (see Deviations) |
| K9 | C1 research | content-researcher ×5 (+2 follow-ups) | content-researcher ×5 (parallel) | lesson-research, writing-lint-clean-markdown | — | 5 briefs in `docs/research/lessons/editing/` (207 facts); follow-ups found the culling and clipped-window photos; SnapBridge item confirmed from start-here F12–F17 |
| K9 | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 0 | course, 5 lessons, 5 drills, Before/after 5 plus one preset, 5 `nikon-z30` and 5 `phone` tips, 9 figures; checks green |
| K9 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 1 | 2 HIGH, 6 MEDIUM, 13 LOW → rework |
| K8a | C1 research | content-researcher ×5 | content-researcher ×5 (parallel) | lesson-research, writing-lint-clean-markdown | — | 5 briefs in `docs/research/lessons/genres/` (212 facts), Commons CC0 / CC BY 4.0 photos only; 16-50 minimum focus resolved from the lens manual |
| K8a | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 0 | course.md, 5 lessons, 5 drills, 3 mini-capstones, 5 `nikon-z30` and 4 `phone` tips, 6 photos; checks green |
| K8a | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 1 | 3 HIGH, 6 MEDIUM, 11 LOW → rework |
| K8a | C1 research | content-researcher | content-researcher | lesson-research | 1 | reconciled cross-brief rows (16 mm minimum focus, distance scale, portrait consent → street-ethics F15) |
| K8a | C2 author | content-author | content-author | content-authoring | 1 | all HIGH/MEDIUM and 9 LOW fixed |
| K8a | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 2 | 1 HIGH, 2 MEDIUM, 8 LOW; HIGH, MEDIUM and 5 LOW applied by orchestrator in the reviewer's wording (see Deviations) |
| K9 | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 1 | all HIGH and MEDIUM plus 11 LOW fixed |
| K9 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 2 | 1 HIGH, 2 MEDIUM, 7 LOW; HIGH, MEDIUM and 2 LOW applied by orchestrator in the reviewer's wording (see Deviations) |
| K8b | C1 research | content-researcher ×5 (+1 photo pass) | content-researcher ×6 (parallel) | lesson-research, writing-lint-clean-markdown | — | 5 briefs in `docs/research/lessons/genres/` (180 facts); Z30 interval timer, Time-lapse video, d8 Focus peaking, Long exposure NR, animal detection (dogs and cats only) resolved from the Nikon manual; 50-250 min focus and VR on a tripod cited from K2 F1 and K4a F4; photo pass found Commons CC0 / PDM / CC BY 4.0 candidates |
| K8b | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 0 | provisional `course.md`, 5 lessons (06–10), 5 drills, 3 mini-capstones, 5 `nikon-z30` and 2 `phone` tips, 7 figures, 4 embeds; checks green |
| K8b | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 1 | 3 HIGH, 5 MEDIUM, 9 LOW → rework |
| K8b | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 1 | all HIGH, MEDIUM and LOW fixed |
| K8b | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 2 | 1 HIGH, 3 MEDIUM, 9 LOW; HIGH, MEDIUM and 2 LOW applied by orchestrator in the reviewer's wording (see Deviations) |
| K10 | C1 research | content-researcher | content-researcher | lesson-research, writing-lint-clean-markdown | — | 1 brief in `docs/research/lessons/final-project/` (34 facts); four CC0 Commons shutter photos, viewed and checked by the orchestrator |
| K10 | C2 author | content-author | content-author | content-authoring, writing-lint-clean-markdown | 0 | course, 1 lesson, Shot list, 10-photo themed project, 1 `nikon-z30` and 1 `phone` tip, 4 figures; checks green |
| K10 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 1 | 3 HIGH, 2 MEDIUM, 8 LOW → rework |
| K10 | C2 author | content-author | content-author | content-authoring | 1 | all HIGH and MEDIUM plus 5 LOW fixed |
| K10 | C3 review | content-reviewer | content-reviewer | content-review, content-authoring | 2 | clean: 0 HIGH, 0 MEDIUM, 3 LOW |

**Quality gates** — passed / failed / not run (with reason)

| Gate | Command | Result |
|---|---|---|
| Checks | `./run checks` | K4a: passed (486 tests; content check 1 course, 7 lessons, 9 assignments, 7 tips); K2: passed (602 tests; content check after merging main: 3 courses, 16 lessons); K3: passed (602 tests; content check after merging main: 4 courses, 23 lessons); K6: passed (1202 tests; content check 7 courses, 45 lessons, 59 assignments, 56 tips); K5: passed (1202 tests; 7 courses, 45 lessons, 59 assignments, 60 gear tips); K9: passed (1733 tests; 10 courses, 58 lessons, 77 assignments, 75 gear tips), `./run docs:check` 0 issues; K8b: passed (2520 tests; 11 courses, 63 lessons, 85 assignments, 82 gear tips), `./run docs:check` 0 issues; K10: passed (2520 tests; 11 courses, 59 lessons, 79 assignments, 77 gear tips), `./run docs:check` 0 issues |
| Content review | `content-reviewer` findings table | K4a: clean after round 2; K2: no HIGH or MEDIUM after round 2; K3: 0 HIGH, 0 MEDIUM open after round 2; K6: 0 HIGH, 0 MEDIUM open after round 2; K5: 0 HIGH, 0 MEDIUM open after round 2 (orchestrator applied the reviewer's wording); K9: 0 HIGH, 0 MEDIUM open after round 2 (orchestrator applied the reviewer's wording); K8b: 0 HIGH, 0 MEDIUM open after round 2 (orchestrator applied the reviewer's wording); K10: clean after round 2 |
| Owner field test (after merge) | drill, date, result and any fix PR, per course | K2: Distance dial, batch A — pending; K3: Walk around, batch A — pending; K6: Colour hunt, batch A — pending; K7: Ten frames, one spot, batch C — pending; K5: Sharp car, streaky street, batch B — pending; K9: Fix the tilt, batch D — pending; K8b: Park safari (or City at night), batch B — pending; K10: Shot list, batch D — pending |

**Revisions:**

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| K3 1 | Untraced metering claim; phone claims stated for all phones; AE/AF Lock from a verification-required row | HIGH | content-author | `05-silhouettes.md`, phone tips |
| K3 1 | `reading_minutes` 5–7 on ~400-word lessons | MEDIUM | content-author | all 7 lessons |
| K3 1 | Camera-only steps unlabelled; fallback contradicts constraint; self-check not answerable from photo; untraced "even" | MEDIUM | content-author | lessons 03, 05, 06; 3 assignments |
| K3 2 | "No histogram on a phone"; "cloud mutes both effects" untraced | HIGH | content-author | lessons 03, 06 |
| K3 2 | Jargon unglossed; side-on fallback unworkable; "works without compensation" promise | MEDIUM | content-author | lessons 02, 04–07; window-test |
| K3 3 | "On a phone, you tell the phone where to measure by tapping" overclaims Samsung | MEDIUM | orchestrator (reviewer's wording) | `05-silhouettes.md` |
| K4a 1 | Compensation said to work in M with Auto ISO off | MEDIUM | content-author | `assignments/one-scene-a-s-m-motion-pair.md` |
| K4a 1 | Auto ISO minimum shutter not scoped to P and A | MEDIUM | content-author | `04-iso-and-noise.md` |
| K4a 1 | Histogram self-check not answerable from the photo | MEDIUM | content-author | `assignments/bright-and-dark.md` |
| K4a 1 | Live screen assumed to preview exposure in S | MEDIUM | content-author | `assignments/freeze-flow.md` |
| K4a 1 | Preview tip implied unverified live DoF behaviour | MEDIUM | content-author | `tips/exposure-camera/aperture-and-dof.md` |
| K4a 1 | Zoom tip rested on an unverified aperture fact | MEDIUM | content-author | `tips/exposure-camera/manual.md` |
| K4b 1 | Unsourced claims removed (macro view change, night total darkness, Preserve Settings, "Android has no Live Photo") | HIGH | content-author | `content/courses/05-exposure-phone/`, phone tip |
| K4b 1 | Lens-switch scope, Live Photo timing and on-switch, shot count, self-checks, hard mode, bokeh gloss | MEDIUM | content-author | `content/courses/05-exposure-phone/` |
| K5 1 | Panning photo showed a Ford badge; Action Pan claimed for every Pixel 6 and later | HIGH | content-researcher, content-author | `03-panning.md`, `public/lessons/motion-and-sharpness/` |
| K5 1 | Pixel burst and pan branches, Night mode mover, "few seconds" scope, echoed phrasing, thin burst lesson | MEDIUM | content-author | lessons 01–03, 3 assignments, phone tips |
| K5 2 | Facts cited only in a sibling brief (ISO trade, small screen hides softness, Z30 self-timer steps) | HIGH | orchestrator (reviewer's wording: cut or point to the sibling tip) | `04-getting-sharp-shots.md`, `01-blur-vs-shake.md`, Z30 blur-vs-shake tip |
| K5 2 | Burst pointer in the pan drill; tap to focus stated for all phones | MEDIUM | orchestrator (reviewer's wording) | `sharp-car-streaky-street.md`, `04-getting-sharp-shots.md`, `pin-sharp-checklist.md` |
| K7 1 | Unsourced Night-mode icon position, "easiest to reach" reason, "a story needs no face" as fact | HIGH | content-author | phone tip, lessons 02, 04 |
| K7 1 | Zoom attribution, odds scope, no clutter image, henna note, Alphabet walk rules, night-safety line | MEDIUM | content-author / content-researcher | lessons 01–03, assignments, sequences brief |
| K7 2 | Alphabet walk: what to do with a missing letter at 60 minutes | MEDIUM | orchestrator (reviewer's wording) | `assignments/alphabet-walk.md` |
| K6 1 | Red-door photo showed a house-name plaque and number | HIGH | orchestrator (crop), content-author (credit) | `public/lessons/colour/colour-accent-red-door.webp`, `04-colour-as-subject.md` |
| K6 1 | Poppies-merge-in-grey caption unchecked | HIGH | orchestrator (grey check in brief), content-author | `03-tonal-vs-colour-contrast.md` |
| K6 1 | Z30 "press J" (no J button) | HIGH | content-author | `gear/nikon-z30/tips/colour/tonal-vs-colour-contrast.md` |
| K6 1 | Blue/orange impossible on phones with no WB control | HIGH | content-author | `02-white-balance.md`, `blue-orange.md`, phone WB tip |
| K6 1 | Photographic Styles scope, iPhone version wording, "phones have no equivalent", missing Preset manual route, Android grey route, editing the lesson image, feelings self-check | MEDIUM | content-author | `07-colour/`, Z30 and phone tips |
| K6 2 | "Newer iPhones name their styles differently" from a verification-required row | HIGH | orchestrator (reviewer's wording) | `gear/phone/tips/colour/white-balance.md` |
| K9 1 | "Rescue more photos than any other edit" and "HEIF is the default on many iPhones" untraced | HIGH | content-author | `03-crop-and-straighten.md`, `02-jpeg-vs-raw.md` |
| K9 1 | Copy Edits called a saved look; Z30 custom Picture Control as an after-the-fact route; which-questions in self-checks; five-star claim; phone dark-shot route; "live" Snapseed histogram | MEDIUM | content-author | capstone, `same-shot-two-files.md`, `01-workflow-and-culling.md`, phone exposure tip |
| K9 2 | "Copy Edits does not store it" from a verification-required row | HIGH | orchestrator (reviewer's wording) | `before-after-5-plus-one-preset.md` |
| K9 2 | Z30 capstone order impossible (RAW processing needs RAW, retouched copies are JPEG); "tip box shows how" sent phone learners to the Z30 route | MEDIUM | orchestrator (reviewer's wording) | capstone, `04-exposure-and-contrast.md`, `lift-it.md` |
| K8b 1 | Close-up image and text mismatch (monarch shows background blur, not a thin zone); untraced 16-50 distances, viewfinder and ISO AUTO sentences in Z30 tips | HIGH | content-author | `08-close-up.md`, Z30 close-up and interval tips |
| K8b 1 | Exposure smoothing advice; phone timer and exposure gaps; park-safari stress cue and self-check; coin-size claim | MEDIUM | content-author | `07-interval-timer-time-lapse.md`, `city-at-night.md`, `night-capstone.md`, `park-safari.md`, `08-close-up.md` |
| K8b 2 | Monarch caption made an untraced optics claim | HIGH | orchestrator (reviewer's wording) | `08-close-up.md` |
| K8b 2 | Phone constraint iPhone-only; Timer walk never says Auto ISO off; night tip compensation does nothing in M with Auto ISO off | MEDIUM | orchestrator (reviewer's wording) | `city-at-night.md`, `night-capstone.md`, `timer-walk.md`, `07-interval-timer-time-lapse.md`, Z30 night tip |
| K10 1 | Snapseed batch looks stated for all phones (F27 is iPhone only); unsourced Photographic Styles menu location | HIGH | content-author | `gear/phone/tips/final-project/planning-a-series.md` |
| K10 1 | Second-opinion sentence close to the Shotkit source | HIGH | content-author | `01-planning-a-series.md` |
| K10 1 | Shot list photo could show street names or an address; capstone self-check asked about a feeling | MEDIUM | content-author | `shot-list.md`, `10-photo-themed-project.md` |

**Deviations from plan:**

- K2: `tests/unit/learning/catalog-loader.test.ts` real-content test now matches `/\d+ courses/` (it asserted
  `0 courses` and broke once any course existed); same edit in every K PR.
- K2: added `phone` tips for wide-angle-distortion and subject-background-distance (sourced iPhone / Pixel
  differences).
- K3: an L1 test asserted the real `content/` had `0 courses`; made count-agnostic
  (`tests/unit/learning/catalog-loader.test.ts`) so a course can land. The identical edit landed first with K4b and K4a.
- K3: the round-2 MEDIUM was a scope overclaim with no rounds left. The K3 session applied the reviewer's exact
  wording; no third review ran.
- K4a: *f/ ladder* keeps its title but drops f/4 at 250 mm, which the 50-250 cannot reach (f/6.3 at 250 mm). Base drill: widest aperture at a fixed zoom, then f/8, f/16; hard mode: f/6.3, f/8, f/16 at 250 mm. Owner checks at field test.
- K4a: `tests/unit/learning/catalog-loader.test.ts` no longer pins the real catalog to `0 courses` (same edit in every K PR).
- K4a: *f-stop story* had no definition; defined as one scene in three apertures, zoom fixed, one caption each.
- K5: round 2 left 3 HIGH and 2 MEDIUM with no rounds left. All were scope or citation fixes with exact wording from the
  reviewer; the K5 session applied that wording (cutting the untraced sentences rather than adding brief rows), as in
  K3. No third review ran.
- K5: the panning photo is a tram, not a car (no unbranded car pan under an allowed licence); the drill keeps its
  title. Blur vs shake ships one photo: no camera-shake photo exists under an ADR 0023 licence, so the drill has
  learners make their own.
- K5: *Peak moment* had only a title; defined as a burst through one short action, keeping the peak frame. Owner
  checks the `*` title and design at field test.
- K6: the round-2 HIGH was one unsourced clause with no rounds left; the orchestrator applied the reviewer's exact
  wording, as in K3. No third review ran.
- K6: orchestrator decisions where the curriculum was silent (owner to confirm at field test): painters' wheel pairs
  plus one line that screen wheels differ; Pairs split 2 complementary + 2 analogous; *one colour, one street* is
  Colour hunt's hard mode; Blue/orange phone route without a WB control is one subject in three kinds of light on
  Auto; *Colour corner* defined as three shots from one corner (accent, complementary pair, tonal-contrast frame).
- K6: the orchestrator cropped the red-door photo (plaque removed, `modified: cropped`) and checked a grey copy of
  the poppy photo by eye; both recorded as "Orchestrator check" notes in the briefs.
- K6: three round-1 LOWs (untraced course intro claim, RGB triad example, wrong shutter count) were upgraded and
  fixed in the same rework.
- K9: round 2 left 1 HIGH and 2 MEDIUM with no rounds left; all were wording or scope fixes with the reviewer's exact
  wording, applied by the orchestrator as in K3, K5 and K6. No third review ran.
- K9 orchestrator decisions (owner to confirm at field test): Snapseed is the one free app across the course (phone
  only, fed JPEGs; no NEF claim); NX Studio is the free desktop RAW route and in-camera Retouch the no-computer route;
  Same shot, two files has a no-RAW phone fallback inside the drill; no claim about Photo Academy upload formats;
  capstone `shots_required: 10` (five pairs); *Cull cut* and *Same shot, two files* keep their titles.
- K9: the crop pair is a derivative made by the orchestrator with sharp (rotate 4°, centred crops) from one level
  Unsplash photo, credited `cropped` with a caption saying the tilt was added; the other pairs are separate source
  files (dome levels stretch and DOCUMERICA cast correction, both uploaded by their authors). The figure schema's
  `modified` has no `edited` value, so tonal or colour derivatives were avoided. Every photo was viewed and recorded
  in an "Orchestrator check" note in its brief.
- K9: `content/courses/10-editing/course.md` takes order 10; order 9 stays free for Genres (`09-genres`).
- K8a: the round-2 HIGH (portrait caption claim) and 2 MEDIUM (street capstone hard mode, landscape capstone
  self-check) were applied by the orchestrator in the reviewer's exact wording; no third review ran.
  `node_modules` was synced with `./run npm ci` from the committed lockfile (main had added `yaml`); no dependency
  change.
- K8b: round 2 left 1 HIGH and 3 MEDIUM with no rounds left; all were wording fixes with the reviewer's exact wording,
  applied by the orchestrator as in K3, K5, K6 and K9 (plus a sibling row, interval F39 citing night F11). No third
  review ran.
- K8b: photos limited to Commons CC0, PDM (US-government works and one self-released PD file) and CC BY 4.0, stricter
  than ADR 0023 (owner instruction for this run); no Pexels or Unsplash. Vienna street candidate rejected (readable
  shop sign, parked cars). Every photo viewed by the author and the reviewer.
- K8b: K8a ran in parallel and owns `09-genres/course.md` and lessons 01–05. After K8a merged, K8b took its
  `course.md`, widened the summary to all six genres and appended one Night, Close-up and Wildlife paragraph.
- K8b orchestrator decisions (owner to confirm at field test): *Timer walk* is a fixed-spot interval run with
  Time-lapse video (5 s, 480 intervals, about 40 minutes), not the signature exercise of the same name; *Tiny world*
  has five explicit focus positions and Focus shift shooting as capture-only hard mode; VR on a tripod keeps the K4a
  F4 framing (test both); lessons name the phone lessons in Exposure: phone instead of linking (`docs:check` reads
  `/learn/...` as a file path).
- K10: `content/courses/11-final-project/course.md` takes order 11. Orchestrator decisions (owner to confirm at
  field test): the desk drill's Shot is a photo or screenshot of the written list (`shots_required: 1`, precedent
  `first-transfer`); the capstone defaults to objects and places, people optional with general etiquette and a
  "not legal advice" line (Q3); no house numbers, addresses or plates is a project rule, not a sourced fact;
  "avoid photographing children you do not know" is cautious author wording; fixing Z30 white balance and
  Picture Control for a series is labelled a suggestion, not a Nikon rule. The figure is four Daderot CC0 shutter
  photos from different days, described as an example set, not a planned ten-photo series. The orchestrator viewed
  all four (and two backups, deleted) and recorded an "Orchestrator check" note in the brief.
- K10 has no Genres dependency: the capstone covers only `final-project/planning-a-series`.

**Findings not acted on:**

- K7 round-2 LOWs: fixed-lens point only in Misconceptions (W1); "gear tip box" wording for Z30 learners (W2); F7 paragraph close to brief wording (W3); tilt vs orientation lists (T1); crosshairs need iOS 14 (P1); "change your angle" not in F15 (J1); jigsaw self-answer (I1).
- K7 orchestrator decisions (owner may override): garage clutter photo dropped (readable brands), jigsaw pieces used instead; pottery medium frame kept (hands with henna, no face); drill mechanics and counts are course design, not sourced; no "five-shot method" claim (origin unverified).

- K2 (LOW, recorded): phone 2x-button wording vs F14; no 0.5x-vs-1x hard-mode option for phones without a tele
  lens; no "look behind you" cue when stepping back; lens change for the 250 mm shot not stated; capstone
  background option does not say to keep your own distance; iPhone Grid/Level and Lens Correction (F17, F18)
  single-source, confirm in the field test; long lines after edits.
- K2 owner checks: Layered tele on phones without a tele lens (says it needs one); `reading_minutes` held at the
  schema minimum 5 for ~2–3 minute lessons; `*` titles Lean test and Distance dial kept as in curriculum.md.
- K3 round-2 LOWs: shade-darker wording (L1), blue-hour self-check wording, sun-vs-shade example wording, no Window
- K5 round-2 LOWs: S mode row not cited in the getting-sharp-shots brief; "learn the beat" is advice; "Could a
  stranger tell" self-check is a judgement; capstone "swap" target unstated; phone panning tip follows Google's list
  order; tram emblem unreadable at 1600 px. Pexels author profile URLs were built from relative links (curl got 403).
  No closest-focus number at 250 mm in the brief, so the drill says "step back until the lens focuses".
  test route for phones without a brightness control, eye-safety line generalised from the Z30 manual, test regex
  also matches `0 courses`.
- K6 LOWs, recorded: snow pair is 599 px and the brief's `resized` is stale (file is original size, `none`);
  `User:Bautsch` author URL not opened; overcast-saturation row labelled verification required though the lesson
  only says "compare"; Z30 preset names used in the shared trick section; "switch back to Standard" assumes the
  default; drill and fix advice that is author inference; Photographic Styles steps not copied into the WB brief;
  scrawled marks on the yellow-wall shutter (no brand or place).
- K6 pending embeds (V3/V4 or later): `colour-wheel`, `white-balance-kelvin`, `colour-grey-toggle`,
  `saturation-compare`.
- K9 round-2 LOWs: jpeg-vs-raw histogram line traced only to the sibling exposure brief F1; the Z30 no-computer route
  cannot apply the same edit to the in-camera JPEG; "harder to judge" reason not in the brief; `plant-after`
  author_url points at Sequeira's Wikidata page only; iPhone Favorite steps from the iOS 14 guide.
- K9 owner checks: `pdm` for the US-government DOCUMERICA pair (PD-USGov-EPA on the page); iPhone tool names and
  Snapseed save-a-Look steps on a real device; rose frames' sharpness at 100 percent. People: two or three workers
  as specks in the DOCUMERICA pair, not identifiable; no other people.
- K9 pending embeds (optional): `contact-sheet-cull`, `crop-and-rotate`, `tone-sliders`, `saturation-compare`.
- K10 round-2 LOWs: uneven line wrapping in the lesson and the Shot list brief; Shot list self-check 3 needs the
  learner's knowledge of their area. K10 withheld verification-required rows F17 (hesitation rule), F32 (children),
  F33 (GPS in metadata), F34 (house numbers). Owner checks: the desk-drill Shot, the children line, iPhone
  Photographic Styles on a real device.
- K8a findings not acted on: the shutter-speed embed 1/4 s copy ("flow shot in your drill") is course-specific
  (`src/domains/learning/domain/shutter-speed.ts`); the aperture-dof f/16 copy ("enough to keep a landscape
  sharp") sits awkwardly beside the f/8 to f/11 advice; briefs record retrieved 2026-10-16 while credit records say
  2026-10-17 (download date); street F16 and hyperfocal F20 disagree on a Z30 manual focus distance indicator (no
  lesson states either); older briefs (composition/layering F13, lenses-and-perspective/wide-angle-distortion F15,
  motion-and-sharpness/getting-sharp-shots F8) still say Nikon gives no 16 mm minimum focus figure; the
  wait-for-it hard mode is an addition the curriculum does not define (owner's call).
- K8a owner checks: `*` titles Ask first and Near to far; identifiable-person exceptions (Wessel Couzijn CC0 press
  portrait, `author_url` is the Commons file page; street cloister image A, one partly visible side face); field
  test Fore-mid-back in batch D.
- K8b round-2 LOWs: Z30 close-up tip bullet renamed Magnification (applied); "breathe out and press gently" is a
  phone row applied to both; squirrel fills the frame while the lesson says expect small animals; night uses the
  brief's second candidate only.
- K8b owner checks: `pdm` for the self-released thistle (PD-self); inferred author URLs for Niestrój and NASA; the
  ISS photo's readable "JAPAN" module label; *Timer walk* name reuse; `close-up-capstone` is `device: any` but covers
  the camera-only manual-focus lesson; Z30 interval count (480) and battery life during a 40-minute run.
- K8b withheld (verification required in briefs): Time-lapse video frame rates other than 24p, peaking colours and
  default level, peaking while magnified, VR Sport on the 50-250, iPhone burst gesture, nesting dates.

**PR:** K3 — #26 (draft); K4a — #22; K7 — #41 (draft); K9 — #50; K8a — #70; K8b — #71; K10 — #72
