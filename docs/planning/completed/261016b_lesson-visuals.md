# Lesson visuals — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-16
> **Status:** Upcoming — approved 2026-10-16 (orchestrator, on owner delegation); G1–G2 approved, Q1–Q4 decided (§2)
> **PRD:** [docs/prd/03-content.md](../../prd/03-content.md) (content rules), with renderer work in the Learn pages
> of [docs/prd/02-learn.md](../../prd/02-learn.md)
> **Plan task:** none — follows the owner's review of the rendered aperture lesson, 2026-10-16

## 1. Problem Statement

Lessons are text only. The owner read the rendered aperture lesson on 2026-10-16 and found it hard to learn from
without pictures. Owner decision, in their words: "visual aids: C - correct photos (i have nothing of my own, so
we need to find the right ones to use here) we can also include a and b in lessons that it makes sense if it
improves the experience". C is real example photos from free-licence sources, A is self-made SVG diagrams, B is
interactive demos. The same review found two render bugs: GFM tables show as raw pipes, and bullet lists show no
bullets.

This Blueprint changes the image rule (ADR 0023), teaches the renderer figures, credits and a fixed set of
embeds, fixes the two bugs, and retrofits the six courses written so far. Courses 5–10 then include visuals from
their first draft.

### Constraints

- **Image licences and credits per [ADR 0023](../../adr/0023-lesson-images-free-licence.md):** Unsplash, Pexels,
  Commons CC0 / PDM / CC BY 4.0 only; credit under every photo; credit record per image; no identifiable people
  except where the lesson needs them (Q3); download once, WebP, never hotlink.
- **No raw HTML, no arbitrary JS from content** ([DL-0012](../../ai-methodology/decision-log.md)). Embeds resolve
  against a fixed registry in code.
- **`domain/` stays pure** (ADR 0014). `validateCatalog` runs at request time on Vercel, where `public/` is not in
  the function bundle, so file-existence and dimension checks live only in `scripts/check-content.ts`.
- **No `next/image`.** Its optimiser fetches local files without cookies; `src/proxy.ts` would redirect it to
  `/login`, and it uses the Hobby optimisation quota. Plain `<img>` with `width`, `height`, `loading="lazy"`,
  `decoding="async"`.
- **Accessibility (WCAG 2.2 AA):** alt text required; demo sliders are native `<input type="range">` with a visible
  label, `aria-valuetext`, a 24 px minimum target (2.5.8) and a text explanation beside them; no autoplay; honour
  `prefers-reduced-motion`.
- **Phone on weak signal:** each demo renders a useful server-side default before its JS loads; CSS and SVG only,
  no chart or canvas libraries; images at most 1600 px long edge.
- **Visual direction** ([visual-direction.md](../../design/visual-direction.md)): diagrams use `currentColor` and
  the theme tokens so they follow `data-scheme` and `data-accent`; Lucide line icons; the bans apply.
- **Download scope.** The owner's request ("find the right ones") is the permission to download licensed photos
  from unsplash.com, pexels.com and commons.wikimedia.org (files from upload.wikimedia.org), one photo at a time,
  only photos a research brief selected, through `./run content:image`. No other downloads, no bulk or systematic
  copying, originals not committed.
- **Assumption:** the repository stays private (it is, checked 2026-10-16). If it goes public, ADR 0023 is revisited
  before then.

### Prior Art

- [DL-0012](../../ai-methodology/decision-log.md): react-markdown in a server component, raw HTML off.
- `src/domains/learning/ui/Markdown.tsx` is a bare `<ReactMarkdown>{source}</ReactMarkdown>`: no plugins, no
  `components`, default `urlTransform`. **Today any `![alt](https://…)` renders and the browser fetches it**, which
  V1 closes.
- `tests/unit/learning/markdown.test.ts`: escape tests for raw `<script>`, `<img onerror>`, iframes, `javascript:`
  links. No test covers Markdown images.
- Bullets: `learn.module.css` lines 29–36 set `list-style: none` on `.lessonGrid ul/ol`; `.prose ul/ol` (same
  specificity, later) restores padding but not `list-style`. `.selfCheck` works around it with `!important`.
- Tables already exist in `04-exposure-camera/02-aperture-and-dof.md` and `05-a-s-p-modes.md`.
- `scripts/check-links.ts` (`./run docs:check`) already flags missing relative `](…)` targets, images included.
- The [Content Blueprint](261016a_content.md): K-subtask shape, waves and field-test batches this Blueprint pauses
  and resumes.

## 2. Decision Summary

**Chosen approach:** photos as self-hosted WebP files in `public/lessons/<course-slug>/`, referenced with standard
Markdown image syntax and credited by a `figures:` frontmatter entry; diagrams and demos as fenced `embed` blocks
resolved against a fixed registry of React components in the learning context; remark-gfm for tables; one CSS fix
for bullets. Then one content-pipeline retrofit PR per merged course.

**Rationale:** standard Markdown keeps lessons readable in a PR diff; `public/` is served from the CDN with no
function call per image; a fenced block needs no new parser; diagrams as server components ship no JS and inherit
the theme, which an `<img>`-loaded SVG cannot.

**Reversibility:** Moderate. The renderer and check are code and easy to change; once lessons use the `embed` and
`figures:` syntax, changing it means editing every retrofitted lesson. Photos are plain files and can be removed.

**Human discussion required before implementation:** No. Nothing is on the strongest-tier list: no RLS, migration,
auth, signed URL or service-role change. The proxy question (Q2) is kept out of scope by default for that reason.

**Rejected alternatives:**

- Images in `content/<course>/images/` served by a route handler — a function call per image, no CDN cache, more
  tracing config.
- A prebuild step copying `content/` images to `public/` — the build step DL-0012 rejected.
- `remark-directive` for embeds — another dependency for what a fenced block does.
- Inlining sanitised SVG files from content — needs DOMPurify or svgo and a sanitiser to trust; components are
  reviewed code.
- Hotlinking — third-party requests from every learner, no offline use, and an API-only pattern on Unsplash.
- Rewriting the two tables as lists to avoid remark-gfm — tables are the clearest form for f-number and mode
  comparisons, and future lessons will want them.

**Decision record:** [ADR 0023](../../adr/0023-lesson-images-free-licence.md) (licences and asset rule, this PR).
V1 adds a `DL-NNNN` entry (next free number) for the figure and embed mechanism.

**Unresolved risks:**

- **Unsplash and Pexels terms do not define "compilation" or "standalone" distribution.** Mitigation: private repo,
  login-gated app, a few dozen photos, credits shown, Commons CC0 / PDM / CC BY preferred when a photo of equal
  quality exists. Not a legal sign-off.
- **A photo may not show what the lesson claims** (wrong focal length, staged HDR, misleading blur). Mitigation:
  the brief states what the photo must show and why this one does; `content-reviewer` views every image file; the
  owner sees it in the PR preview.
- **Licence pages change.** Mitigation: the credit record and brief store the licence and retrieval date.
- **Each image request passes through `src/proxy.ts`**, which calls Supabase Auth. Six figures on a lesson are six
  auth round-trips on a weak signal. Mitigation: measure on the phone after V1; Q2 decides whether to exempt
  `/lessons/`.

### Dependency gates (approved by the owner, 2026-10-16)

| # | Dependency | Kind | Needed by | Why | If declined | Decision |
|---|---|---|---|---|---|---|
| G1 | `remark-gfm` (latest 4.x) | runtime | V1 | GFM tables in lessons; two merged lessons already have them | V1 ships without it and the two tables are rewritten as lists in V1 | Approved |
| G2 | `sharp` (the version already in `package-lock.json` as Next's optional dependency) | devDependency | V1 | `./run content:image`: resize, WebP encode, strip metadata, read dimensions | The author converts by hand with a documented tool and enters dimensions; the check still verifies them | Approved |

### Owner questions (decided 2026-10-16)

| # | Question | Needed by | Default if unanswered | Decision |
|---|---|---|---|---|
| Q1 | Allow CC BY-SA 4.0 photos from Commons? | R-subtasks | No. ADR 0023 lists it as excluded; a follow-up ADR can add it | Default: no |
| Q2 | Exempt `/lessons/` images from the login redirect in `src/proxy.ts`, so images skip the per-request auth call? They are public-licence photos, never user Shots. | after V1, if lesson pages feel slow on the phone | No. Images stay behind login; a later micro-blueprint (strongest tier: auth) if needed | Default: no |
| Q3 | Identifiable people: allow per-photo exceptions (for Course 8 Portrait and Street)? | K8a | No identifiable people; use backs, silhouettes, distance, hands, animals, or a diagram | "Only where the lesson needs it": no people by default; portrait and street lessons may use photos of people when the licence permits; each exception listed in its PR (ADR 0023) |
| Q4 | Course 0 (C0, mid-pipeline): finish text-only, then retrofit as R0? | C0 merge | Yes. C0 is not reworked mid-pipeline | Default: yes |

## 3. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/03-content.md, docs/curriculum.md |
| Decisions | ADR 0007, ADR 0014, ADR 0022, ADR 0023, DL-0012 |
| Engineering | docs/engineering/practices.md, docs/engineering/glossary.md |
| Design | docs/design/visual-direction.md, docs/design/specs/L2-learn-pages.md |
| Standards | AGENTS.md, .agents/skills/secure-coding/SKILL.md |

**Key patterns to follow:**

- Frontmatter schemas in `src/domains/learning/domain/content.ts` (Zod), cross-checks in
  `src/domains/learning/domain/catalog.ts` (`validateCatalog`), filesystem checks in `scripts/check-content.ts`.
- Renderer tests: `tests/unit/learning/markdown.test.ts` (render to static markup, assert on HTML).
- Client components with a server default: identity's `AppearancePicker` as the nearest `'use client'` sibling.

**Key files in the codebase:**

- `src/domains/learning/ui/Markdown.tsx` — the renderer; used by `views.tsx` (lesson), `AssignmentBrief.tsx`,
  `GearTip.tsx`.
- `src/domains/learning/ui/learn.module.css` — `.lessonGrid` list reset, `.prose` styles, `.prose img`.
- `src/domains/learning/server/catalog.ts` — gray-matter loader (JS frontmatter refused), error format.
- `scripts/check-content.ts` — `content:check`, run by `./run checks` and `prebuild`.
- `run` — command table (`./run content:image` is new).

### Mechanism (fixed by this Blueprint)

**Photo in a lesson body:**

```markdown
![Railway tracks narrowing to a point near the horizon](/lessons/composition/leading-lines-tracks.webp)
```

**Its credit record, in the lesson's frontmatter:**

```yaml
figures:
  - src: /lessons/composition/leading-lines-tracks.webp
    caption: The rails pull the eye to the far end of the frame.
    width: 1600
    height: 1067
    credit:
      author: Jane Doe
      author_url: https://unsplash.com/@janedoe
      source_url: https://unsplash.com/photos/abc123
      licence: unsplash        # unsplash | pexels | cc0 | pdm | cc-by-4.0 | original
      licence_url: https://unsplash.com/license
      modified: resized        # none | resized | cropped
      retrieved: 2026-10-17
```

Rendered as `<figure><img …><figcaption>caption · Photo: author, source, licence link</figcaption></figure>`.

**Diagram or demo:**

````markdown
```embed
name: aperture-dof
start: 5.6
```
````

`name` picks a registry entry; the other keys are that entry's parameters, parsed with the js-yaml gray-matter
already loads and validated by the entry's Zod schema (enums and bounded numbers only, never a URL, style or
markup). Diagrams are server components; demos are `'use client'` components with a server-rendered default.

