# U1 Tappable rows for Learn lists — design spec

## 1. Subtask and sources

- Blueprint: [261017a_tappable-rows.md](../../planning/completed/261017a_tappable-rows.md), subtask U1 (micro-blueprint), including the owner request and diagnosis
- Prior specs this extends: [L2](L2-learn-pages.md) (course outline, compact outline, Learn home course rows), [L7](L7-progress.md) (progress labels), [N2](N2-learn-navigation.md) (ticks, `resumeLesson`). Their copy, URLs and tick rules stay unless a section below says otherwise.
- Mockup: [05-learn-home-me.html](../mockups/05-learn-home-me.html) (Learn home course rows with hairlines). No mockup shows the course page rows; they follow the Learn home rows, the nearest approved pattern.
- [visual-direction.md](../visual-direction.md): C1 Editorial, Ink default, frame slots used in the course outline, bans
- [PRODUCT.md](../../../PRODUCT.md) principles 1 and 2: the rows are chrome; the next task must be obvious at a glance on a phone
- [Glossary](../../engineering/glossary.md): Lesson, Course, Assignment, Drill, Checkpoint, Capstone
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Presentation only. No data, query, route or URL changes. The one new input is N2's existing `resumeLesson` result, passed to `CourseView`.

## 2. Layout

### Diagnosis this fixes

On the owner's iPhone the lists read as a table of contents: link colour is `--fg` and the Ink accent is black, underline shows only on hover, `<ol>` decimal markers look like numbering in a document, there is no chevron, and only the title text is tappable.

### Decisions

- **Superseded 2026-10-17 by [U2](U2-practice-first.md):** Decisions 3 and 4 no longer hold for read lessons. A read and complete lesson shows a tick disc instead of its number, and a read lesson with an open drill shows a half ring.

1. **One row shape everywhere:** a hairline-divided grouped list (not cards). Left marker, text block, right `ChevronRight`. The whole row is the tap area.
2. **Stretched link, not a wrapping `<a>`.** The title `<a>` gets `::after { position: absolute; inset: 0 }` over a `position: relative` row, the pattern `CourseCard` and `BookmarkRow` already use. Reasons: the link's content stays exactly the title (accessible name = title, and the existing `rowsOf` / `links` test helpers keep matching `>Title</a>`); the course title stays inside its `<h3>` (heading navigation keeps working); and the Up next row can hold a second link (Start or Continue) as a sibling, which a wrapping `<a>` cannot legally contain.
3. **Left markers:** lessons show their position number in a 28 px ring; read lessons show the same number in a filled disc (not a tick icon, see Decision 4). Assignments show a 20 px Lucide kind icon: `Camera` (Drill), `Flag` (Checkpoint), `Award` (Capstone). Courses show no left marker; the existing track icon stays in the meta line.
4. **Read lessons keep their number.** The number carries sequence information the learner uses ("lesson 3"); N2's tick plus the word "Read" already sits in the meta line, so a second tick in the marker would double the cue. This also keeps the N2 test "one decorative icon per tick" valid, because the filled disc is CSS, not an SVG.
5. **Frame slots stay** on assignment rows (visual-direction: "Used in … course outline"), as the existing `aria-hidden` small strip, now inside the row's text block so taps on it open the assignment.
6. **Course page lesson and assignment rows stack title over meta at every width.** L2 put meta to the right of the title from 768 px; with a marker on the left and a chevron on the right, a third right-aligned column crowds the title. Course rows on Learn home keep their L2 laptop grid (meta in a right column) and add the chevron after it.
7. **Compact outline: no chevron, no number.** It is a 200–220 px navigation column where every row is obviously a link once it has a full-row hover and pressed tint and a current-page tint; a chevron would cost about 28 px of title width in a column where titles already wrap. N2's end-of-row tick stays.
8. **Up next** marks the course page lesson whose `href` equals `resume.href`. The Start or Continue link is a sibling of the title link in the same row, raised above the stretched `::after` (`position: relative; z-index: 1`), never inside the title link.

### Anatomy

#### Lesson row (course page)

