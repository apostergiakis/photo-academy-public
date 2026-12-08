# U2 Practice first — design spec

## 1. Subtask and sources

- Blueprint: [261017b_practice-first.md](../../planning/completed/261017b_practice-first.md), subtask U2 (micro-blueprint), including the owner request, diagnosis and contract
- Owner feedback (2026-10-17): drills are easy to skip, they look hidden, and on a phone "Next lesson" comes before the drill. Nudge, never gate.
- Prior specs this extends: [U1](U1-tappable-rows.md) (`ListRow`, markers, Up next row), [L7](L7-progress.md) (Mark as read, Continue card, sidebar Up next, thumb strip), [N2](N2-learn-navigation.md) (pager, ticks, Resume line). Their rules stay unless a section below says otherwise.
- Mockups: [05-learn-home-me.html](../mockups/05-learn-home-me.html) (Continue card, the card pattern the practise step mirrors), [01-navigation.html](../mockups/01-navigation.html) option A (sidebar Up next). No mockup shows the lesson footer or course page markers; both follow the nearest approved pattern (Continue card, U1 rows).
- [visual-direction.md](../visual-direction.md): C1 Editorial, Ink default, frame slots in the course outline and Up next, bans
- [PRODUCT.md](../../../PRODUCT.md) principles 1 and 2: the next shooting task must be obvious; chrome stays quieter than the learner's shots
- [Glossary](../../engineering/glossary.md): Lesson, Course, Drill, Checkpoint, Capstone, Shot
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

No database change. Data comes from L7 progress, N2 `readOrder` and the L6 `lessonWall` shots the lesson route already loads.

## 2. Layout

Mobile-first; breakpoints phone < 768, tablet 768–1023, laptop ≥ 1024 (lesson rail column from 1280). Light and dark differ only by tokens.

### Decisions

1. **One drill card, then "And N more".** The practise step shows a full card for the first incomplete drill of the lesson (lesson `assignments[]` order), or the first drill when all are complete. Other drills follow as one line of links under the card. Most lessons have one drill; a single clear task beats a stack of equal cards.
2. **Mark as read moves into the practise step** (after the card) when the lesson has a visible drill. Without one, it stays where L7 put it. It is the secondary action; Open drill is the primary one.
3. **The rail is hidden below 1280 px when the practise step renders.** On phone and tablet it duplicated the step directly after the pager. From 1280 px it stays as the sticky right column, so the drill is visible while reading.
4. **The pager says "skip" while a drill is open,** in a quiet style. Nothing is disabled or hidden (nudge, never gate).
5. **Course page markers have three states** (number ring, half ring, tick disc) and the meta line carries the words.
6. **Milestones sit in the lesson list** after the last visible lesson they cover, as U1 rows with a kind icon and no number.

### Lesson page

DOM order inside `<article>`: prose → tip box (if any) → **practise step** (if any visible drill) → pager. With no visible drill: prose → tip → Mark as read (L7) → pager, exactly as today.

Header, DOM order: breadcrumbs → `h1` → meta row (reading time, Bookmark) → **drill line** (new) → device note.

#### Drill line (header)

| Part | Spec |
|---|---|
| Element | `<p class="drillLine">` directly under the meta row, 4 px above it, before the device note |
| Link | `<a href="#practise">`, `inline-flex`, `align-items: center`, 6 px gap, `min-height: 44px`, Inter 14 px 500 `--fg`, underline offset 3 px, then Lucide `ArrowDown` 16 px stroke 1.75 `--muted` `aria-hidden` |
| Absent | the lesson has no visible drill |

Own line, not inside the meta row: the meta row already wraps around a 44 px Bookmark button, and a third item would land in a different place on every phone width.

#### Practise step