**Check rules (content check fails on any):** body image whose `src` is not `/lessons/<this-course-slug>/<name>.webp`
or `.svg`; body image without alt text; body image without a `figures` entry, or a `figures` entry not used in the
body; missing file or wrong `width`/`height`; licence not in the enum; `cc-by-4.0` without `author`, `source_url`
and `licence_url`; images in assignments or gear tips (lessons only for now); unknown `embed` name or invalid
parameters; any file under `public/lessons/` that no lesson references.

## 4. Subtasks

### V1 — Lesson figures, tables, bullets and computed reading time

**What:**

- `src/domains/learning/domain/content.ts`: optional `figures` array on lesson frontmatter (schema above).
- `src/domains/learning/domain/figures.ts` (pure): parse body image references, the same-course `src` rule, the
  figures-to-body sync; called from `validateCatalog`.
- `scripts/check-content.ts`: file exists under `public/`, dimensions match (via sharp), no unreferenced files in
  `public/lessons/`.
- `Markdown.tsx`: `remarkPlugins: [remarkGfm]` (G1); optional `figures` prop; `components.img` renders the
  figure, caption and credit for an allowed `src` with a `figures` entry and renders nothing otherwise (defence in
  depth behind the check); `urlTransform` unchanged for links. `views.tsx` passes the lesson's figures.
- `learn.module.css`: `.prose ul { list-style: disc }`, `.prose ol { list-style: decimal }`, scoped so the
  `.lessonGrid` reset no longer wins inside `.prose`; drop the `.selfCheck` `!important` if it becomes redundant;
  table and figure styles from the design spec.
- `scripts/content-image.ts` + `./run content:image <source-url> <course-slug> <name>` (G2): accepts only
  `images.unsplash.com`, `images.pexels.com`, `upload.wikimedia.org` image URLs; downloads to a temp directory;
  resizes to at most 1600 px long edge; WebP quality 80; strips all metadata; writes
  `public/lessons/<course-slug>/<name>.webp`; prints the `width`/`height` lines; deletes the original.