| Part | Spec |
|---|---|
| Row | grid, `min-height: 56px`, `box-sizing: border-box`, padding 12px, `margin-inline: -12px` (so text aligns with the `h2`; the tint bleeds 12 px into the 20 px phone gutter), column gap 12px, `position: relative` |
| Marker | 28 × 28 px circle, `border: 1px solid var(--muted)`, number Inter 13 px 500 `--muted`, tabular numerals, centred, `aria-hidden="true"`; aligned to the first line of the title |
| Marker, read | `background: var(--fg)`, `border-color: var(--fg)`, number `--bg` |
| Marker, up next | `border: 2px solid var(--accent)`, number `--fg` 600 (read never applies: the resume lesson is unread) |
| Title | the stretched link; Inter 16 px 500 `--fg`, no underline, wraps (`overflow-wrap: anywhere`), no clamp |
| Meta | `.meta` 13 px `--muted`, 2 px under the title: `5 min read`, then N2's `· Check Read` when read; on the up next row prefixed by `Up next ·` with "Up next" in `--accent` 600 |
| Action (up next only) | see Up next action below |
| Chevron | Lucide `ChevronRight` 20 px, stroke 1.75, `--muted`, `aria-hidden="true"`, `flex: none`, vertically centred on the row |
| Divider | `border-bottom: 1px solid var(--line)` on the lesson's `<li>` (so it falls after the lesson's assignment sub-rows); the list has `border-top: 1px solid var(--line)` |

#### Assignment sub-row (course page, under a lesson)

| Part | Spec |
|---|---|
| Row | same grid as the lesson row, `min-height: 56px`, padding 8px 12px; indented 40 px (28 px marker + 12 px gap) so the kind icon sits under the lesson title |
| Spacing | 8 px gap between sub-rows; 8 px below the last sub-row before the lesson's divider; no hairlines between sub-rows |
| Marker | 20 px kind icon in a 28 px wide slot, stroke 1.75, `--muted`, `aria-hidden="true"` |
| Title | stretched link, Inter 15 px 400 `--fg` |
| Meta | `Drill · 6 shots` (existing `kindLabel · shotsLabel`), then `· Check Complete` when complete |
| Frame slots | existing small strip (`FrameSlots size="small"`, `aria-hidden`), 4 px under the meta, inside the text block |
| Chevron | as the lesson row |

#### Assignment row (Checkpoints, Capstone, lesson page Assignments rail)

Same as the sub-row with no indent. Checkpoints and Capstone meta stay `4 shots` (no kind word, as today); the rail keeps `Drill · 6 shots` (`withKind`). In the rail (280 px from 1280 px) the row bleeds 12 px into the column gap, as everywhere.

#### Course row (Learn home)

| Part | Spec |
|---|---|
| Row | existing `.courseRow` plus `min-height: 56px`, padding 16px 12px, `margin-inline: -12px`; grid with the chevron in its own last column spanning all rows, vertically centred |
| Title | existing `h3 > a` (Instrument Serif 22 px, 24 px from 768 px), stretched |
| Summary, meta | unchanged: summary 14 px `--muted`; meta `8 lessons` or the L7 progress label, plus the track icon and word |
| Chevron | as the lesson row |
| Divider | unchanged hairline between rows; add `border-top` on the list |

#### Compact outline row (lesson page drawer and column)

| Part | Spec |
|---|---|
| Row | the `<li>`: flex, `min-height: 44px`, padding 0 8px, `margin-inline: -8px`, `position: relative`, `border-radius: 6px` |
| Link | 14 px `--fg`, takes the remaining width, stretched over the `<li>` |
| Current | `aria-current="page"`: link `--accent` 600 (L2), row background = the hover tint, persistent |
| Read | N2's `Check` 14 px `--muted` at the row end plus `srOnly` "Read", unchanged |
| Chevron, number | none (Decision 7) |
| Divider | none (the drawer `summary` keeps its hairlines) |

#### Up next action