`<section id="practise" aria-labelledby="practise-heading" class="practise">`, `scroll-margin-top: 16px`, 40 px above (more than the tip's 24 px, so it reads as its own part), max width 65ch (aligns with the pager).

| Part | Spec |
|---|---|
| Heading | `h2#practise-heading` "Now practise it", `.h2` style (Instrument Serif 24 px, 28 px from 768 px), 12 px below |
| Card | `<article>` is not used; a `<div class="drillCard">`, 1 px `--line` border, 14 px radius, padding 16 px (20 px 22 px from 768 px). L7 Continue card values. |
| Card title | `h3`, Instrument Serif 22 px / 1.1 (26 px from 768 px), `--fg`, wraps. Not a link (Continue card rule: the buttons are the targets). |
| Card meta | `.meta` 13 px `--muted`, 6 px below the title, tabular numerals: `Drill · 1 of 3 shots`, then `· Check Complete` when complete |
| Frame slots | `ThumbStrip` (56 × 42 px, 6 px gap, wraps, 12 px above), all `shots_required` slots, filled first with the learner's thumbs from `lessonWall` (L6 `fillSlots`), then dashed empty slots; `ImageOff` tile when a thumb could not be signed. Decorative, `aria-hidden` (the meta carries the count). |
| Action | `Open drill` link, 16 px above; L7 `.btn .btnPrimary` (accent fill, `--bg` text, 10 px radius, 44 px). Phone full width; from 768 px auto width. |
| Action, complete | same link, L7 `.btn` secondary (1 px `--muted` border, `--bg` fill, `--fg` text) |
| More line | when the lesson has 2+ visible drills: `<p class="meta">` 8 px under the card: `And 1 more:`  then the other drill titles as links, comma separated; each link `inline-flex`, `min-height: 44px`, `--fg`, underline offset 3 px; after each complete one  `(Complete)` in `--muted` |
| Mark as read | the existing `endOfLesson` slot, 16 px under the card (or the more line); the L7 button (full width on phone, auto from 768 px) and status line unchanged |

#### Pager

Same component and layout (N2). While `practiseOpen`, the **next** item becomes quiet:

| Part | Normal (N2, unchanged) | Quiet |
|---|---|---|
| Border | 1 px `--line` | `transparent` (keeps the box, 64 px high) |
| Direction line | `Next lesson` / `Next course` 13 px `--muted` | `Skip to next lesson` / `Skip to next course` 13 px `--muted` |
| Title line | 15/16 px 500 `--fg` | 15/16 px 400 `--muted` |
| Back to Learn | one line, `--fg` 500 | `Back to Learn`, one line, 400 `--muted` (no "skip": it leaves the sequence rather than jumping ahead) |
| Hover | border `--muted`, title underlined | border `--line`, title underlined |
| Chevron | `--muted` | `--muted` |

Previous is never quiet. Once every drill of the lesson is complete the next item is the normal N2 item: the pager has no filled button in either state, because the practise step's Open drill is the one primary action on the page.

#### Per breakpoint, lesson page

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Drill line | under the meta row, wraps | same | same, spans the header (full grid width) |
| Practise step | after the tip, in the single column | same; card padding 20 px 22 px | in the reading column (column 2), max 65ch |
| Card actions | Open drill full width; Mark as read full width below | both auto width, left aligned, stacked (form is its own block) | same as tablet |
| Rail (Assignments) | hidden when the practise step renders; shown (under the article) when it does not | same | sticky right column, unchanged |
| Pager | after the practise step, 24 px below the Mark as read status line | same | same |

1024–1279 px follows the tablet rail rule (hidden when the step renders): the rail sits under the article there.

### Course page

U1 rows unchanged except the marker, the meta words, the Up next action and milestone rows.

#### Lesson marker

28 × 28 px, `aria-hidden="true"`, aligned to the first title line (U1).

| State | Rule | Marker | Meta (after `5 min read`) |
|---|---|---|---|
| Unread | not read | U1 number ring: 1 px `--muted` border, number `--muted` | visually hidden  `· Not read yet` |
| Read, drill open | read, at least one visible drill of the lesson incomplete | **half ring**: 1 px `--muted` ring plus a 2 px `--fg` arc over the right half (`::before`, `border-top` and `border-right` `--fg`, `rotate: 45deg`); number `--fg` 600, upright |  `· Check Read · Drill 0 of 1 done` |
| Read, complete | read and every visible drill complete | **tick disc**: `--fg` fill and border, Lucide `Check` 16 px stroke 2.25 in `--bg`, no number |  `· Check Read · Drill 1 of 1 done` |
| Read, no drills | read, no visible drill | tick disc |  `· Check Read` |
| Up next (unread) | U1 resume row | U1 accent ring with the number | U1 `Up next ·` prefix, unchanged |
| Up next (practise) | the row's lesson is `practise.lesson` | half ring (state stays truthful); the `Up next` word and action carry the cue | `Up next · 5 min read · Check Read · Drill 0 of 1 done` |

- Drill count wording: `Drill N of M done` when M is 1, `Drills N of M done` when M is 2 or more. Shown only on read lessons with visible drills. N counts complete visible drills (`drillsDone`), M is `drillsTotal`.
- Unread lessons keep their number even when a drill is complete; the drill sub-row already says Complete.
- Numbers count lessons only (1-based index in `lessons`), never milestone rows.

#### Up next action

- Practise wins: when `practise` (the `nextUp` result with `practise: true`) is not null and its lesson is in this course, that lesson's row is Up next and its action is **Practise**, linking to the drill. No other row is Up next.
- Otherwise U1's rule: the `resume` lesson in this course, action Start or Continue.
- Action style and position: U1 `.rowAction`, unchanged.

#### Milestone rows

Checkpoints and capstones placed by `coursePageModel(...).lessons[i].milestones` render as extra `<li>` items in the same `<ol>`, directly after lesson *i*'s `<li>` (after its drill sub-rows), in model order.

| Part | Spec |
|---|---|
| Row | `ListRow`, lesson-row geometry (no indent), own hairline divider like a lesson `<li>` |
| Marker | Lucide `Flag` (Checkpoint) or `Award` (Capstone), 20 px, stroke 1.75, `--fg`, centred in the 28 px slot, `aria-hidden`; no number, no ring |
| Title | stretched link, Inter 16 px 500 `--fg` |
| Meta | `Checkpoint · 4 shots` or `Capstone · 8 shots`, then  `· Check Complete` when complete |
| Frame slots | `FrameSlots size="small"`, 4 px under the meta (U1) |
| Chevron | U1 |

Unplaced milestones (no visible covered lesson) stay in the bottom Checkpoints and Capstone sections, unchanged; each heading renders only when its list is not empty.

#### Per breakpoint, course page

Identical at 390, 768 and 1440 px apart from U1's action position (own line on phone, right column from 768 px). The meta line wraps on phone; the Up next practise meta takes two lines at 390 px.

### Learn home and sidebar

When `nextUp` returns a practise result (`practise: true`):

| Surface | Change |
|---|---|
| Resume line | replaces "Next unread lesson" with the practise link: `Practise` (`--muted`) + drill title (`--fg` 500) + `before moving on` (`--muted`) + `ArrowRight`, linking to the drill; then  `· Course title` in `--muted`. Same 44 px link and position (N2). |
| Continue card | `h2` stays the drill title; meta becomes `Practise before moving on · Course title · Drill · 3 shots to go`; actions unchanged (Open drill, Read lesson) |
| Sidebar Up next card | link stays the drill title; meta becomes `Practise before moving on · 3 shots to go` (12 px, wraps to two lines in 220 px) |

Without a practise result every surface is exactly as L7 and N2 left it.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Lesson, no visible drill | `assignments` has no drill for the gear | no drill line, no practise step; Mark as read after the tip; normal pager; rail rule unchanged | Next lesson |
| Lesson, drill open, nothing posted | 1 drill, 0 shots | drill line; step with card `Drill · 0 of 3 shots`, 3 empty slots, primary Open drill; Mark as read; quiet `Skip to next lesson` | Open drill |
| Lesson, drill partly posted | 1 of 3 shots | 1 thumb + 2 empty slots, `1 of 3 shots`; quiet pager | Open drill |
| Lesson, posted ≥ required, not recorded | count reached, no progress row | all slots filled, `3 of 3 shots`, no Complete tick; quiet pager (`practiseOpen` follows `complete`) | Open drill |
| Lesson, drill complete | `complete: true` | `Drill · 3 of 3 shots · Check Complete`; Open drill secondary; normal pager | Next lesson |
| Lesson, 2+ drills, one open | first open drill gets the card | card for it; `And 1 more: Title (Complete)` style line; quiet pager | Open drill |
| Lesson, 2+ drills, all complete | every drill complete | card for the first drill, secondary Open drill; more line with `(Complete)` after each; normal pager | Next lesson |
| Lesson, unread, drill open | any | as drill open; Mark as read idle | Open drill |
| Lesson, other device | lesson hidden by gear | no drill line, no step, no pager (N2); Mark as read stays | Mark as read |
| Thumb unavailable | signing failed | `ImageOff` tile in that slot | Open drill |
| Quiet next, last of course | drill open, next is a course | `Skip to next course: Course title` | Open drill |
| Quiet next, very last | drill open, next is Learn | quiet `Back to Learn` | Open drill |
| Mark as read pending / error / offline | L7 | L7 states, unchanged, inside the step | Mark as read |
| Course row unread | not read | number ring; hidden `Not read yet` | open lesson |
| Course row read, drill open | read, drill incomplete | half ring; `Read · Drill 0 of 1 done` | open lesson |
| Course row complete | read, drills complete or none | tick disc; `Read` (and `Drill 1 of 1 done`) | open next row |
| Course Up next, practise here | practise lesson in this course | half ring, `Up next`, action Practise | Practise |
| Course Up next, practise elsewhere | practise lesson in another course | U1 Start / Continue rule | Start or Continue |
| Milestone placed | a covered lesson is visible | milestone row after the last covered visible lesson | open milestone |
| Milestone unplaced | no covered lesson visible | bottom Checkpoints / Capstone section (U1) | open milestone |
| Learn home, practise | latest read lesson has an open drill | practise Resume line; Continue card practise meta | Open drill |
| Learn home, no practise | latest read lesson done or drill-less | N2 Resume line and L7 card, unchanged | as before |
| Sidebar, practise | same | practise meta | open drill |
| Loading | navigation pending | existing `learn/loading.tsx` skeletons, unchanged | none |
| Error | catalog, progress or wall load fails | existing `learn/error.tsx`; sidebar and Continue render nothing (L7) | Try again |
| Offline | no network | Mark as read offline line (L7); navigation shows the 4.6 offline page | as 4.6 |

Private vs shared: not applicable; the strip shows the learner's own thumbs only (RLS, L6). No optimistic updates and no undo: nothing new is written.

## 4. Interactions

- All new links are `next/link` in server components; only `MarkReadButton` stays a client component. No new client code.
- **Drill line:** a same-page fragment link. The browser jumps to `#practise` (no smooth scroll, so reduced motion needs nothing) and moves the sequential focus start there, so the next Tab reaches Open drill. `scroll-margin-top: 16px` keeps the heading clear of the viewport edge.
- **Open drill** goes to the drill page. **Skip** goes to the next lesson without marking anything (N2: Next never marks read).
- **Course Practise action:** a sibling of the title link (U1); the row's title still opens the lesson.
- Mark as read: L7 behaviour, unchanged. After success the page revalidates; the course marker moves from number to half ring (drill open) or tick disc on the next render.
- Motion: none added. Pager hover changes border and underline only; the global reduced-motion rule covers U1 tints.

## 5. Copy

| Where | String |
|---|---|
| Drill line, 1 drill | `Ends with a drill: 3 shots` (`1 shot` when 1) |
| Drill line, 2+ drills | `Ends with 2 drills: 7 shots` (total shots across visible drills, `drillShots`) |
| Practise heading | `Now practise it` |
| Card meta | `Drill · 0 of 3 shots`; `Drill · 1 of 1 shot`; complete adds ` · ` + `Check` + `Complete` |
| Card action | `Open drill`, visually hidden suffix `:`  + drill title |
| More line | `And 1 more:`  + title; `And 2 more:`  + title, title;  `(Complete)` after a complete one |
| Pager quiet next | `Skip to next lesson`, `Skip to next course`, `Back to Learn` |
| Course meta, unread (hidden) | `Not read yet` |
| Course meta, drill count | `Drill 0 of 1 done`, `Drills 1 of 2 done` |
| Course Up next action | `Practise`, visually hidden suffix `:`  + drill title |
| Milestone meta | `Checkpoint · 4 shots`, `Capstone · 8 shots`, +  `· Check Complete` |
| Resume line, practise | `Practise`  + drill title +  `before moving on`, then  `·`  + course title |
| Continue meta, practise | `Practise before moving on ·`  + course title +  `· Drill ·`  + L7 shots-to-go |
| Sidebar meta, practise | `Practise before moving on ·`  + L7 shots-to-go |

Plurals follow L7 (noun agrees with the total). Existing strings (Mark as read states, pager labels, ticks, empty states) are unchanged. No guilt copy: nothing says "you skipped", no counts beyond the learner's own.

## 6. Accessibility

- **Landmarks and headings:** the practise step is a `section` named by its `h2`; the card title is an `h3`. Heading order on the lesson page: `h1` → body `h2`s → tip `h2` → `Now practise it` → drill `h3` → (rail `Assignments` from 1280 px).
- **Names:** `Ends with a drill: 3 shots`; `Open drill: Statue mode`; `Skip to next lesson: Your camera's modes` (visible direction text first, hidden `:` , then the title, N2 pattern, label in name holds); `Practise: Statue mode` on the course page; `Practise Statue mode before moving on` on the Resume line. Every icon `aria-hidden`.
- **Not by colour alone:** half ring vs tick disc vs ring is shape, and the meta words (`Not read yet`, `Read`, `Drill N of M done`) say the same thing; quiet vs normal pager is the word "Skip" plus weight; complete is a tick plus the word.
- **Ticks never inside links (N2):** markers, ticks and `(Complete)` sit outside link elements; link names stay titles or the patterns above.
- **Focus order, lesson page:** breadcrumbs → Bookmark → drill line → outline drawer → body links → tip links → Open drill → more-line links → Mark as read → Previous → Next or Skip → rail links (1280 px and up only; hidden with `display: none` below) → wall thumbs.
- **Focus order, course page:** U1 order; milestone links in their list position; Practise after its row's title link.
- **Focus ring:** global 2 px `--accent`, 2 px offset on the drill line, Open drill, more links and pager items; U1 inset row ring on list rows.
- **Targets:** drill line 44 px high; Open drill 44 px; Mark as read 48 px; more-line links 44 px high; pager items 64 px; course rows 56 px.
- **Live regions:** none new; Mark as read keeps its `role="status"`.
- **Reduced motion:** nothing animates; the fragment jump is instant.
- **Reflow:** 320 px, no horizontal scroll; titles wrap, thumbs wrap, the action stays full width.

Contrast (tokens only):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` text (drill line, card title, more links) on `--bg` | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` text (meta, quiet pager title, `(Complete)`) on `--bg` | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Open drill primary) | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–6.9:1 | 4.5:1 |
| `--fg` arc and `--muted` ring (half ring) on `--bg` | 18.9 / 5.3:1 | same | same | 18.9 / 6.7:1 | 3:1 |
| `--bg` tick on `--fg` disc | 18.9:1 | same | same | 18.9:1 | 3:1 |
| `--muted` card-adjacent borders (secondary Open drill, empty slots) | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `Up next` in `--accent` on row tint | U1 values (tightest vermilion 4.6:1) | | | | 4.5:1 |