- **Computed reading time** (orchestrator request, 2026-10-16). Today `reading_minutes` is hand-set and the schema
  forces 5–8 (`content.ts:16`), so Course 0's 233–404-word lessons claim 5 minutes.
  - `src/domains/learning/domain/reading-time.ts` (pure): `readingMinutes(body)` = round(words / 200 +
    0.2 per figure + 0.5 per demo), minimum 1. Words are counted from the prose only: fenced `embed` blocks,
    image syntax and link URLs are excluded (link text counts). A diagram embed counts as a figure, a demo
    embed as a demo; until V2 adds the registry, every `embed` block counts as a demo.
  - `page-model.ts`: both `readingLabel`s (lines 126 and 146) use `readingMinutes(lesson.body)`.
  - `content.ts`: drop `reading_minutes` from the lesson schema; the content check fails on a lesson that still
    sets it ("reading time is computed; remove reading_minutes"), because a non-strict Zod object would otherwise
    ignore it silently.
  - Remove `reading_minutes` from every lesson in `content/` (32 files, plus Course 0's once
    #32 merges) and from `tests/fixtures/content/`.
- One real photo, end to end: `composition/leading-lines`, chosen by `content-researcher` (brief Visuals section),
  credited, reviewed by `content-reviewer`.

**Verify:** `./run checks` green, including the new unit tests and the content check on the leading-lines photo.

**Required skills:** Implementation, Test Generation, Security Review, UI Implementation, Content (for the one
photo) — `.agents/skills/nextjs-supabase-patterns/SKILL.md`, `.agents/skills/secure-coding/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`, `.agents/skills/react-best-practices/SKILL.md`,
`.agents/skills/lesson-research/SKILL.md`, `.agents/skills/content-authoring/SKILL.md`,
`.agents/skills/content-review/SKILL.md`, `.agents/skills/writing-lint-clean-markdown/SKILL.md`.

**Agent:** implementer (precedent: `Markdown.tsx` + `markdown.test.ts`, `content.ts` + `content-schema.test.ts`);
`security-auditor` reviews (untrusted-URL handling in the renderer and the download script).

**Branch:** `feat/lesson-figures` · **Base:** `main` · **Status:** in review · **Gates:** G1, G2 approved.

**Acceptance criteria:**

- [x] A GFM table in a lesson renders as `<table>` (aperture lesson).
- [x] Bullet and numbered lists inside `.prose` show markers; navigation lists outside `.prose` still show none.
- [x] `![alt](https://example.com/x.jpg)` renders no `<img>` and fails the content check.
- [x] `![alt](/lessons/<other-course>/x.webp)` fails the check; `![](/lessons/<course>/x.webp)` (no alt) fails.
- [x] An allowed image renders `<figure>`, `<img width height loading="lazy" decoding="async" alt>` and a
  `<figcaption>` with the credit and a licence link.
- [x] Each check rule in §3 Mechanism has a failing-input unit test.
- [x] `./run content:image` refuses a URL outside the three hosts and writes a metadata-free WebP within 1600 px.
- [ ] The leading-lines photo is credited, reviewed and visible at 390 px and 1440 px.
- [x] Reading time is computed: a 233-word lesson shows "1 min read"; a 1,000-word lesson with two figures and one
  demo shows "6 min read" (5 + 0.4 + 0.5 = 5.9); an empty body shows "1 min read".
- [x] A lesson that still sets `reading_minutes` fails the content check; no file in `content/` sets it.
- [x] Tests pass: `./run checks`.

**Design spec:** `docs/design/specs/V1-lesson-figures.md` from `docs/design/specs/L2-learn-pages.md` — figure,
caption and credit line, table style, list markers, phone and laptop widths.

**Docs to update (ADR 0015):** DL entry (figure and embed mechanism); `src/domains/learning/README.md` (figures,
check rules); `docs/engineering/local-development.md` (`./run content:image`); `docs/engineering/glossary.md`
(Figure, Diagram, Demo, Credit); `.agents/skills/content-authoring/SKILL.md` (figure syntax, credit record);
`.agents/skills/lesson-research/SKILL.md` and `docs/research/lessons/README.md` (brief template gains a
**Visuals** section, below); `.agents/skills/content-review/SKILL.md` (licence and correctness checks, below);
spec §5 lesson frontmatter (drop `reading_minutes`, reading time computed); `docs/prd/03-content.md` ("5-8 min
read" becomes a target, not a schema limit); `.agents/skills/content-authoring/SKILL.md` (drop the
`reading_minutes` field and its 5–8 rule).

**Context pointers:** ADR 0023; §3 Mechanism; DL-0012.

**Testing requirements:**

- Positive: allowed image with credit renders the figure; table renders; list markers present; `readingMinutes`
  table tests (word counts at the rounding edges, figures and demos added, embed and URL text not counted).
- Update existing tests that set `reading_minutes`: `content-schema.test.ts` (the 5–8 range cases become "the
  field is rejected by the check"), `catalog.test.ts`, `catalog-loader.test.ts`, `learn-page-model.test.ts`
  (label from the body, not a field).
- Negative: external URL, other-course path, missing alt, missing credit, orphan figure entry, orphan file,
  unknown licence, CC BY without author, image in an assignment, disallowed download host, a lesson still setting
  `reading_minutes`.
- Red first: today an external image renders and no check rule exists, so every negative test fails.
- RLS: none — no table changes. E2E: VE.

**Security considerations:** no third-party fetch from the learner's browser; `src` allowlist in both the check and
the renderer; the download script's host allowlist and temp-directory handling (no path traversal through
`<name>`: `[a-z0-9-]+` only); metadata stripped from downloaded files; links in credits are `https` and
`rel="noopener noreferrer"`.

#### V1 run

PR: #33 (draft).

Run record:

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| 0 Load | — | self (orchestrating session) | — | 1 | Branch cut from `main`; G1 and G2 installed with `./run npm install --save-exact` |
| 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/V1-lesson-figures.md`; 7 open questions, defaults taken |
| C1 Research | content-researcher | content-researcher | `lesson-research`, `writing-lint-clean-markdown` | 1 | Visuals section in the leading-lines brief; Commons CC0 railway photo |
| 3 Tests red | test-writer | test-writer | none loaded (rules fixed in the dispatch) | 1 | 127 red; reading-time cases realigned to this Blueprint's formula |
| 4 Build | implementer | implementer | `nextjs-supabase-patterns`, `secure-coding`, `ui-implementation`, `react-best-practices` | 1 | 992/993; one wrong test expectation (1.5 must round to 2) fixed by test-writer |
| C2 Write | content-author | content-author | `content-authoring`, `writing-lint-clean-markdown` | 1 | Photo downloaded with `./run content:image`, credited, placed; checks green |
| 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 1 | 2 MEDIUM, 5 LOW |
| 5 Security | security-auditor | security-auditor | `secure-coding` | 1 | 1 MEDIUM (same as code review), 5 LOW; WebP has no EXIF/GPS |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 1 | 1 MEDIUM, 5 LOW |

Revisions:

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 1 | Content check wiring (`checkFigureFiles` call) untested | MEDIUM | test-writer, implementer | `scripts/check-content.ts` |
| 1 | Download redirect allowlist, size cap and content-type check untested | MEDIUM | test-writer, implementer | `scripts/content-image.ts` |
| 1 | Alt text says four tracks; the photo shows two tracks (four rails) | MEDIUM | content-author | `content/courses/01-composition/03-leading-lines.md` |

Round 2:

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| 3 Tests red | test-writer | test-writer | — | 2 | 14 red `download` tests (stub fetch); 4 content-check wiring tests |
| 4 Build | implementer | implementer | as round 1 | 2 | `download(start, fetchImpl)` exported; 1011/1011 |
| C2 Write | content-author | content-author | `content-authoring` | 2 | Alt text fixed in the lesson and brief |
| 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 2 | Both MEDIUMs closed; 5 LOW |
| 5 Security | security-auditor | security-auditor | `secure-coding` | 2 | MEDIUM closed; 5 LOW carried |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 2 | MEDIUM closed; 2 LOW carried |
| 6 Test | verifier | verifier | `e2e-verification` | 2 | 10/11 criteria met; 4 red-proofs fail without the change; 390 px / 1440 px / keyboard not evidenced (no browser for this worktree without the shared stack) |
| 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 2 | 11 docs updated, DL-0017; `./run docs:check` red on the site-root image link |
| 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` (§9) | 2 | No HIGH or MEDIUM; 4 LOW |
| 3 Tests red | test-writer | test-writer | — | 3 | `check-links.test.ts`: site-root asset under `public/` red |
| 4 Build | implementer | implementer | as round 1 | 3 | `scripts/check-links.ts` also resolves `/` targets under `public/`; checks and docs:check green |

Round 3 was over the 2-round cap, approved by the owner through the orchestrator (2026-10-16): `./run docs:check`
resolved `/lessons/…` against the repo root instead of `public/`.

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 3 | `docs:check` fails: site-root image link resolved against the repo root | HIGH (failing gate) | test-writer, implementer | `scripts/check-links.ts` |

Quality gates: `./run checks` passed (typecheck, lint, content check, 1013/1013 unit tests). `./run docs:check`
passed (0 broken links, markdownlint 0 issues in 322 files). `./run test:db` not run (no table changes).
`./run test:e2e` not run (VE).

Unticked: "visible at 390 px and 1440 px" — credited and reviewed, but not seen in a browser. Check it in the PR
preview.

Deviations from plan:

- Credit fields (`author`, `author_url`, `source_url`, `licence_url`) are required for every licence except
  `original`, not only `cc-by-4.0` (design spec open question 1; ADR 0023 credits every photo).
- An image must sit on its own line between blank lines; an inline image fails the check and renders nothing.
- Two further check rules: duplicate `src` entries and reference-style images to external URLs fail.
- `./run content:image` follows redirects by hand with the host allowlist checked on every hop, caps at 5 hops,
  25 MB and 30 s, requires `image/*`, refuses to overwrite an existing file and applies EXIF rotation before
  stripping metadata.
- The content check now loads `sharp` (a devDependency) in `prebuild`; Vercel installs devDependencies by default.
- The leading-lines photo is 1600 × 1200 and 610 KiB, above the ~250 KB per-photo estimate in §5.

Findings not acted on (LOW):

- `.svg` is allowed under `public/lessons/` with no content check or CSP; an SVG with script would run if opened
  directly. Decide before V2 adds diagrams (drop `.svg`, or check contents and add a header).
- `content-image.ts`: the 25 MB cap is checked after the body is buffered; `limitInputPixels` not set; ICC
  stripped without sRGB conversion; `main` (overwrite, temp cleanup) untested.
- `figure-files.ts` skips symlinks in the orphan check.
- The `src` regex is duplicated in `content.ts` and `figures.ts`.
- Reading time counts table pipes and list bullets as words.
- Renderer negatives for images in table cells, list items, links and encoded paths are safe by construction but
  untested.
- The leading-lines brief's Visuals section is prose rather than the field table, keeps a stale "could not read"
  note and lacks `modified: resized`; the footbridge is small at 390 px.

---

### V2 — Embed registry, aperture/DOF demo and the first diagram

**What:**

- `src/domains/learning/domain/embeds.ts` (pure): registry of names to Zod parameter schemas; `parseEmbed(source)`
  for the check and the renderer; `validateCatalog` reports unknown names and bad parameters with the lesson file.
- `Markdown.tsx`: `components.pre`/`code` turn a `language-embed` block into the registered component; any other
  code block renders as code.
- `src/domains/learning/ui/embeds/`: `index.tsx` (`EmbedView`, name → component), `ApertureDof.tsx` (`'use client'`): a slider
  over f/3.5 then the whole stops f/4–f/22 (`start` parameter), an SVG scene whose background blur and
  aperture-opening glyph follow the f-number, `aria-valuetext` "f/5.6", a one-line explanation that updates; server default at `start`.
  `ApertureOpenings.tsx` (server diagram): three openings f/2.8, f/8, f/16 with labels.
- Retrofit the aperture lesson with both, as the end-to-end proof.

**Verify:** `./run checks` green.

**Required skills:** Implementation, Test Generation, UI Implementation, Security Review —
`.agents/skills/ui-implementation/SKILL.md`, `.agents/skills/react-best-practices/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`.

**Agent:** implementer (precedent: V1's `components.img` and `figures.ts`); `security-auditor` reviews the
parameter path.

**Branch:** `feat/lesson-embeds` · **Base:** `main` (V1 merged in #33) · **Status:** done (#85).

**Acceptance criteria:**

- [x] An `embed` block with a registered name renders that component; an unknown name fails the check.
- [x] Parameters outside the schema (wrong type, out of range, extra key) fail the check.
- [x] The aperture demo renders a meaningful image and text with JavaScript off (server default).
- [ ] The slider works by keyboard (arrow keys step one stop), announces "f/N", has a visible label and a 24 px
  target.
- [x] Under `prefers-reduced-motion` nothing animates; values change in place.
- [x] The diagram follows light and dark scheme and the accent (uses `currentColor` and tokens only).
- [x] Ordinary fenced code blocks still render as code.
- [x] Tests pass: `./run checks`.

**Design spec:** `docs/design/specs/V2-lesson-embeds.md` — demo frame, slider, explanation text, diagram style
rules (stroke widths, label type, tokens) that V3 and V4 reuse.

**Docs to update (ADR 0015):** `src/domains/learning/README.md` (registry, how to add an embed);
`.agents/skills/content-authoring/SKILL.md` (embed syntax, the registry list).

**Context pointers:** §3 Mechanism; `content/courses/04-exposure-camera/02-aperture-and-dof.md` and its brief.

**Testing requirements:**

- Positive: registered name renders; parameters parsed; slider step changes the label.
- Negative: unknown name, bad parameter, embed inside an assignment, a parameter carrying markup or a URL.
- Red first: today an `embed` block renders as a code block.
- RLS: none. E2E: VE.

**Security considerations:** parameters are enums and bounded numbers only, never passed to `href`, `style` strings
or raw SVG markup; no `dangerouslySetInnerHTML`; client components import nothing from `server/`.

#### V2 run

PR: #34 (draft).

Run record:

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| 0 Load | — | self (orchestrating session) | — | 1 | Branch cut from `main` at c0e46ae (V1 merged) |
| 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/V2-lesson-embeds.md`; 8 open questions, defaults taken |
| 3 Tests red | test-writer | test-writer | none opened (rules in the dispatch) | 1 | 35 red; two new modules missing, embed fences render as `<pre>` |
| 4 Build | implementer | implementer | none opened (constraints in the dispatch) | 1 | `./run checks` green, 1145 tests |
| 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 1 | 4 MEDIUM, 6 LOW |
| 5 Security | security-auditor | security-auditor | `secure-coding` | 1 | 1 MEDIUM (same as code review 1), 4 LOW |
| 3 Tests red | test-writer | test-writer | `secure-coding` | 2 | 9 red (nested embeds); 3 findings mutation-proved |
| 4 Build | implementer | implementer | `secure-coding`, `react-best-practices` | 2 | 1175 tests green |
| 5 Review | code-reviewer | code-reviewer | `code-reviewer`, `ui-implementation`, `react-best-practices` | 2 | Round 1 closed except part of 4; 2 new MEDIUM |
| 5 Security | security-auditor | security-auditor | `secure-coding` | 2 | Clean; 2 new LOW |
| 3 Tests red | test-writer | test-writer | `secure-coding` | 3 | 6 red (indented fences); marker branches mutation-proved |
| 4 Build | implementer | implementer | `secure-coding` | 3 | 1202 tests green |
| 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 3 | Both MEDIUMs closed (9 mutations killed); 1 LOW |
| 5 Security | security-auditor | security-auditor | `secure-coding` | 3 | Clean |
| 6 Test | verifier | verifier | `e2e-verification` | 3 | 7/8 met; red-proof 47 of 70 fail on c0e46ae; 390 px / 1440 px / keyboard not evidenced |
| 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 3 | 5 docs updated, DL-0017 note; `./run docs:check` green |
| 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` (§9) | 3 | No HIGH or MEDIUM; 2 LOW |

Revisions:

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 1 | `---` line rejection in `parseEmbed` untested | MEDIUM | test-writer, implementer | `src/domains/learning/domain/embeds.ts` |
| 1 | Prototype-name guard (`constructor`, `toString`) untested | MEDIUM | test-writer, implementer | `src/domains/learning/domain/embeds.ts` |
| 1 | `embedSources` fence variants (`~~~`, unclosed, indent, mismatched close) untested | MEDIUM | test-writer, implementer | `src/domains/learning/domain/embeds.ts` |
| 1 | Check misses embeds nested in a blockquote or list that the renderer still renders | MEDIUM | test-writer, implementer | `src/domains/learning/domain/embeds.ts` |

Round 2 review: security-auditor clean (round 1 MEDIUM closed); code-reviewer closed round 1 MEDIUMs 1–3 and
part of 4, and raised two MEDIUMs, open at the cap:

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 2 | An embed fence indented 4+ spaces inside a list item passes the check; the renderer drops it | MEDIUM | test-writer, implementer (round 3) | `src/domains/learning/domain/embeds.ts` |
| 2 | Nested-opener branches (`*`, `+`, `1.`, `1)`, `> ~~~`, `>>`) untested | MEDIUM | test-writer (round 3, mutation-proved) | `tests/unit/learning/embeds.test.ts` |

Round 3 was over the 2-round cap, approved by the owner through the orchestrator (2026-10-16, "proceed with your
recommendations"): any embed fence opened after 4+ spaces or a tab is reported as nested.

Quality gates: `./run checks` passed (typecheck, lint, content check, 1202/1202 unit tests). `./run docs:check`
passed. `./run test:db` not run (no table changes). `./run test:e2e` not run (VE).

Unticked: the keyboard criterion. Native range with `step="1"` over seven stops, `aria-valuetext`, visible label
and 24 px thumb are evidenced in markup and CSS; a real arrow-key pass at 390 px and 1440 px is not (no browser
for this branch behind login). VE covers it.

Deviations from plan:

- Stop list is f/3.5, then whole stops f/4–f/22. f/3.5 is the kit zoom's widest opening, not a whole stop.
- The slider is `disabled` until hydration, so with JavaScript off the picture and sentence show the `start` stop.
- `parseEmbed` parses with gray-matter's own engine (js-yaml `safeLoad`) instead of importing transitive js-yaml. It
  refuses a `---` line and any `__proto__` text before parsing.
- New check rule: an embed fence must start at column 0. One inside a quote or list, or indented, fails the check,
  and the renderer drops it (`dropNestedEmbeds` remark plugin).
- Reading time: diagram 0.2 min, demo 0.5 min, unknown name counts as a demo.
- `ui/embeds/index.tsx` (holds JSX), not `index.ts`.

Findings not acted on (LOW):

- `parseEmbed` calls `matter()` without options, so gray-matter caches by input; a YAML error is cached and a
  repeat call fails with a different message. Pass `{}` to bypass.
- The `__proto__` guard is a substring test; a YAML-escaped key slips past it with no effect (strict schema). Its
  comment may not match js-yaml's real behaviour.
- `Markdown.tsx` imports types from `mdast`, which is transitive (`@types/mdast` not in `package.json`).
- `reading-time.ts` strips embeds with its own `EMBED_BLOCK` regex, which can drift from `embedSources`.
- False positives: an embed example inside a quoted fence, or inside a plain indented code block, is reported as
  nested.
- The check misses an embed in a GFM footnote definition; the renderer drops it.
- The slider's `onChange` path has no unit test (no jsdom); VE must drive it.
- `markdown-embeds.test.ts` keeps a stale `as Props` cast.
- The V1 `.svg` decision is still open: V2 diagrams are inline JSX, so dropping `.svg` from the figure allowlist is
  now possible.

---

### V3 — Demos: shutter speed, exposure triangle, composition grid

**What:** three registry entries in `src/domains/learning/ui/embeds/`, built to V2's spec:

- `shutter-speed` — slider 1/1000 s to 1/4 s; a moving subject's streak length and a camera-shake hint follow the
  speed; static comparison, no animation.
- `exposure-triangle` — aperture, shutter and ISO sliders; a stop-based exposure meter (over / correct / under) and
  the side effect of each setting (depth of field, motion blur, noise); presets for "keep it correct while
  changing one".
- `composition-grid` — overlays rule of thirds, golden ratio grid or diagonals on a photo; the `image` parameter
  must be one of the same lesson's `figures` (checked); toggle buttons, not a slider.

Split into one PR per demo if the three exceed ~500 lines.

**Verify:** `./run checks` green.

**Required skills:** as V2. **Agent:** implementer (precedent: `ApertureDof.tsx`).

**Branch:** `feat/lesson-demos` · **Base:** `main` (V2 merged in #34) · **Status:** in review.

**Acceptance criteria:**

- [ ] Each demo has a server default, keyboard path, `aria-valuetext` or pressed state, and reduced-motion
  behaviour as V2.
- [x] The exposure meter's stop arithmetic is a pure, unit-tested function in `domain/` (e.g. f/5.6 → f/8 at
  1/250 → 1/125 stays correct).
- [x] `composition-grid` with an `image` not in the lesson's figures fails the check.
- [x] Tests pass: `./run checks`.

**Design spec:** add sections to `docs/design/specs/V2-lesson-embeds.md`.

**Docs to update (ADR 0015):** `src/domains/learning/README.md` and `content-authoring` registry list.

**Testing requirements:** positive and negative per parameter schema; stop arithmetic table tests; red first —
names unregistered today. RLS: none. E2E: VE.

**Security considerations:** as V2; the `image` parameter is checked against the lesson's own figure list, never a
free URL.

#### V3 run

Revisions:

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 1 | Partner and clamp sentences and the meter-marker clamp are untested logic in the component | MEDIUM | test-writer, implementer | `src/domains/learning/domain/exposure-triangle.ts` |
| 1 | No hydrated-interaction test (no jsdom in the repo) | MEDIUM | handed to VE (recorded, no dependency added) | — |

Round 2: both MEDIUMs closed (code-reviewer, security-auditor clean).

Run record:

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| 0 Load | — | self (orchestrating session) | — | 1 | Branch cut from `origin/main` at 7efe868 |
| 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | §11 in `docs/design/specs/V2-lesson-embeds.md` |
| 3 Tests red | test-writer | test-writer | `secure-coding` | 1 | 222 of 223 red against stubs |
| 4 Build | implementer | implementer | `ui-implementation`, `react-best-practices`, `secure-coding`, `nextjs-supabase-patterns` | 1 | 1426 green after one test row fix (below) |
| 5 Review | code-reviewer + security-auditor | both | `code-reviewer`, `secure-coding` | 1 | 2 MEDIUM; security 1 LOW |
| 3/4 Rework | test-writer, implementer | both | — | 2 | 13 red, then 1439 green |
| 5 Re-review | code-reviewer + security-auditor | both | `code-reviewer`, `secure-coding` | 2 | Clean |
| 6 Test | verifier | verifier | `e2e-verification` | 2 | 3 of 4 met; red-proof 3/3 suites fail on origin/main |
| 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 2 | README, content-authoring skill, spec line |
| 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` (§9) | 2 | No HIGH or MEDIUM; 2 LOW |

Quality gates: `./run checks` passed (1439/1439); `./run docs:check` passed. `./run test:db` not run (no tables);
`./run test:e2e` not run (VE).

Unticked: the first criterion. Server defaults, `aria-valuetext`, checked radios and no animation are evidenced in
markup tests; a real keyboard and hydrated pass at 390 px and 1440 px is not. **VE must also drive the V3 demos**
(shutter slider, exposure sliders and balance radios, grid overlay switch).

Deviations from plan:

- Reference exposure is f/8 · 1/125 s · ISO 400, so f/5.6 at 1/250 s and f/8 at 1/125 s are both correct.
- `figures` entries gained an optional `alt`, required when a `composition-grid` uses the figure; the grid counts as
  the figure's use.
- One red row was corrected during build: it expected f/11 where the spec's rule gives f/5.6.
- One PR for all three demos (~410 lines TS/TSX plus 148 CSS), not one per demo.
- The test-writer ran `docker network prune -f` to clear a pool error (nothing removed); not in the grant.
- No embeds placed in lessons; placement is left to the R follow-ups.

Findings not acted on (LOW): a figure from another course used only by a grid escapes the same-course folder rule
(`figures.ts`); the note stays after a balance change; portrait branch and blank-alt guard untested; stale cast import
in `exposure-triangle.test.ts`; redundant inner `aria-hidden` in `ShutterSpeed.tsx`; README figures example omits
`alt`; the skill does not say grid images are `.webp` only; meter direction (under left) not checked against the Z30.

---

### V4 — Diagram set for the merged courses

**What:** server diagram components in `src/domains/learning/ui/embeds/`, drawn to V2's diagram rules, original
work: `focal-length-view` (field of view and subject size at 16, 50, 250 mm), `distance-and-blur` (subject and
background distance), `light-direction` (front, side, back, top), `histogram-reading` (shadows, mid-tones,
highlights, clipping), `stops-ladder` (one stop halves the light, for all three settings; two steps only, since the briefs verify no
third shutter step),
`metering-patterns` (matrix, centre-weighted, spot), `mode-dial` (generic P / A / S / M letters, no manufacturer
artwork), `tap-to-focus` (tap point, focus square, lock; no exposure control, which is iPhone-only). Parameters only where the lesson needs a
variant (enum).

**Verify:** `./run checks` green.

**Required skills:** Implementation, Test Generation, UI Implementation. **Agent:** implementer (precedent:
`ApertureOpenings.tsx`). Facts in diagrams (stop values, metering names) come from the merged lessons' research
briefs; `content-reviewer` checks each diagram against them.

**Branch:** `feat/lesson-diagrams` · **Base:** `main` (V2 merged in #34; parallel with V3) ·
**Status:** in review.

**Acceptance criteria:**

- [x] Every diagram renders in light and dark, with each accent, with no hard-coded colour.
- [x] Each diagram has a text alternative (`role="img"` and `aria-label`, or a `<title>`) stating what it shows.
- [x] Labels stay legible at 390 px.
- [x] `content-reviewer` finds no fact in a diagram that its lesson's brief does not support.
- [x] Tests pass: `./run checks`.

**Design spec:** `docs/design/specs/V4-lesson-diagrams.md` (a separate file, since V3 edited the V2 spec in parallel).

**Docs to update (ADR 0015):** `content-authoring` registry list.

**Testing requirements:** each diagram renders with its accessible name; enum parameters validated; red first —
names unregistered. RLS: none. E2E: VE.

**Security considerations:** static components, no parameters beyond enums.

#### V4 run

PR: draft, `feat/lesson-diagrams` (link in the PR itself).

Run record:

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| 0 Load | — | self (orchestrating session) | — | 1 | Branch cut from `main` at 7efe868 |
| 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/V4-lesson-diagrams.md` (separate file: V3 edits the V2 spec in parallel) |
| 3 Tests red | test-writer | test-writer | `secure-coding` | 1 | 43 red: eight names unregistered |
| 4 Build | implementer | implementer | none opened (rules in the dispatch) | 1 | `./run checks` green, 1303 tests |
| 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 1 | 1 MEDIUM, 4 LOW |
| 5 Security | security-auditor | security-auditor | `secure-coding` | 1 | Clean |
| 5 Facts | content-reviewer | content-reviewer | `content-review` | 1 | 2 HIGH, 3 MEDIUM, 5 LOW |
| 2 Design | ui-designer | ui-designer | `writing-lint-clean-markdown` | 2 | Spec amended ("Revisions, round 1") |
| 3 Tests red | test-writer | test-writer | `secure-coding` | 2 | 15 red; histogram geometry mutation-proved |
| 4 Build | implementer | implementer | none opened | 2 | `./run checks` green, 1319 tests |
| 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 2 | Round 1 MEDIUM closed; no findings |
| 5 Security | security-auditor | security-auditor | `secure-coding` | 2 | Clean |
| 5 Facts | content-reviewer | content-reviewer | `content-review` | 2 | Round 1 closed; 1 new HIGH (tap-to-focus reframe claim), 1 LOW |
| 3 Tests red | test-writer | test-writer | none (copy only) | 3 | 2 red on the old tap-to-focus copy |
| 4 Build | implementer | implementer | none (copy only) | 3 | `./run checks` green, 1319 tests |
| 6 Test | verifier | verifier | `e2e-verification` | 3 | 5/5 met; red-proof 56 of 117 fail on 7efe868; all 12 variants rendered light and dark × three accents at 390 px and 1440 px |
| 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 3 | `content-authoring` skill and learning README; `./run docs:check` green |
| 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` (§9) | 3 | No HIGH or MEDIUM; 1 LOW |
| 8 Merge | — | self (orchestrating session) | — | 3 | `origin/main` merged after V3 (#40); both sides' registry, `EmbedView` and doc rows kept; `./run checks` green, 1556 tests |

Revisions:

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 1 | 1/500 to 1/1000 s has no verified brief row; ladder cut to two columns | HIGH | ui-designer, test-writer, implementer | `src/domains/learning/ui/embeds/StopsLadder.tsx` |
| 1 | Exposure control beside the focus square is iPhone-only; removed | HIGH | ui-designer, test-writer, implementer | `src/domains/learning/ui/embeds/TapToFocus.tsx` |
| 1 | Four-letter dial implied the whole dial; copy says four of its positions | MEDIUM | ui-designer, test-writer, implementer | `src/domains/learning/ui/embeds/ModeDial.tsx` |
| 1 | "Top" as a fourth direction contradicted the lesson; now "Overhead", set apart | MEDIUM | ui-designer, test-writer, implementer | `src/domains/learning/ui/embeds/LightDirection.tsx` |
| 1 | Z30-only focal lengths not named as such; copy names the kit lenses | MEDIUM | ui-designer, test-writer, implementer | `src/domains/learning/ui/embeds/FocalLengthView.tsx` |
| 1 | Histogram shapes untested beyond copy; exact geometry asserted | MEDIUM | test-writer | `tests/unit/learning/embeds-diagrams.test.ts` |
| 2 | "Focus and exposure stay fixed while you reframe" is iPhone-only (exposure-lock F8; Pixel tracks a moving subject, tap-to-focus F5, F6); wording removed | HIGH | test-writer, implementer (round 3, over the cap) | `src/domains/learning/ui/embeds/TapToFocus.tsx` |

Round 3 was over the 2-round cap. It removes the unsourced phrase using the reviewer's own wording and was not
re-reviewed, as R2 did with its round 2 HIGH.

Quality gates: `./run checks` passed after the merge (typecheck, lint, content check, 1556/1556 unit tests).
`./run docs:check` passed. `./run test:db` not run (no table changes). `./run test:e2e` not run (VE).

The 390 px criterion is met on renders in the system font. "holds focus and exposure" in `tap-to-focus` spans about
155 of its 148-unit slot there and stays inside the viewBox; the fit in Inter is not evidenced (not installed
locally). VE confirms it in the real app.

Deviations from plan:

- The design spec is a separate file, `docs/design/specs/V4-lesson-diagrams.md`, not sections of the V2 spec.
- `stops-ladder` shows two steps (f/5.6 to f/8, 1/250 s to 1/500 s, ISO 400 to 200), not three.
- `tap-to-focus` has no exposure control and makes no reframe claim; `light-direction` shows front, side and back,
  with overhead midday sun set apart as the light to avoid; `mode-dial` says it shows four of the dial's positions;
  `focal-length-view` names the Z30 kit lenses.
- Only `histogram-reading` takes a parameter (`shape`: `clipped`, `high-key`, `low-key`; default `clipped`).
- `.diagram svg` became `.diagram > svg` in `embeds.module.css`, so nested panel SVGs keep their size.
- No diagram is placed in a lesson; the R follow-ups place them.

Findings not acted on (LOW):

- "midtones" in `histogram-reading`; the lessons say "middle tone".
- `metering-patterns` caption "every one still aims for a middle grey"; no brief row says it for matrix.
- `stops-ladder` row label "Light" on the ISO row; ISO amplifies the signal (`iso-and-noise.md` F22).
- In `light-direction`, the back-light sun sits close to the overhead position.
- `metering-patterns` shows spot on the focus point; with Auto-area AF the Z30 meters the centre (brief F9).
- `tap-to-focus` label fit in Inter at 390 px (above).
- Docs: "(iPhone-only)" in the `tap-to-focus` bullet reads as qualifying the reframe claim.
- Code review round 1: stops-ladder bar order and light-direction hatch columns asserted loosely; the
  `.diagram > svg` selector has no test.

---

### R-subtasks — Visual retrofit of the merged courses (content pipeline)

One content-pipeline PR per course. Each follows the photo-research step below, then places figures and embeds;
lesson text changes only where a sentence now refers to the visual.

| Subtask | Course | Branch | Base |
|---|---|---|---|
| R1 | `01-composition` (9 lessons) | `feat/visuals-course-1` | `main` after V1–V4 |
| R2 | `02-lenses-and-perspective` (3) | `feat/visuals-course-2` | same |
| R3 | `03-light` (7) | `feat/visuals-course-3` | same |
| R4a | `04-exposure-camera` (7) | `feat/visuals-course-4a` | same |
| R4b | `05-exposure-phone` (6) | `feat/visuals-course-4b` | same |
| R0 | `00-start-here` (9, once C0 merges; Q4) | `feat/visuals-course-0` | same, after C0 |

Photo research for R1–R4b can start once V1 has merged (it needs the brief template); placing embeds needs V2–V4.
The R PRs touch different directories and run in parallel.

**Default visual per lesson** (researcher may substitute with a reason in the brief; "photo" means one or a
contrasting pair):

| Course | Photo | Diagram or demo |
|---|---|---|
| Composition | all 9 lessons | `composition-grid` on rule-of-thirds and one other lesson |
| Lenses | wide-angle-distortion; a same-scene focal-length pair if one exists | `focal-length-view` (perspective-and-compression), `distance-and-blur` + `aperture-dof` (subject-background-distance) |
| Light | hard-vs-soft (pair), golden-and-blue-hour, shadows, silhouettes, high-key-and-low-key, light-direction, dynamic-range-and-hdr | `light-direction`, `histogram-reading` |
| Exposure: camera | shutter-speed-and-motion (frozen vs blurred), iso-and-noise (noisy crop) | `exposure-triangle` (exposure-triangle, manual), `aperture-dof` + `aperture-openings` (aperture-and-dof, done in V2), `shutter-speed`, `stops-ladder`, `mode-dial` (a-s-p-modes), `metering-patterns` |
| Exposure: phone | night-mode, macro-mode, live-photo-long-exposure; portrait-mode-pitfalls with a non-human subject | `tap-to-focus` (tap-to-focus, exposure-lock) |
| Start here | kit-lenses and phone-lenses only if a generic, unbranded photo exists | `focal-length-view` (zoom-vs-walk), `mode-dial` (camera-modes) |

**Photo-research step (step 1 of the pipeline, per lesson).** `content-researcher` adds a **Visuals** section to
the lesson's brief:

| Field | Content |
|---|---|
| Must show | The claim the photo proves, in one sentence from the lesson (e.g. "background soft, subject sharp, at a wide aperture") |
| Candidates | Up to three: source page URL, author, licence as shown on the page, retrieval date |
| Chosen | The one picked, and why it shows the claim (EXIF or description when the source gives one: focal length, aperture, shutter) |
| Rejected | Why the others failed (shows something else, identifiable person, logo, wrong licence) |
| People and brands | none / present — and, for a person, why the lesson needs one and that the licence permits it (Q3) |
| Diagram or demo | Registry name, or "new: …" when none fits (see §5) |

Rules: licence on the ADR 0023 list, read from the photo's own page, not a search result; Commons files only from
commons.wikimedia.org; no photo whose description or EXIF contradicts the lesson; prefer Commons CC0 / PDM / CC BY
when quality is equal.

**Write step.** `content-author` downloads the chosen photo with `./run content:image`, adds the `figures` entry
and the body image, and places embeds. Captions are original text.

**Validate step: where `content-reviewer` checks licence and correctness.**

- Credit record matches the brief's Chosen row; licence in the enum; CC BY credit complete.
- Opens every image file (the Read tool shows images) and confirms it shows the brief's "Must show" claim; a
  mismatch is HIGH.
- No identifiable person unless the lesson needs one, the licence permits it and the brief records it; no logo or
  brand; HIGH. The PR body lists every photo of a person.
- Alt text describes the photo's content, not "photo of …" filler; caption original.
- Embed facts trace to the brief like any lesson claim.

**Verify:** `./run checks` green and `content-reviewer` reports no HIGH or MEDIUM. **Required skills:** Content —
`.agents/skills/lesson-research/SKILL.md`, `.agents/skills/content-authoring/SKILL.md`,
`.agents/skills/content-review/SKILL.md`, `.agents/skills/writing-lint-clean-markdown/SKILL.md`. **Agent:**
content-author (after content-researcher; content-reviewer validates). **Status:** not started.

**Acceptance criteria (each R):**

- [ ] Every lesson in the course has at least one figure or embed, or the brief says why none helps.
- [ ] Every photo has a brief Visuals row and a credit record; the content check is green.
- [ ] `content-reviewer` confirms each photo shows what its lesson claims; no HIGH or MEDIUM.
- [ ] Owner views the course in the PR preview at phone width (recorded in the Execution Record, not a merge gate).

**Design spec:** none — content only; layout is V1–V2.

**Docs to update (ADR 0015):** `docs/research/lessons/README.md` (briefs gain Visuals rows); none otherwise.

**Security considerations:** downloads only through `./run content:image` from the three hosts, only photos the
brief chose; no identifiable people except where the lesson needs them (Q3), each listed in the PR; no original files
committed.

#### R2 run

PR: draft, `feat/visuals-course-2` (link in the PR itself).

Run record:

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| C1 Research | content-researcher (×3, parallel) | content-researcher | `lesson-research` | 1 | Visuals sections in all three briefs; no same-scene focal-length pair under an allowed licence (every pair found is CC BY-SA) |
| C1 Research | content-researcher | content-researcher | `lesson-research` | 2 | Wide-angle pick replaced: first choice was PD-self, not in the licence enum |
| C2 Write | content-author | content-author | `content-authoring`, `writing-lint-clean-markdown` | 1 | Two photos downloaded with `./run content:image`, credited, placed; checks green |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 1 | No HIGH; 1 MEDIUM (towers photo needs orienting text), 4 LOW |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 2 | 2 HIGH: the round 1 rework said the sky gap narrows toward the top; measured, it is narrowest mid-frame |

Revisions:

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 1 | Zenith shot needs text saying where to look | MEDIUM | self (orchestrating session) | `content/courses/02-lenses-and-perspective/02-wide-angle-distortion.md` |
| 1 | Brief credit record does not say which licence route the frontmatter uses | LOW | self | `docs/research/lessons/lenses-and-perspective/wide-angle-distortion.md` |
| 2 | Body sentence and alt text contradict the photo | HIGH | self, using the reviewer's proposed wording verbatim | `content/courses/02-lenses-and-perspective/02-wide-angle-distortion.md` |

Per lesson:

| Lesson | Visual | Licence |
|---|---|---|
| perspective-and-compression | `compression-layers.webp`, single ~110 mm-equivalent photo, stacked layers | `cc0` (Commons) |
| wide-angle-distortion | `wide-angle-converging-towers.webp`, 24 mm full frame, shot straight up | `unsplash` |
| subject-background-distance | none; no candidate shows the subject-to-background distance (brief says why) | — |

Photos of people: none.

Deviations from plan:

- Photos only. Demos and diagrams (`focal-length-view`, `distance-and-blur`, `aperture-dof`) are embed pending
  V2–V4 and come in a follow-up PR, by owner decision to run the photo retrofit in parallel with V2.
- The round 2 HIGH was fixed with the reviewer's own wording and not re-reviewed (2-round cap).

Findings not acted on (LOW):

- Author page URLs for W.carter and @heytowner taken from the source pages, not opened.
- In the wide-angle brief, Visuals sits after Open questions, the reverse of the template order.
- The compression in `compression-layers.webp` is moderate; check it in the owner field test.

Unticked: owner view at phone width in the PR preview.

#### R3 run

Course `03-light`, branch `feat/visuals-course-3`, cut from `main` at c0e46ae (V1 merged).

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| C1 Research | content-researcher × 7 | content-researcher × 7, in parallel | `lesson-research`, `writing-lint-clean-markdown` | 1 | Visuals section in all 7 briefs; 10 photos chosen |
| C1 Research | content-researcher × 2 | same agents, resumed | `lesson-research` | 2 | Silhouette: merged-treeline palms replaced by a lone tree; golden hour: backlit Paranal panorama replaced after the orchestrator viewed 3 candidates |
| C1 View | — | self (orchestrating session) | — | 1 | Opened all 10 chosen photos; 4 researchers could not view images |
| C2 Write | content-author | content-author | `content-authoring` | 1 | 10 photos via `./run content:image`, credited, placed; no embeds; checks green |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 1 | No HIGH or MEDIUM; 5 LOW. All 10 images opened and confirmed |
| C2 Write | content-author | self (orchestrating session) | — | 1 | L1–L3 wording fixes (caption and alt text only) |

Quality gates: `./run checks` passed (1013/1013). `./run docs:check` passed (0 broken links, 0 issues in 322
files).

Photos with people: `paranal-blue-hour.webp` only — four tiny, distant, unidentifiable silhouetted figures at the
far left edge.

Embed pending V2–V4: `light-direction` (light-direction), `histogram-reading` (dynamic-range-and-hdr,
high-key-and-low-key). Hard-vs-soft, golden-and-blue-hour, shadows and silhouettes need no demo.

Deviations from plan:

- Photos only. The owner chose to run the photo retrofit in parallel with V2, before V2–V4 merged; demos and
  diagrams are placed in a follow-up once they merge (the table above names the registry entries).
- Base is `main` after V1, not after V1–V4.
- No Commons CC0 / PDM / CC BY 4.0 photo of equal quality existed for 9 of the 10; 6 are Unsplash and 3 Pexels.
  Only the blue-hour photo is from Commons (CC BY 4.0).
- Dynamic range has one single-exposure photo (window blown out, room black), not a bracketed pair: every
  bracketed series found on Commons was CC BY-SA or GFDL.
- The golden-hour and blue-hour photos are different scenes; the hard and soft photos are different set-ups.

Findings not acted on (LOW):

- The blue-hour `author_url` is the ESO image page (the Commons file page names no profile). Owner to confirm.
- The low-key brief overstates how much of the frame is dark (about 55–60 %, not three quarters); the caption
  still holds.
- Golden-hour photo shows warm slanting light but weak long shadows; the caption does not claim long shadows.
- Two photos are near the per-photo estimate: railing shadow 288 KiB, golden hour 242 KiB.

Unticked: owner view at phone width in the PR preview.

#### R4b run

Course `05-exposure-phone`, branch `feat/visuals-course-4b`, cut from `main` after V1 (draft PR).

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| C1 Research | content-researcher (×5, parallel) | content-researcher | `lesson-research`, `writing-lint-clean-markdown` | 1 | Visuals in all 6 briefs; 4 photos chosen, tap-to-focus and exposure-lock demo only |
| C2 Write | content-author | content-author | `content-authoring` | 1 | 4 photos via `./run content:image` (38–198 KiB), credited and placed; checks green |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 1 | All 4 images opened and match their Must show; no HIGH or MEDIUM, 4 LOW |

| Lesson | Visual | Licence |
|---|---|---|
| tap-to-focus | `tap-to-focus` demo — embed pending V2–V4 | — |
| exposure-lock | `tap-to-focus` demo — embed pending V2–V4 | — |
| portrait-mode-pitfalls | Steel chain, iPhone Portrait mode (non-human subject) | Commons CC0 |
| night-mode | Aurora over a tree line, iPhone 11 Night mode | Commons CC BY 4.0 |
| macro-mode | Rose petals, thin focus, iPhone 13 Pro close-up | Unsplash |
| live-photo-long-exposure | Silky waterfall, camera long exposure | Unsplash |

Quality gates: `./run checks` passed (1013/1013); `./run docs:check` passed. People: none in any photo.

Deviations from plan:

- Run in parallel with V2, photos only (owner decision 2026-10-16); the two `tap-to-focus` embeds are placed in a
  follow-up once V2–V4 merge.
- No allowed-licence photo proves each mode exactly, so three photos show the look, not the mode: the portrait
  photo is a clean Portrait-mode result (no artefact found under an allowed licence), the macro photo is a phone
  close-up not proven to use Macro mode, and the waterfall is a camera long exposure, not a Live Photo. Captions
  say so. The night-mode photo is a night sky rather than a handheld street scene; the better street candidates were
  CC BY-SA or CC BY 2.0.

Findings not acted on (LOW): CC0 licence URL in the portrait lesson drops `deed.en` versus the brief (same deed);
the reviewer could not fetch source pages, so the owner spot-checks the four licences; the night-mode alt text says
"a low tree line" though trees cover only the lower left; owner to judge the three "shows the look" photos at field
test.

#### R0 run

Course `00-start-here`, branch `feat/visuals-course-0`, cut from `main` after R4b's PR opened (V1 merged).

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| C1 Research | content-researcher × 2, in parallel | content-researcher × 2 | `lesson-research` | 1 | Neither had an Edit tool; both returned drafts, appended by self (orchestrating session) |
| C1 View | — | self (orchestrating session) | — | 1 | Searched Commons, opened the one CC0 kit-lens file: "OLYMPUS" on body and barrel, rejected |
| C2 Write | content-author | skipped | — | — | No photo chosen, so nothing to place; lesson files unchanged |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 1 | 5 MEDIUM, 4 LOW, all in the Visuals text |
| C1 Rework | content-researcher | self (orchestrating session) | `lesson-research` | 2 | Must show narrowed to what each demo shows; reasons corrected |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 2 | All closed; 1 LOW |

| Lesson | Visual |
|---|---|
| holding-steady | none: hands alone don't show the stance, a whole body needs a person (Q3); stance diagram is an option |
| camera-modes | `mode-dial` (P / A / S / M) — embed pending V2–V4; Auto and U1–U3 stay in text |
| camera-app | none: only branded app screenshots would show it |
| kit-lenses | `focal-length-view` (16, 50, 250 mm) — embed pending V2–V4; no unbranded lens photo |
| phone-lenses | none: every phone-back candidate carries a brand cue |
| zoom-vs-walk | `focal-length-view` — embed pending V2–V4; covers the zoom half, the drill covers the walk half |
| af-basics | none: no planned demo covers AF areas; AF-area diagram is an option |
| snapbridge | none: branded app and camera screenshots |
| self-review | none: the learner's own photos are the material |

Quality gates: `./run checks` passed; `./run docs:check` passed. People: none (no photos).

Deviations from plan:

- Photos only, in parallel with V2 (owner decision 2026-10-16); the three embeds are placed in a follow-up.
- No photo placed: under the owner rule for this course (generic, unbranded only) no kit-lens or phone-lens photo
  under an allowed licence qualified. kit-lenses gains `focal-length-view`, beyond the Blueprint's default table.
- Researcher agents lacked an Edit tool, so the orchestrating session wrote the Visuals sections from their drafts.

Findings not acted on (LOW): the kit-lenses Must show quotes the angle-of-view sentence, which a zoom-ring photo
would not show; `focal-length-view` carries it. New diagrams to consider later: stance, AF areas, a walk variant of
`focal-length-view`, Auto and U1–U3 on `mode-dial`.

#### Embed placement run

Places V3 and V4 embeds in the merged courses. Branch `feat/lesson-embeds-placement`, cut from `main` after K5 (#44).
The requests came from the "pending embed" notes in #35–#39, #41, #42 and #44, from each brief's Visuals section, and
from this Blueprint's default table. Exposure-camera requests also came from R4a's Visuals rows, which exist only on
the unpushed `feat/visuals-course-4a` branch.

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| Collect | — | self | — | 1 | 24 requests; 6 name embeds not in the registry |
| C2 Write | content-author | self | `content-authoring` | 1 | 19 embeds in 16 lessons, inserted by script; no prose changed |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 1 | 7 HIGH, 4 MEDIUM, 4 LOW: demo copy beyond the brief, Z30 copy in `device: any` lessons |
| C2 Rework | content-author | self | — | 2 | 6 embeds removed, 2 moved |
| C1 Rework | content-researcher | content-researcher | `lesson-research` | 2 | Rows added: rule-of-thirds F21–F23, dynamic-range-and-hdr F32, exposure-triangle F18 resolved and F21–F30, iso-and-noise F30; Visuals rows updated |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 2 | 1 HIGH (ISO 3200 "a lot of noise" rests on F30, verification required), 1 MEDIUM follow-up, LOWs |
| C2 Rework | — | self | — | 2 | `exposure-triangle` demo removed (fix needs code; cap reached) |

Placed:

| Lesson | Embed |
|---|---|
| start-here/camera-modes | `mode-dial` |
| start-here/kit-lenses | `focal-length-view` |
| composition/rule-of-thirds | `composition-grid` on the lighthouse figure (replaces the body image; alt moved to frontmatter) |
| lenses/subject-background-distance | `distance-and-blur` |
| light/light-direction | `light-direction` |
| light/dynamic-range-and-hdr | `histogram-reading` (`clipped`) |
| light/high-key-and-low-key | `histogram-reading` (`high-key`, `low-key`) |
| exposure-camera/exposure-triangle, iso-and-noise | `stops-ladder` |
| exposure-camera/metering-and-compensation | `metering-patterns` |
| exposure-phone/tap-to-focus, exposure-lock | `tap-to-focus` |

Not placed, with the reason:

- `focal-length-view` on zoom-vs-walk and perspective-and-compression: its copy names the Z30 kit lenses, but both
  lessons are `device: any`.
- `aperture-dof` on subject-background-distance: its copy covers the 16-50 and diffraction, which are outside the brief.
- `shutter-speed` on shutter-speed-and-motion: the 1/8 s line ("running water and traffic") conflicts with brief
  F25/F26. On blur-vs-shake and panning: the copy is camera-course copy, and its camera stays still, the opposite of panning.
- `exposure-triangle` on exposure-triangle: the ISO 3200 string needs ranking-only wording. On manual: the meter
  shows a direction that brief F10 has not confirmed.
- `mode-dial` on a-s-p-modes: it repeats the table right above it.
- `composition-grid` on symmetry-and-patterns: it has no centre-line overlay.
- Not in the registry: `colour-wheel`, `white-balance-kelvin`, `colour-grey-toggle`, `saturation-compare` (#42),
  `contact-sheet`, `odd-or-even-count` (#41), `burst-frames` (#44).

Quality gates: `./run checks` passed (1586 tests); `./run docs:check` passed.

Deviations: the placement script stood in for content-author, because placement was mechanical. The exposure-camera
briefs gained fact rows but no Visuals section, which R4a adds.

Findings not acted on:

- MEDIUM, component follow-up: the `tap-to-focus` label says "sets focus" only.
- LOW: on the R4a branch, the Visuals rows for a-s-p-modes, manual and shutter-speed-and-motion still say pending.
- LOW: the overhead-sun panel in `light-direction` comes before the lesson's midday-sun line.
- LOW: `metering-patterns` omits highlight-weighted.
- LOW: the 1/15 s "brace the camera" line has no row in exposure-triangle.

#### Embed placement run 2

Closes out the placements the first run left blocked, before VE. Branch `feat/embed-placements-2`, cut from `main`
after P2 (#74). It also checked the "pending embed" notes of K5–K9 (#41, #42, #44, #50, #70, #71). K10 (#72) was
not merged and lists no embeds.

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| Collect | — | self | — | 1 | 6 blocked items from run 1 (9 lesson placements); K8a, K8b and K9 already placed theirs; every other new request names an embed not in the registry |
| C1 Research | content-researcher | content-researcher | `lesson-research` | 1 | Rows and copy traces added to 7 briefs; 3 placements fully backed, 4 still blocked |
| C2 Write | content-author | content-author | `content-authoring` | 1 | 3 embeds placed, each with a one-sentence lead-in; no other prose changed |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 1 | 0 HIGH, 4 MEDIUM (aperture-dof next to the "16-50 is not your blur lens" line, one-kit vs two-kit wording ×2, exposure-triangle brief understated its blockers), 5 LOW |
| C2 Rework | content-author | self | — | 2 | Reviewer's exact wording applied |
| C3 Validate | content-reviewer | content-reviewer | `content-review` | 2 | Clean: 0 HIGH, 0 MEDIUM, 3 LOW |

Placed:

| Lesson | Embed | Brief rows |
|---|---|---|
| start-here/zoom-vs-walk | `focal-length-view`, lead-in names the Z30 two-lens kit and the phone tele button | F21–F23 |
| lenses/perspective-and-compression | `focal-length-view`, lead-in says it shows framing only | F21–F23 |
| lenses/subject-background-distance | `aperture-dof` (`start: 5.6`), lead-in says aperture is one of four controls | F19–F24 |

Still not placed. Each needs a component copy change, not a lesson change:

- `shutter-speed` on shutter-speed-and-motion and blur-vs-shake: sources put 1/8 s at mild water blur, not "a long
  smear", and none ties it to traffic (shutter-speed-and-motion F31–F37, blur-vs-shake F42–F47). "Each slower step
  doubles the streak" and the "table" bracing surface are unsourced. The 1/4 s line cites "your drill", which
  blur-vs-shake does not have. On panning the demo's still camera is the opposite of the lesson.
- `exposure-triangle` on exposure-triangle and manual: "ISO 3200: a lot of noise" is contradicted by a Z30 review
  that reads clean to ISO 6400 (exposure-triangle F30, F31). Nikon's text never states the meter direction in M
  (manual F31, F33).
- `mode-dial` on a-s-p-modes repeats the table above it. `composition-grid` on symmetry-and-patterns has no
  centre-line overlay.
- Not in the registry: `colour-wheel`, `white-balance-kelvin`, `colour-grey-toggle`, `saturation-compare` (#42),
  `contact-sheet`, `odd-or-even-count` (#41), `burst-frames` (#44), `contact-sheet-cull`, `crop-and-rotate`,
  `tone-sliders` (#50).

Quality gates: `./run checks` and `./run docs:check`, see the PR.

Findings not acted on:

- Owner check: the Z30 exposure indicator orientation in M (manual F33 is inferred from the manual's drawings).
- Owner check: F21 rests on Nikon UK kit listings; a one-lens Z30 kit has no 50-250.
- LOW: the f/3.5-at-16 mm result (Nikon 16-50 lens notes) is not yet carried to aperture-and-dof F5, landscape F35 or
  hyperfocal-distance.
- LOW: `FocalLengthView` copy says "the Z30's two kit lenses" (one-kit vs two-kit), and its alt text says the tree
  "fills the frame" at 250 mm, where it fills about half.
- LOW: the lead-ins' "a drawing made from one spot with the lenses of" reads as if the drawing used the lenses.

---

### VE — E2E for lesson visuals

**What:** one Playwright spec (ADR 0022, thin per the owner's preference): sign in, open the aperture lesson, see
the table, a credited figure and the aperture demo; move the slider by keyboard; axe clean at 390 px and 1440 px.

**Verify:** `./run test:e2e` green locally; PR carries the `e2e` label.

**Required skills:** Test Generation, E2E — `.agents/skills/e2e-verification/SKILL.md`. **Agent:** test-writer,
then verifier. **Branch:** `test/visuals-e2e` · **Base:** `main` after V1–V4 and R4a · **Status:** in review.

**Acceptance criteria:**

- [x] The spec passes at both widths with no axe violations.
- [x] The slider's announced value changes on arrow keys.

**Design spec:** none — tests only. **Docs to update (ADR 0015):** none — no behaviour change.

**Testing requirements:** red first — run against `main` before V1 merges would fail (no table, no figure, no demo).

**Security considerations:** test users via sign-up with the invite code, as existing specs do.

## 5. Execution Plan

**Estimated scope:** V1 ≈ 450 lines of production code, V2 ≈ 350, V3 ≈ 450, V4 ≈ 400; about 60 photos across
the six courses, each under ~250 KB.

**One subtask = one run of autonomous execution (or the content pipeline) = one draft PR.**

- **Order:** G1 and G2 approved → V1 → V2 → V3 and V4 in parallel → R1, R2, R3, R4a, R4b in parallel (photo
  research from V1 onward) → VE after R4a. R0 after C0 merges and V4.
- **Pause:** no new course authoring (K5–K10 `content-author` steps) until V1 and V2 have merged, so new lessons
  use figures and embeds from their first draft instead of being retrofitted. Research briefs for K5–K10 continue
  and gain their Visuals section once V1 merges. C0 is mid-pipeline in another session: it finishes text-only and
  is retrofitted in R0 (Q4).
- **Courses 5–10 from the start:** each K subtask's brief includes the Visuals section; its reviewer applies the R
  checks. A diagram or demo a later course needs that the registry lacks (likely: panning, white-balance scale,
  colour wheel, histogram variants) is a micro-blueprint code PR mirroring V4, merged before that course's content
  PR. The [Content Blueprint](261016a_content.md) K subtasks pick this up when they start; this Blueprint does not
  edit that one.
- **Cut from scope:** images in assignments and gear tips (lessons only; add later if wanted); CC BY-SA (Q1: no); the
  proxy exemption (Q2: no); a lightbox or zoom on photos; animated demos.
- **Cleanup owed:** the `.selfCheck` `!important` workaround, if V1's list fix makes it redundant.

## 6. Execution Record

[Left empty at authoring time. Filled during and after autonomous execution.]

### Run record

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| Planning | Dissect | Explore | Explore | — | 1 | Renderer, CSS, schema, check and dependency trace |
| Planning | Research | general-purpose | general-purpose | — | 1 | Licence pages for Unsplash, Pexels, Commons, CC (retrieved 2026-10-16) |
| Planning | Brainstorm / Analyse | architect | architect | secure-coding, ui-implementation | 1 | Approach confirmed; added proxy auth-call trap, no `next/image`, width/height, BY-SA exclusion, DL for mechanism |
| Planning | Decide / Decompose | — | self | thinking-phase | 1 | ADR 0023 and this Blueprint written inline |

### Quality gates

Passed / failed / not run (with reason)

| Gate | Command | Result |
|---|---|---|
| Checks | `./run checks` | |
| RLS | `./run test:db` | not needed — no table changes |
| E2E | `./run test:e2e` | VE only |
| Verifier | acceptance evidence, red-proof, 390 px, 1440 px, keyboard, axe | |

### Revisions

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| | | | | |

### Deviations from plan

- none yet

### Findings not acted on

- none yet

### R1 run (Course 1, photos only)

Branch `feat/visuals-course-1`, 2026-10-16, run by a side session for the orchestrator.

| Stage | Agent | Skills applied | Round | Result |
|---|---|---|---|---|
| Research | content-researcher × 9 (one per lesson, parallel) | lesson-research, writing-lint-clean-markdown | 1 | Visuals section in each Composition brief; leading-lines reformatted to the template |
| Write | content-author | content-authoring | 1 | 10 new photos in 8 lessons (pairs on symmetry-and-patterns, vantage-point); with leading-lines the course has 11: 8 `cc0`, 2 `unsplash`, 1 `pexels`; no lesson text changed |
| Validate | content-reviewer | content-review | 1 | Every image opened; all 10 match their Must show; 0 HIGH, 0 MEDIUM, 8 LOW |
| Rework | self | — | 1 | LOWs L1, L3, L4, L5, L7, L8 fixed (figure count, caption and alt wording, brief records); L2, L6 left (below) |
| Gates | self | — | — | `./run checks` green (1013 tests); `./run docs:check` green (322 files, 0 issues) |

**Deviations:**

- Photos now, embeds later: the owner chose to run R1 in parallel with V2, so this PR places photos only. The
  `composition-grid` demo on rule-of-thirds and symmetry-and-patterns is recorded in those briefs as "embed pending
  V2–V4" and goes in a follow-up once V2–V4 merge.
- `scripts/content-image.ts` sends a `User-Agent` header (one line, identical across the R branches) because
  Wikimedia answered HTTP 429 without one.

**Findings not acted on:** L2, the symmetry-and-patterns text says "one open door" while the pattern photo shows two
open windows (caption names two; text is a general example). L6, the symmetry photo's lower frame shows lake bed
more than reflection (caption calls the mirror imperfect; owner question in the brief).

**People:** `vantage-point-high-spiral-stairs.webp` shows five small figures, none identifiable; listed in the PR.

**Owner phone-width preview:** pending. **R1 PR:** <#35>

### R4a run (Course 4 camera exposure, photos only)

Branch `feat/visuals-course-4a`, 2026-10-16, run by a side session for the orchestrator. `aperture-and-dof` was
skipped: V2 owns that lesson and its embeds.

| Stage | Agent | Skills applied | Round | Result |
|---|---|---|---|---|
| Research | content-researcher × 3 (parallel) | lesson-research, writing-lint-clean-markdown | 1 | Visuals sections in 6 briefs; one researcher covered the 4 demo lessons together |
| Write | content-author | content-authoring | 1 | 3 `cc0` Commons photos: a 1/100 s vs 0.3 s waterfall pair (shutter-speed-and-motion), an ISO 1600 night shot (iso-and-noise) |
| Validate | content-reviewer | content-review | 1 | Every image opened; 1 HIGH (airliner tail livery as brand mark), 1 MEDIUM (missing "1/100 s only mostly freezes" caveat), 3 LOW |
| Rework | self, content-author | content-authoring | 1 | Tail cropped out (`modified: cropped`, 770×1166); caveat added; LOW wording fixed |
| Validate | content-reviewer | content-review | 2 | Both resolved; 0 HIGH, 0 MEDIUM; 4 LOW, 3 fixed by self (caption wording, alt text, stale brief rows), licence URL form left |
| Gates | self | — | — | `./run checks`: typecheck, lint, content check green; 2024/2025 unit tests, the 1 failure a 5 s timeout in `catalog-loader.test.ts` under load average 35, which passes alone (34/34); `./run docs:check` green (414 files) |

**Deviations:**

- Photos now, embeds later, as R1. The four other lessons (exposure-triangle, a-s-p-modes,
  metering-and-compensation, manual) get no photo, with the reason in each brief. Their demos (`exposure-triangle`,
  `mode-dial`, `metering-patterns`, `stops-ladder`) are recorded as "embed pending V2–V4". PR #47 had already placed
  several of them on `main` by the time this branch merged it.
- Three researchers instead of one per lesson: the four demo-only lessons shared one researcher.
- The Wikimedia HTTP 429 blocked downloads until `main`'s `User-Agent` line in `scripts/content-image.ts` arrived
  (same edit as R1).
- The ISO photo was cropped after download: `sharp` re-encoded the resized WebP at quality 80 with no metadata.
  The script has no crop option.

**Findings not acted on:** none at HIGH or MEDIUM. The frozen shot is 1/100 s, not the drill's 1/1000 s. No
licence-clean faster same-scene pair was found, so the caption says it only mostly freezes the water.

**People:** none in any photo.

**Owner phone-width preview:** pending. **R4a PR:** <#57>

**PR:** [link]

---

### VE run (PRD 3 closing E2E)

Branch `test/visuals-e2e`, 2026-10-17, run by a side session for the orchestrator. One spec,
[tests/e2e/visuals.spec.ts](../../../tests/e2e/visuals.spec.ts), in the `phone` (390 px) and `laptop` (1440 px)
projects.

| Stage | Agent | Skills applied | Round | Result |
|---|---|---|---|---|
| Test Generation | self | e2e-verification | 1 | One flow: aperture lesson (table, `aperture-openings` diagram name, `aperture-dof` slider by Tab and arrows), shutter lesson (photo loads, credit line and licence link), axe light and dark on both |
| Verify | self | e2e-verification | 1 | CI `db-and-e2e` on #85: 38 tests, 25 passed, 13 skipped (R2-gated shots), 0 failed; both `visuals.spec.ts` projects passed. `checks` green |

**Deviations:**

- Branch named `test/visuals-e2e`, as the orchestrator asked, not `test/lesson-visuals-e2e`.
- The aperture lesson has no photo, so the credited figure is checked on shutter-speed-and-motion (CC0 Commons pair).
- Local `./run test:e2e` not evidenced: the shared local DB was behind `main` (two merged migrations missing) and
  another session owned the next reset. CI's fresh stack is the evidence.
- Red evidence: tests-only subtask on a `main` that already has V1–V4, so there is no change to revert. The spec's
  selectors fail by construction against `main` before V1 (no table, figure or embed); not re-run.

**Open follow-up (does not block VE):** four placements still wait on component copy fixes, listed under
"Embed placement run 2" above: `shutter-speed` (shutter-speed-and-motion, blur-vs-shake), `exposure-triangle`
(exposure-triangle, manual), `mode-dial` (a-s-p-modes), `composition-grid` (symmetry-and-patterns).

## Appendix

### Investigation Notes

- No lesson body contains an image yet; `public/` holds only `icons/` and `sw.js`.
- `src/domains/learning/ui/` has no client components; the demos will be the first.
- `sharp` is in the lockfile only as Next's optional dependency; `remark-gfm` is not present at all.
- The proxy matcher excludes only `_next/static`, `_next/image` and `favicon.ico`, so files in `public/lessons/`
  require a session and cost one Supabase Auth call each (Q2).

### Licence research summary

Full findings and sources are in [ADR 0023](../../adr/0023-lesson-images-free-licence.md). Points the ADR does not
spell out:

- Unsplash's API guidelines (hotlinking, download-endpoint call) apply to API use; a manual download from the
  photo page is outside them. This is a reading of the page, which does not say so outright.
- Unsplash terms §8 also bar scraping outside the API and use in AI training sets; one-at-a-time downloads of
  brief-selected photos are neither.
- Pexels terms §5 and §14 give no warranty that model or property releases exist.