A link styled as a secondary button, a sibling of the row's text block: `min-height: 44px`, padding 0 16px, `border: 1px solid var(--muted)`, `border-radius: 10px`, `background: var(--bg)`, `--fg` Inter 14 px 500, no underline, `position: relative; z-index: 1`, `white-space: nowrap`. Same values as `progress.module.css` `.btn` (copied into `learn.module.css`; CSS modules are not imported across files). Secondary, not filled: the row is already the primary target, and the Learn home Continue card stays the one filled call to action.

### Per breakpoint

Mobile-first; `min-width` queries add.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Course page column | 720 px max `.page`, one column, rows full width minus 8 px gutter each side after the bleed | same | same (sidebar left, nav A) |
| Lesson row grid | `grid-template-columns: 28px minmax(0, 1fr) 20px`; areas `"marker text chevron" ". action chevron"` | `28px minmax(0, 1fr) auto 20px`; areas `"marker text action chevron"`, action centred vertically | same as tablet |
| Up next action | own line under the meta, left aligned, 8 px above it | right of the text block, 12 px before the chevron | same as tablet |
| Assignment sub-row | 40 px indent, title and meta stack, slot strip wraps | same | same |
| Learn home course row | `1fr 20px`: title, summary, meta stack; chevron right, centred | L2 grid `1fr auto` plus the chevron column: `1fr auto 20px` | same |
| Lesson page outline | inside the "Course outline" drawer | drawer | sticky column (200 px, 220 px from 1280 px) |
| Lesson page rail | under the article | under the article | third column from 1280 px |

No horizontal scroll from 320 px: titles wrap, the action keeps `nowrap` and is at most about 110 px wide.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default | lesson, assignment or course listed | row as anatomy, marker, chevron | tap anywhere on the row |
| Hover | pointer over a row (`@media (hover: hover)` only) | row background `color-mix(in srgb, var(--fg) 4%, var(--bg))`; chevron `--fg`; nothing moves, no underline | n/a |
| Pressed | `:active` on the row (touch and pointer) | row background `color-mix(in srgb, var(--fg) 6%, var(--bg))`; `-webkit-tap-highlight-color: transparent` on the row link | n/a |
| Focus-visible | keyboard focus on the title link | 2 px `--accent` outline on the row, `outline-offset: -2px` (inset, so it never overlaps the neighbour row or clips in the drawer); the link's own outline is suppressed. Selector `.row:has(> .rowText > .rowLink:focus-visible)`; the action keeps the global ring of its own | n/a |
| Lesson read | `read: true` | filled disc marker with the number; meta `· Check Read` | open the next unread row |
| Assignment complete | `complete: true` | meta `· Check Complete`; marker unchanged | n/a |
| Up next, nothing read in this course | `resume.href` equals a lesson href; no lesson in `model.lessons` is read | accent ring marker, `Up next ·` meta prefix, action "Start" | Start (or the row) |
| Up next, some read in this course | as above; at least one lesson in this course is read | as above, action "Continue" | Continue (or the row) |
| No up next, resume elsewhere | `resume` is in another course | no row marked, no action | open a lesson |
| No up next, no resume | `resume` null (everything read, or empty sequence) or prop absent | no row marked, no action | n/a |
| Up next lesson hidden by gear | cannot happen: `resumeLesson` uses the same visible sequence; if the href does not match a listed lesson, nothing is marked | n/a | n/a |
| Current lesson (compact) | `aria-current="page"` | persistent hover tint, accent 600 title | n/a |
| Empty course | `model.empty` `no-lessons` or `all-hidden` | L2 copy unchanged; no list rendered; Checkpoints and Capstone still list if present | Change gear on Me (all hidden) |
| Empty Learn home | no courses | L2 copy unchanged | n/a |
| Loading | navigation pending | existing `learn/loading.tsx`, unchanged | none |
| Error | progress or catalog load fails | existing `learn/error.tsx`, unchanged | Try again |
| Offline | no network | 4.6 offline page, unchanged | as 4.6 |

Not applicable: private vs shared Shot (no Shots shown), optimistic updates and undo (nothing is written).

## 4. Interactions