The quiet pager item drops its `--line` border; it was never the only cue (text and chevron identify it).

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new token.
- **Icons** (`lucide-react`): `ArrowDown` (drill line, new use), `Check`, `Flag`, `Award`, `ChevronLeft`, `ChevronRight`, `ArrowRight`, `ImageOff`.
- **New, `src/domains/learning/ui/PractiseStep.tsx`** (server): `PractiseStep({ drills, slots, markRead })` where `drills: AssignmentItem[]` (visible drills), `slots: Record<string, Thumb[]>`, `markRead: ReactNode` (the `endOfLesson` slot). Reuses `ThumbStrip` and the L7 `.btn` / `.btnPrimary` look (values copied into `learn.module.css`; CSS modules are not shared).
- **Changed:**
  - `LessonView`: renders the drill line; renders `PractiseStep` (with `endOfLesson` inside it) when the model has a visible drill, else `endOfLesson` as today; passes `quietNext={model.practiseOpen}` to `LessonPager`; adds the `.railWide` class to the rail when the step renders. New optional prop `drillSlots?: Record<string, Thumb[]>` (see Open question 1).
  - `LessonPager`: `quietNext?: boolean`; maps the next label `Next lesson` → `Skip to next lesson`, `Next course` → `Skip to next course`, `Back to Learn` unchanged; adds `.pagerQuiet` to the next `li`. `PagerLink` labels stay as they are (display mapping only).
  - `LessonOutline` full: marker state from `read`, `drillsDone`, `drillsTotal`; drill count and hidden `Not read yet` in the meta; renders `milestones` rows after each lesson; `upNext` gains `action: 'Start' | 'Continue' | 'Practise'` and an optional `href` and `title` for the action (the drill).
  - `ListRow`: `action` gains optional `title` used for the hidden suffix (defaults to the row title).
  - `CourseView`: new optional prop `practise?: NextUp | null`; practise wins over `resume` for Up next.
  - `ResumeLine`, `LearnHomeView`: accept `practise?: NextUp | null` and render the practise link when present.
  - `ContinueCard`, `UpNextCard`: practise meta prefix when `next.practise` is true.
  - Domain: `NextUp` gains `practise: boolean` (true only from `practiseFirst`).
  - Routes: lesson route builds `drillSlots` from the `lessonWall` shots it already loads (per drill: shots whose `assignmentSlugs` include it, through `fillSlots`); course route passes `practise`; Learn home passes `practise`.