- Every row link and the action are `next/link`. Server components only; no `'use client'`.
- Tap or click anywhere on a row follows the title link. On the up next row, the action's own box follows the action link (same href); the rest of the row follows the title link.
- Tab order per row: title link, then the action (up next row only), then the next row. Enter follows the focused link. The route announcer reads the new page title (L2). No custom focus moves.
- Hover and pressed tints transition `background-color 120ms ease-out`. Under `prefers-reduced-motion: reduce` the global rule in `tokens.css` already zeroes it; nothing else animates.
- iPhone check: `:active` must visibly tint the row on the owner's iPhone. If it does not fire, the implementer removes the `-webkit-tap-highlight-color: transparent` line so Safari's default tap highlight remains (record it in the run record).

## 5. Copy

| Where | String |
|---|---|
| Lesson row title | lesson title (content) |
| Lesson row meta | `5 min read` (existing `readingLabel`) |
| Up next prefix | `Up next` then ` · ` |
| Up next action, nothing read in this course | `Start` |
| Up next action, some read | `Continue` |
| Action hidden suffix | `:` and a space, then the lesson title, visually hidden (`srOnly`) |
| Read tick | ` · ` + `Check` + `Read` (N2, unchanged) |
| Assignment meta | `Drill · 6 shots`, `4 shots` (existing labels, unchanged) |
| Complete tick | ` · ` + `Check` + `Complete` (N2, unchanged) |
| Course row meta | `8 lessons` or the L7 progress label; `Camera track` / `Phone track` (unchanged) |
| Compact read | `Read`, visually hidden (unchanged) |
| Empty states | L2 strings, unchanged: "No lessons in this course yet.", "None of this course's lessons are for your *gear*. Change gear on Me", "No courses yet. They'll appear here once the first one is published." |

No existing text changes. No new error, empty or offline strings.

## 6. Accessibility

- **Lists:** `role="list"` on every `<ol>` and `<ul>` this spec styles with `list-style: none` (Safari VoiceOver otherwise drops list semantics). The course page list keeps `aria-labelledby="lessons-heading"`; Learn home keeps `aria-labelledby="courses-heading"`; the compact outline stays inside `<nav aria-label="Course outline">`.
- **Names:** every row link's accessible name is its title only. Markers, kind icons, chevrons, tick icons and the slot strip are `aria-hidden="true"`. Meta text ("Up next", reading time, shot counts, "Read", "Complete") is outside the link, read in list-item context. The action's name is "Start: *title*" or "Continue: *title*" (visible word first, so label in name holds, WCAG 2.5.3).
- **Up next is not colour alone:** the word "Up next" plus a 2 px ring and the action; read is the word "Read" plus a filled disc.
- **Focus order, course page:** shell → breadcrumbs → lesson 1 link → its assignment links → lesson 2 link → (up next row: title link, then action) → … → checkpoint links → capstone links.
- **Focus order, Learn home and lesson page:** unchanged (each row has one link).
- **Targets:** every full row ≥ 56 px high and full width; compact rows 44 px; action 44 px high; sub-rows separated by 8 px (WCAG 2.5.8).
- **Reduced motion:** only a background-colour transition exists, zeroed globally.
- **Reflow:** 320 px, no horizontal scroll; titles wrap, never truncate.

Contrast (tokens only; light tint values computed for `--fg` mixed into `--bg`: 4% ≈ `#f5f5f5`, 6% ≈ `#f1f1f1`; dark 6% ≈ `#1f1f1f`):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` title on `--bg` / on 6% tint | 18.9:1 / ≥ 16:1 | same | same | 18.9:1 / ≥ 16:1 | 4.5:1 |
| `--muted` meta on `--bg` / 4% / 6% tint | 5.3 / 4.9 / 4.75:1 | same | same | 6.7 / ≥ 5.9 / 5.9:1 | 4.5:1 |
| "Up next" in `--accent` on `--bg` / 6% tint (current compact link too) | 18.9 / ≥ 16:1 | 5.1 / 4.6:1 | 7.1 / 6.3:1 | ≥ 5.8:1 on the tint | 4.5:1 |
| `--bg` number on `--fg` disc (read) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` ring, chevron, icons on `--bg` / tint | 5.3 / ≥ 4.7:1 | same | same | ≥ 5.9:1 | 3:1 |
| `--accent` focus ring and up next ring on tint | ≥ 16:1 | 4.6:1 | 6.3:1 | ≥ 5.8:1 | 3:1 |

Vermilion "Up next" on the 6% pressed tint (4.6:1) is the tightest pair; the tint percentages must not rise above 6% without re-checking it.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`, `--font-title`. No new custom property. Tints are `color-mix(in srgb, var(--fg) 4% | 6%, var(--bg))` written in `learn.module.css` (iOS 16.2+; older engines drop the declaration and the row stays `--bg`). See Open question 1.
- **Icons** (`lucide-react`, stroke 1.75): `ChevronRight` (rows), `Camera`, `Flag`, `Award` (kind markers), `Check` (ticks, unchanged), `Camera` / `Smartphone` (track, unchanged).
- **New, `src/domains/learning/ui/`, server component, not exported from `index.ts`:**
  - `ListRow({ href, title, marker, meta, action?, children? })`: renders `div.row` (or the caller's `<li>`), the marker slot, `div.rowText` with the title link, the meta and `children` (the slot strip), the optional action, and the chevron. Used by the full `LessonOutline` and `AssignmentList`. `CourseCard` and the compact outline keep their own markup (heading inside the course row; no chevron in the compact row) and share the CSS classes only.
- **Changed:**
  - `LessonOutline` full: new optional prop `upNext?: { href: string; action: 'Start' | 'Continue' } | null`; renders the number marker (1-based position in `lessons`), read and up next marker states, `role="list"`.
  - `AssignmentList`: kind icon marker from `item.kind`, chevron, `role="list"`; indentation comes from the `.lessons .assignments` selector, no prop.
  - `CourseCard`: chevron, row tints, `:has()` focus ring in place of `:focus-within`.
  - `CourseView`: new optional prop `resume?: ResumeLesson | null`; derives `upNext` as the lesson whose `href === resume.href`, with `action = model.lessons.some((l) => l.read) ? 'Continue' : 'Start'`; passes it to `LessonOutline`.
  - `src/app/(app)/learn/[course]/page.tsx`: passes `resume={resumeLesson(catalog, gear, progress)}` (already exported; inputs already loaded). No other route change.
- **Classes in `learn.module.css`:** `.row`, `.rowText`, `.rowLink`, `.marker`, `.markerRead`, `.markerUpNext`, `.kindIcon`, `.chevron`, `.rowAction`, `.upNextWord`. `.lessonLine` is replaced; `.lessons` loses `list-style: decimal` and `padding-left`.
- **Not changed:** `FrameSlots`, `ResumeLine`, `LessonPager`, `BookmarkList`, `UpNextCard`, `ContinueCard`, the domain models.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. "Up next" sits in the meta line under the title, not above a heading.
- Decorative monospace: none; numbers are Inter tabular numerals.
- Glass, blur, gradient text: none.
- Breadcrumbs for wayfinding: unchanged.
- Craft floor: no cards or nested cards (grouped hairline list), no coloured side borders (current compact row uses a tint, not a bar), no progress rings (the marker ring holds a sequence number, not a percentage), no badges, no modal, no spinner, numbers kept because the sequence carries information, no grey text under 4.5:1.

## 9. Test hooks

Component tests render with `renderToStaticMarkup` (as `completion-ticks.test.ts` and `progress-ui.test.ts` do); L9 E2E later uses the role queries.

| Hook | Query |
|---|---|
| Lessons list | `getByRole('list', { name: 'Lessons' })` |
| Lesson row link | `getByRole('link', { name: '<lesson title>' })` |
| Assignment row link | `getByRole('link', { name: '<assignment title>' })` |
| Up next action | `getByRole('link', { name: 'Start: <title>' })` or `getByRole('link', { name: 'Continue: <title>' })` |
| Courses list | `getByRole('list', { name: 'Courses' })`; course link `getByRole('link', { name: '<course title>' })` |
| Course outline | `getByRole('navigation', { name: 'Course outline' })`; current link has `aria-current="page"` |

### Testable assertions

Fixture: `nav-fixtures` camera catalog (course `c0`, lessons a, b, d; drills drill-a, drill-b, drill-bd under b and d; checkpoint chk; capstone cap). Lucide renders class `lucide-chevron-right`, `lucide-camera`, `lucide-flag`, `lucide-award`.

1. Course page: every row link's inner HTML is exactly its title: the HTML contains `>Lesson a</a>`, `>Assignment drill-a</a>`, `>Assignment chk</a>`, and no `<a …>` whose content contains `<svg`.
2. Course page: `lucide-chevron-right` count equals lessons + assignment entries + checkpoints + capstones (3 + 4 + 1 + 1 = 9 for the fixture), and every `<svg` in the page has `aria-hidden="true"`.
3. Course page: chevrons sit outside links: no `</a>` between a row's `<svg class="lucide lucide-chevron-right` opening and its row link start, i.e. the regex `<a [^>]*>[^<]*<svg` never matches.
4. Course page: lesson markers are `aria-hidden="true"` spans containing `1`, `2`, `3` in DOM order; the read lesson's marker carries the read class; an unread one does not.
5. Course page: drill rows contain `lucide-camera`, the checkpoint row `lucide-flag`, the capstone row `lucide-award`.
6. Course page: N2 ticks unchanged: `rowsOf(html, 'Lesson a')[0]` contains `Read` and `1 min read`; `rowsOf(html, 'Assignment chk')[0]` contains `Complete` and `2 shots`; `svgs(ticked) - svgs(fresh) === 5` still holds (markers are CSS).
7. Up next, mid-course: `CourseView` with `resume = { href: <lesson b href>, … }` and lesson a read: `Up next` appears exactly once, inside `rowsOf(html, 'Lesson b')[0]`; one link named `Continue: Lesson b` with the same href as Lesson b; no `Start:` link.
8. Up next, fresh course: same `resume`, no lessons read: one link named `Start: Lesson b`; no `Continue:` link.
9. Negative: `resume` null, `resume` absent, and `resume.href` in another course (for example `/learn/c1/x`) each render no `Up next`, no `Start:` and no `Continue:` link.
10. Negative: the action link name never equals a bare title, and `links(html).filter((l) => /Read|Complete|Up next/.test(l.name))` is empty.
11. `AssignmentList` (lesson page rail, `withKind`): each item has one `lucide-chevron-right` and a kind icon, both `aria-hidden`; meta still `Drill · 2 shots`.
12. `CourseCard`: still contains `>8 lessons<` (and the progress label when given); contains one `lucide-chevron-right` with `aria-hidden="true"`; the link content is exactly the course title.
13. Compact outline: unchanged N2 assertions hold (no `<svg` in an unread row, hidden `Read` outside the link, `aria-current="page"`); no `lucide-chevron-right` anywhere in the nav.
14. Every styled `<ol>` and `<ul>` (lessons, assignments, courses, compact) has `role="list"`.

Visual and keyboard checks (verifier, not component tests): 390, 768 and 1440 px; light and dark; Ink, vermilion, cobalt; rows ≥ 56 px (compact 44 px); hover and pressed tints visible; inset focus ring on Tab; pressed tint on the owner's iPhone.

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Tint without a named token.** Hover and pressed use `color-mix()` of `--fg` into `--bg` (4% and 6%) instead of a new `--surface` token (deferred in `ui-implementation`). Say if you want it promoted to a named token now; the values would not change.
2. **"Up next" means two things.** The sidebar Up next card points at the next unfinished assignment; the course page "Up next" points at the next unread lesson (`resumeLesson`), as the Blueprint asks. They can differ. Alternative wording for the course page: "Next to read".
3. **Laptop meta placement.** Course page rows now stack title over meta at every width (Decision 6), replacing L2's meta-right layout from 768 px. Learn home course rows keep L2's layout.
4. **Read marker.** Read lessons keep their number in a filled disc instead of switching to a tick (Decision 4). Say if you prefer a `Check` in the disc; that adds a second tick per read row and changes one N2 test count.
5. **Shot progress on assignment rows.** The meta shows the required count (`6 shots`), not "N of M", because the course page model has no posted counts; adding them is a data change outside this subtask.