- **Classes in `learn.module.css`** (about 120–150 lines): `.drillLine`, `.practise`, `.drillCard`, `.drillTitle`, `.drillActions`, `.practiseBtn`, `.practiseBtnPrimary`, `.moreLine`, `.practiseMark` (16 px top spacing for the form), `.pagerQuiet`, `.markerHalf`, `.markerDone`, `.milestoneIcon`, `.railWide` (`display: none` below 1280 px).

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. "Now practise it" is the heading itself; "Practise before moving on" sits in the meta line under the title, never above a heading.
- Decorative monospace: none; counts use Inter tabular numerals.
- Glass, blur, gradient text: none. The half ring is two borders, not a gradient.
- Breadcrumbs for wayfinding: unchanged.
- Craft floor: one bordered card in the article (no nested cards), no coloured side borders, no badges, no modal, no spinner. The half ring is a two-step status shape (read, then practised), not a percentage progress ring; numbers stay where sequence matters.

## 9. Test hooks

| Hook | Query |
|---|---|
| Drill line | `getByRole('link', { name: 'Ends with a drill: 3 shots' })` href `#practise`; absent without drills |
| Practise step | `getByRole('region', { name: 'Now practise it' })` with `id="practise"`; absent without drills |
| Open drill | within the step: `getByRole('link', { name: 'Open drill: <drill title>' })` |
| More line | within the step: text `And 1 more:` and `getByRole('link', { name: '<other drill title>' })` |
| Mark as read | within the step when drills exist: `getByRole('button', { name: 'Mark as read' })`; outside any step otherwise |
| Step before pager | the step precedes `getByRole('navigation', { name: 'Previous and next' })` in DOM order |
| Quiet next | `getByRole('link', { name: 'Skip to next lesson: <title>' })`; `Skip to next course: <course title>`; quiet `Back to Learn` |
| Normal next | `getByRole('link', { name: 'Next lesson: <title>' })` once every drill is complete or with no drills |
| Course marker text | lesson `listitem` text: `Not read yet` (unread), `Read` + `Drill 0 of 1 done` (half), `Read` + `Drill 1 of 1 done` (complete); markers have classes `markerHalf` / `markerDone` and `aria-hidden="true"` |
| Practise action | `getByRole('link', { name: 'Practise: <drill title>' })` href = drill href; no `Start:` or `Continue:` link in that course |
| Milestone row | `getByRole('link', { name: '<checkpoint title>' })` inside `getByRole('list', { name: 'Lessons' })`, its `listitem` after the covered lesson's; text `Checkpoint · 2 shots` |
| Resume, practise | `getByRole('link', { name: 'Practise <drill title> before moving on' })` |
| Continue, practise | `getByRole('region', { name: 'Continue' })` text `Practise before moving on ·` |
| Sidebar, practise | `getByRole('region', { name: 'Up next' })` text `Practise before moving on ·` |

### L9 E2E updates (same PR)

`tests/e2e/learn.spec.ts` reads "Holding steady", whose drill "Statue mode" stays open, so:

- Line 97: `/Next lesson.*Your camera's modes/` becomes `/next lesson.*Your camera's modes/i` (matches `Skip to next lesson: Your camera's modes`). The "Skip" text is acceptable: the test checks where the link goes, not its strength.
- Line 177: `/Next lesson/` becomes `/next lesson/i`.
- Line 114: the Resume line now reads `Practise Statue mode before moving on`; assert that link instead of `Next unread lesson: Your camera's modes`.
- Line 126: `/Next unread lesson:/` becomes `/Next unread lesson:|before moving on/`.
- Line 110: `Not read yet` has no capital-R `Read`, so the unread-row negative still holds.

U1 component assertions that change: assertion 4 (a read and complete lesson shows the tick disc, not its number) and the N2 count `svgs(ticked) - svgs(fresh)` (each tick disc adds one `Check`).

## Implementation notes

Deviations from this spec found in the built diff (2026-10-17):

- The drill line under the lesson title is a plain `<a href="#practise">` (a same-page fragment), not a Next.js `Link`.
- `LessonOutline.upNext` gains `drill?: { href; title }` for the Practise action, instead of the optional `href` and `title` named in section 7.
- Chromium names a hidden-suffix link "Open drill : <title>" (a space before the colon, because the hidden span is positioned; the same pattern as U1's Start and Continue). E2E should match these names by regex.

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **`drillSlots` instead of `drillCounts`.** The contract names `drillCounts?: Record<string, number>`; thumbs in the slots need the URLs, so the prop carries `Thumb[]` per drill and the count is derived. Default: `drillSlots`.
2. **`NextUp.practise` flag.** Continue, sidebar and Resume need to know the result came from `practiseFirst`. Default: a boolean on `NextUp`.
3. **Several drills.** Default: one card for the first open drill plus `And N more:` links. Alternative: a card per drill.
4. **Tick disc drops the number** for read and complete lessons (reverses U1 open question 4, as the owner asked for a full tick). Alternative: keep the number in the filled disc.
5. **Rail hidden below 1280 px** when the practise step renders. Alternative: keep it under the article as before (duplicated drill links).
6. **Heading stays "Now practise it"** after the drill is complete. Alternative: switch it to "Practice" once done.
7. **Compact outline** (lesson drawer and column) keeps N2's plain read tick; it does not show the half state.
8. **Two "Up next" meanings remain** (U1 open question 2): the course page row and the sidebar card now agree whenever a practise result exists.
