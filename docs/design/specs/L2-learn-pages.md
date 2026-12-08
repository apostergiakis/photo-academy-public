# L2 Learn pages: home, course, lesson, assignment brief — design spec

## 1. Subtask and sources

- Blueprint: [261015b_learn.md §4 L2](../../planning/completed/261015b_learn.md), "Learn pages: home, course, lesson,
  assignment brief"
- Mockups: [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Learn home" and "Phone: Learn home"
  (course list, gear line, camera-track marker); [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html)
  "Laptop: assignment wall" and "Phone: post shots" (breadcrumbs, title, brief with inline **Hard mode:**, large frame
  slots, meta line); [01-navigation.html](../mockups/01-navigation.html) option A (lesson header: breadcrumbs, title,
  lead; small frame slots)
- [visual-direction.md](../visual-direction.md) (layout per width, frame slots, breadcrumbs, bans; "Lesson reading page
  detail and empty/error states to be designed per PRD" — designed here)
- [PRD 02](../../prd/02-learn.md) user stories 1–4; [design spec §5 and §7](../../superpowers/specs/2026-10-15-photo-academy-design.md)
- [glossary](../../engineering/glossary.md): Course, Lesson, Assignment, Drill, Checkpoint, Capstone, Hard mode,
  Self-check, Gear profile
- Format and shell precedents: [4.3-app-shell.md](4.3-app-shell.md), [4.4-gear-picker.md](4.4-gear-picker.md); offline
  behaviour from [4.6-offline.md](4.6-offline.md)
- Data: `loadCatalog()`, `visibleLessons()`, `Markdown` from `@/domains/learning` (L1); `currentGearProfile()` and
  `loadGearProfiles()` from `@/domains/identity` (4.4)
- [PRODUCT.md](../../../PRODUCT.md) principles 1 and 2, Evidence on Hand
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Routes, all in `src/app/(app)/learn/`, thin, server components:

| Route | Page |
|---|---|
| `/learn` | Learn home (replaces the 4.3 placeholder) |
| `/learn/[course]` | Course page |
| `/learn/[course]/[lesson]` | Lesson page |
| `/learn/[course]/assignments/[assignment]` | Assignment page |

URL segments are matched against catalog slugs only (`<course>`, `<course>/<lesson>`, `<course>/<assignment stem>`),
never used as paths. No match → `notFound()`, which renders the 4.3 not-found page inside the shell (HTTP 404).

Out of scope here, so not rendered: the greeting and Continue card on Learn home and course progress bars (L7), the
Up next card (L7), Mark as read (L7), the assignment wall tabs and lightbox (L6), the upload sheet and slot actions
(L5), course cover photos (no content field; Open question 2).

## 2. Layout

Shell regions, padding, `h1` sizes and tab bar clearance are inherited from 4.3. Mobile-first CSS; `min-width: 768px`
and `min-width: 1024px` as the shell, plus one layout query at `min-width: 1280px` on the lesson page (Open question 3).

### Breadcrumbs (course, lesson, assignment pages)

`<nav aria-label="Breadcrumb"><ol>`; items separated by a 12 px Lucide `ChevronRight` (`aria-hidden`). Links 13 px
`--muted`, `inline-flex`, min height 44 px; the last item is plain text `--fg` 500 with `aria-current="page"`. Below
768 px only the last two items show (mockup 02 phone: "Leading lines › Drill"); the others are `display: none`. The tab
bar's Learn link covers the hidden first item.

| Page | Trail |
|---|---|
| Course | Learn › *Course title* |
| Lesson | Learn › Course title › *Lesson title* |
| Drill | Learn › Course title › covered lesson title › *Drill* |
| Checkpoint, Capstone | Learn › Course title › *Checkpoint* / *Capstone* |

### Learn home

DOM order: `h1` → Courses header row (`h2` "Courses", gear line) → course list or empty message. The Bookmarks section
is specified in [N3](N3-bookmarks.md).

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Width | full | max 720 px | max 720 px |
| Courses header | `h2` 24 px, gear line below it (8 px) | `h2` 26 px left, gear line right on one baseline (mockup 05) | same as tablet |
| Course row (U1 adds a right chevron and row states; layout unchanged) | stacked: title, summary, meta line | grid `1fr auto`: title and summary left, meta right | same as tablet |
| Title | Instrument Serif 22 px / 1.1 | 24 px | 24 px |
| Summary | 14 px / 1.5 `--muted` | same | same |
| Meta line | 13 px `--muted`, tabular figures: count, then track marker | same, right-aligned | same |

- `h1` "Learn", 24 px above the Courses header.
- Course rows are an `<ol>` with a 1 px `--line` rule between rows, 16 px vertical padding, no cards (the mockup's photo
  cards need cover images that do not exist; rows follow the mockup's phone list).
- Each row's title is the link; its `::after` stretches over the row so the whole row is a 44 px+ target, and the
  accessible name stays the title.
- Track marker: 14 px `Camera` or `Smartphone` icon plus "Camera track" / "Phone track", only for a course whose
  lessons are all one device (mockup 05 "Camera track").

### Course page

> **Superseded by [U1](U1-tappable-rows.md):** the lesson entry and assignment row layouts in the table below (native `<ol>` numbers, meta to the right from 768 px, title and meta on one line) are replaced by tappable rows. Copy, URLs and DOM order below still apply.

Completion ticks on the outline and previous/next at the end of a lesson or drill page are specified in [N2](N2-learn-navigation.md).

DOM order: breadcrumbs → `h1` course title → summary (lead) → hidden note → `h2` "Lessons" + outline →
`h2` "Checkpoints" + list (only if any) → `h2` "Capstone" + list (only if any).

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Width | full | max 720 px | max 720 px |
| Summary | 15 px / 1.6 `--muted`, 12 px below `h1`, max 56ch | 16 px | 16 px |
| Hidden note | 14 px `--muted`, 8 px below summary | same | same |
| `h2` | Instrument Serif 24 px, 32 px above, 12 px below | 28 px | 28 px |
| Lesson entry | number, title link (Inter 16 px 500), "5 min read" below | same; reading time right of title | same as tablet |
| Assignment row (nested under its lesson, 24 px indent) | title link 15 px, then "Drill · 6 shots", then small frame slots | title and meta on one line, slots below | same as tablet |

- Lessons are an `<ol>` (native numbers in `--muted`, tabular); the order carries information.
- Each lesson's assignments are a nested `<ul>`; small frame slots are 44 × 30 px, 6 px gap, wrap.
- Checkpoints and Capstone use the same assignment row, without the kind word in the meta ("4 shots").
- No drawer here: this page is the outline.

### Lesson page

One DOM, rearranged by grid areas. DOM order: header (breadcrumbs, `h1`, "5 min read", device note) → outline
(drawer below 1024 px, column from 1024 px) → body (Markdown, then tip box) → Assignments section. The Bookmark toggle
in the header is specified in [N3](N3-bookmarks.md).

| | Phone 390 px | Tablet 768 px | Laptop 1024–1279 px | Laptop 1440 px |
|---|---|---|---|---|
| Grid | one column | one column, max 65ch body | `outline body`; header spans both | `outline body rail`; header spans all |
| Outline | `<details>` drawer, closed | `<details>` drawer, closed | column 200 px, sticky `top: 24px` | column 220 px, sticky |
| Body | 16 px / 1.65, full width | 17 px / 1.65, max 65ch | 17 px / 1.65, max 65ch | same |
| Tip box | after body, 24 px above | same | same | same |
| Assignments | after tip box (rail under the lesson) | same | same | right rail 280 px, sticky `top: 24px` |
| Column gap | n/a | n/a | 40 px | 40 px |

- **Outline drawer** (below 1024 px): native `<details>` with `<summary>` "Course outline", 44 px high, full width,
  1 px `--line` top and bottom rules, 15 px 500, a 16 px `ChevronRight` before the label that rotates 90° when open.
  Inside: the compact outline. Closed on every page load. No JavaScript, no overlay, no focus trap.
- **Outline column** (from 1024 px): course title link (Instrument Serif 20 px) then the compact outline. Both the
  drawer and the column are rendered; the one not used at the width is `display: none` (4.3 precedent).
- **Compact outline** (row tints and current-page tint: [U1](U1-tappable-rows.md)): `<nav aria-label="Course outline"><ol>` of the visible lessons, each a link 14 px, 44 px min
  height; the current lesson has `aria-current="page"`, weight 600 and `--accent` text.
- **Markdown body:** lesson `h2` in Instrument Serif 28 px (24 px phone), 32 px above, 8 px below; paragraphs 16 px
  apart; links underlined, offset 3 px; lists with 24 px indent.
- **Tip box** (`GearTip`): 1 px `--line` border, 14 px radius, padding 16 px (phone) / 20 px; heading row with a 20 px
  `Camera` or `Smartphone` icon and `h2` "On your *gear name*" (Instrument Serif 22 px); tip `title` as `h3` Inter
  16 px 600; tip body as Markdown 15 px / 1.6.
- **Assignments section:** `h2` "Assignments" (Instrument Serif 24 px); one entry per assignment: title link
  (Instrument Serif 22 px), meta "Drill · 6 shots" (13 px `--muted`), small frame slots.

### Assignment page

Single column, max 720 px at all widths (mockup 02 has no outline column). DOM order: breadcrumbs → `h1` → objective
→ frame slots → progress line and posting line → brief → rule → hard mode → device note → `h2` "Self-check" + list →
covers line → body (Markdown, only if non-empty).

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Objective | 17 px / 1.5 `--fg`, 12 px below `h1`, max 62ch | 18 px | 18 px |
| Large frame slots | grid, 3 columns, 8 px gap, aspect 3 : 2 | flex wrap, 150 × 100 px, 10 px gap | same as tablet |
| Progress line | 13 px `--muted`, 8 px below slots | same | same |
| Brief, rule, hard mode | 15 px / 1.6 `--fg`, max 62ch, 12 px apart | same | same |
| `h2` "Self-check" | Instrument Serif 24 px, 28 px above | 26 px | 26 px |
| Self-check list | `<ol>`, 15 px / 1.5, 8 px between items | same | same |

- **Large frame slot** (empty, L2): 1.5 px dashed `--muted` border, 6 px radius, `--bg` fill; centred 20 px `Camera`
  icon above the visible text "Shot *n*" (12 px `--muted`). Not interactive (§4).
- Brief, rule and hard mode are three paragraphs; "Rule:" and "Hard mode:" are bold run-in labels inside their
  paragraph (mockup 02's inline **Hard mode:**), not headings or kickers.

No horizontal scroll from 320 px on any page; long titles wrap with `overflow-wrap: anywhere`.

## 3. States

Gear input to every page: `resolveGear(currentGearProfile(), loadGearProfiles())` (§9). `set` filters by its device;
`none` and `error` show everything.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Home, gear set | gear `set` | gear line "Showing lessons for Nikon Z30" + links "Change gear" and "Show all" (to `/me`, where Show all lessons clears the gear; see [4.4](4.4-gear-picker.md)); each course with its visible lesson count | open a course |
| Home, no gear | gear `none` (null, or a slug no longer in content) | gear line "Showing all lessons." + link "Pick your gear on Me"; counts include every lesson | pick gear |
| Home, gear error | gear `error` | gear line with `AlertCircle` icon: "Couldn't load your gear, so all lessons are shown." + link "Try again" (`/learn`); counts include every lesson | try again |
| Home, empty catalog | catalog has no courses | Courses header and gear line, then "No courses yet. They'll appear here once the first one is published." | none |
| Home, course all hidden | gear `set`, course has lessons, none visible | row stays listed and linked; count "No lessons for your gear"; track marker | open course |
| Course, default | course slug found | outline of visible lessons with their assignments; Checkpoints and Capstone sections when present | open a lesson |
| Course, some hidden | gear `set`, hidden count > 0 | hidden note, e.g. "2 camera-only lessons hidden" | open a lesson |
| Course, all hidden | gear `set`, course has lessons, none visible | under `h2` "Lessons": "None of this course's lessons are for your *gear name*." + hidden note + link "Change gear on Me" | change gear |
| Course, no lessons | course has no lesson files | under `h2` "Lessons": "No lessons in this course yet." | Learn (breadcrumb) |
| Lesson, default | lesson slug found in that course | body, Assignments section | open an assignment |
| Lesson, with tip | a tip file exists for (lesson, gear slug) | tip box after the body | n/a |
| Lesson, no tip | no tip file, or gear `none` / `error` | no tip box, no placeholder | n/a |
| Lesson, other device | gear `set`, lesson device is the other kind | page renders in full; device note under the meta line; its assignments listed unfiltered; it is not in the outline (no `aria-current`) | read it |
| Lesson, no assignments | `assignments[]` empty or all filtered out | Assignments section not rendered | n/a |
| Assignment, default | assignment slug found in that course | full brief, `shots_required` empty slots, "0 of N shots", posting line | read the brief, go shoot |
| Assignment, no hard mode | `hard_mode` absent | hard mode paragraph not rendered | n/a |
| Assignment, other device | gear `set`, assignment device is the other kind | page renders in full plus device note | n/a |
| Unknown slug | course, lesson or assignment not in the catalog, or not in the course in the URL | 4.3 not-found page inside the shell, HTTP 404 | Go to Learn |
| Loading | navigation pending | `learn/loading.tsx` skeleton: breadcrumb bar 120 × 12 px, `h1` bar 60 % × 36 px, three text bars 100/90/70 % × 14 px; `--line` fill, 4 px radius, static (no shimmer) | none |
| Content error | `loadCatalog()` rejects | `learn/error.tsx`: `h1` "Couldn't load this page", line, button "Try again" (`reset()`), link "Go to Learn" | try again |
| Offline | navigation without a network | the 4.6 offline page (service worker); no Learn-specific handling, no lesson caching in L2 | as 4.6 |
| Hover (pointer) | over a title or outline link | underline, offset 3 px; nothing moves | n/a |
| Focus-visible | keyboard | global 2 px `--accent` ring, 2 px offset; the stretched course-row link draws its ring around the whole row | n/a |

Not applicable here: private vs shared Shot (no Shots until L5/L6); optimistic updates and undo (nothing is written).

## 4. Interactions

- All navigation is `next/link`. Each page sets `<title>` via `generateMetadata` ("*Title* · Photo Academy"), so the
  Next route announcer reads it. Focus follows the framework default; no custom focus moves.
- **Outline drawer:** native `<details>`/`<summary>`; Enter or Space toggles; the browser exposes expanded/collapsed.
  Chevron rotation 120 ms ease-out, removed by the global reduced-motion rule. Following a link inside it navigates; the
  next page renders it closed.
- **Frame slots in L2 are not interactive.** They render as a list of figures, not disabled buttons: a disabled button
  is skipped by Tab and announced as "dimmed", which says "broken" rather than "not yet". The progress and posting lines
  say why nothing can be added. L5 replaces each slot's content with a `<button>` named "Add shot *n* of *N*"
  (ui-implementation), keeping the list.
- **Small frame slots** (course outline, Assignments section) are decorative strips (`aria-hidden="true"`); the visible
  "6 shots" text carries the count.
- **Course rows** on Learn home: one link per row (the title), stretched over the row.
- **Gear links:** "Change gear", "Pick your gear on Me" and "Change gear on Me" go to `/me`; "Try again" goes to
  `/learn`.
- **Error page:** "Try again" calls `reset()`; "Go to Learn" links to `/learn`.
- No client components except `learn/error.tsx` (a Next requirement); every other piece is a server component.

## 5. Copy

`*name*` is the Gear profile `name` from content (Nikon Z30, Phone); `*N*` is a number. Plural rules are exact: 1 takes
the singular.

| Where | String |
|---|---|
| Home `h1` | Learn |
| Home `h2` | Courses |
| Gear line, set | Showing lessons for *name* |
| Gear link, set | Change gear |
| Gear line, none | Showing all lessons. |
| Gear link, none | Pick your gear on Me |
| Gear line, error | Couldn't load your gear, so all lessons are shown. |
| Gear link, error | Try again |
| Empty catalog | No courses yet. They'll appear here once the first one is published. |
| Course count | 1 lesson · *N* lessons |
| Course count, all hidden | No lessons for your gear |
| Course count, no lessons | No lessons yet |
| Track marker | Camera track · Phone track |
| Course `h2`s | Lessons · Checkpoints · Capstone |
| Hidden note, phone gear | 1 camera-only lesson hidden · *N* camera-only lessons hidden |
| Hidden note, camera gear | 1 phone-only lesson hidden · *N* phone-only lessons hidden |
| Course all hidden | None of this course's lessons are for your *name*. |
| Course all hidden link | Change gear on Me |
| Course no lessons | No lessons in this course yet. |
| Reading time | *N* min read |
| Drawer summary | Course outline |
| Outline nav name | Course outline |
| Tip box `h2` | On your *name* |
| Lesson assignments `h2` | Assignments |
| Kind labels | Drill · Checkpoint · Capstone |
| Assignment meta (lesson page, course outline under a lesson) | *Kind* · 1 shot · *Kind* · *N* shots |
| Assignment meta (Checkpoints, Capstone sections) | 1 shot · *N* shots |
| Rule label | Rule: |
| Hard mode label | Hard mode: |
| Self-check `h2` | Self-check |
| Frame slot visible text | Shot *n* |
| Frame slot full text (screen readers) | Shot *n* of *N*, empty |
| Frame list name | Shot frames |
| Progress line | 0 of 1 shot · 0 of *N* shots |
| Posting line | Posting shots arrives in a later update. |
| Covers line label | Covers: (then the covered lessons as links, comma-separated, in `covers` order) |
| Device note, lesson | This lesson is written for a camera. Your gear is *name*, so it's hidden from the course outline. |
| Device note, lesson (phone lesson) | This lesson is written for a phone. Your gear is *name*, so it's hidden from the course outline. |
| Device note, assignment | This *kind* is written for a camera. Your gear is *name*, so it's hidden from the course outline. (phone: "for a phone"; *kind* lower case: drill, checkpoint, capstone) |
| Error `h1` | Couldn't load this page |
| Error line | Something went wrong reading the lessons. Try again, or go back to Learn. |
| Error button | Try again |
| Error link | Go to Learn |
| Page titles | Learn · Photo Academy; *Course title* · Photo Academy; *Lesson title* · Photo Academy; *Assignment title* · Photo Academy |

- Titles, summaries, bodies, briefs and tips come from content; the UI hard-codes none of them, nor the gear names.
- No counts beyond the catalog's own (no learners, no invented progress); progress words arrive with L7.

## 6. Accessibility

- **Landmarks and headings:** one `h1` per page. Breadcrumbs `<nav aria-label="Breadcrumb">`; compact outline
  `<nav aria-label="Course outline">` (only the visible variant is in the accessibility tree); tip box
  `<aside aria-labelledby>` (complementary "On your *name*"); Assignments `<section aria-labelledby>` (region
  "Assignments"). Heading levels never skip: page `h1`, section `h2`, tip title `h3`. Lesson Markdown starts at `h2`.
- **Lists:** course rows `<ol aria-labelledby="courses-heading">`; lessons `<ol aria-labelledby="lessons-heading">`;
  frame slots `<ol aria-label="Shot frames">`, one `<li>` per slot whose text is "Shot *n*" plus a visually hidden
  " of *N*, empty"; self-check `<ol aria-labelledby="self-check-heading">`.
- **Focus order, Learn home:** shell → gear link → each course link in order.
- **Focus order, course page:** shell → breadcrumb links → gear link (all hidden only) → for each lesson: lesson link,
  then its assignment links → checkpoint links → capstone links.
- **Focus order, lesson page:** shell → breadcrumb links → drawer summary (below 1024 px) or outline column links (from
  1024 px) → links inside the body → tip links → assignment links. The rail comes last in DOM order at 1440 px, matching
  its right-column position after the reading column.
- **Focus order, assignment page:** shell → breadcrumb links → covers links → body links. Frame slots are not
  focusable.
- **Names:** every link is named by its visible text. Icons are `aria-hidden="true"`. The current breadcrumb and the
  current outline lesson carry `aria-current="page"`.
- **Not by colour alone:** current outline lesson uses weight 600 as well as `--accent`; the gear error has an icon and
  words; device notes are words with an icon.
- **Targets:** breadcrumb, outline, gear and course links ≥ 44 px high; course rows full-row; drawer summary 44 px full
  width; inline links inside Markdown are exempt (WCAG 2.5.8 inline exception).
- **Reduced motion:** the chevron rotation is the only motion; the global rule removes it. Skeletons do not animate.
- **Zoom and reflow:** at 400 % (320 CSS px) every page is one column with no horizontal scroll; large frame slots
  reflow to 3 columns.

Contrast (tokens only; values from `src/app/tokens.css`):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (titles, body, brief, current crumb) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (summary, meta, crumbs, gear line, notes, slot text) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--accent` on `--bg` (current outline lesson, focus ring) | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–6.9:1 | 4.5:1 text, 3:1 ring |
| `--muted` dashed slot border on `--bg` | 5.3:1 | same | same | 6.7:1 | 3:1 (shape cue) |

`--line` (row rules, tip box border, drawer rules, skeleton fill) is never the only cue for anything.

## 7. Tokens and components

- **Tokens used:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens, no
  hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75, `currentColor`): `ChevronRight` (breadcrumbs, drawer), `Camera`,
  `Smartphone` (track marker, tip heading, device note, large empty slot uses `Camera`), `AlertCircle` (gear error).
- **Type:** `h1`, `h2`, course and assignment titles in Instrument Serif 400; everything else Inter; tabular figures
  for counts and lesson numbers (already global).
- **Components** (new, server, `src/domains/learning/ui/`; names from the Blueprint):
  - `CourseCard`: one course row on Learn home (a row, not a card; name kept for the Blueprint)
  - `LessonOutline`: `variant="full"` (course page: lessons with nested assignments) and `variant="compact"` (lesson
    page drawer and column)
  - `GearTip`: the tip box
  - `FrameSlots`: `size="small"` (decorative strip) and `size="large"` (assignment page list)
  - `AssignmentBrief`: objective, slots, progress and posting lines, brief, rule, hard mode, self-check, covers
  - `Breadcrumbs`: the trail (lives in `learning/ui/` until a second context needs it)
  - `DeviceNote`: shared device note line used by the lesson and assignment pages
  - `views.tsx`: the four page views (`LearnHomeView`, `CourseView`, `LessonView`, `AssignmentView`), server
    components exported from the index so routes stay thin and import only `@/domains/learning`. `GearTip` stays
    internal (its name clashes with the `GearTip` content type)
- **Reused:** `Markdown` (L1) for lesson body, tip body and assignment body; the 4.3 not-found page; `page.module.css`
  `.lead` and `.link` patterns.
- **Route files:** `learn/page.tsx`, `learn/[course]/page.tsx`, `learn/[course]/[lesson]/page.tsx`,
  `learn/[course]/assignments/[assignment]/page.tsx`, `learn/loading.tsx`, `learn/error.tsx` (client).

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none; the kind word sits after the title in the meta line and as the last breadcrumb, never
  above a heading. "Rule:" and "Hard mode:" are run-in labels inside paragraphs.
- Breadcrumbs for wayfinding: yes, on every page below Learn home.
- Decorative monospace: none.
- Glass and backdrop blur: none; the drawer is an inline disclosure on `--bg`.
- Gradient text: none.
- Craft floor: no same-size card grid (course rows), no nested cards (the tip box is the only bordered box), no
  coloured side border on the current lesson (weight and colour instead), no modal, no spinner (skeleton), no grey text
  under 4.5:1, errors name the problem and the recovery, no sparklines or progress rings.

## 9. Test hooks

### Pure page models (unit tests)

All live in `src/domains/learning/domain/` (no `next/*`, React or Supabase imports) and are exported from
`@/domains/learning`. Tests: `tests/unit/learning/learn-page-model.test.ts` and `gear-tip.test.ts`.

```ts
type GearProfileLike = { slug: string; name: string; device: 'camera' | 'phone' }
type CurrentGearLike = { status: 'loaded'; slug: string | null } | { status: 'error' }

type Gear =
  | { status: 'set'; slug: string; name: string; device: 'camera' | 'phone' }
  | { status: 'none' } // null slug, or a slug not in profiles
  | { status: 'error' }

type Crumb = { label: string; href: string | null } // last crumb: href null
type AssignmentItem = {
  slug: string // "<course>/<stem>"
  href: string // "/learn/<course>/assignments/<stem>"
  title: string
  kind: 'drill' | 'checkpoint' | 'capstone'
  kindLabel: 'Drill' | 'Checkpoint' | 'Capstone'
  shotsRequired: number
  shotsLabel: string // "1 shot" | "6 shots"
}

/** Turns identity's read into the learning gear input. */
function resolveGear(current: CurrentGearLike, profiles: GearProfileLike[]): Gear

/** "1 camera-only lesson hidden" | "N camera-only lessons hidden" | "… phone-only …"; null when count is 0 or gear is not set. */
function hiddenNote(hiddenCount: number, gear: Gear): string | null

/** Tip for (lesson, profile), or null; null profile → null. */
function gearTipFor(catalog: Catalog, lessonSlug: string, profileSlug: string | null): GearTip | null

function learnHomeModel(catalog: Catalog, gear: Gear): {
  gearLine: { text: string; link: { label: string; href: string }; isError: boolean }
  courses: {
    slug: string
    href: string // "/learn/<course>"
    title: string
    summary: string
    lessonCount: number // visible lessons
    countLabel: string // "1 lesson" | "N lessons" | "No lessons for your gear" | "No lessons yet"
    track: 'camera' | 'phone' | null // all lessons one device kind; null for mixed, 'any' or none
  }[] // by course `order`; [] = empty catalog
}

function coursePageModel(catalog: Catalog, courseSlug: string, gear: Gear): null | {
  title: string
  summary: string
  breadcrumbs: Crumb[]
  lessons: {
    slug: string
    href: string // "/learn/<course>/<lesson>"
    title: string
    readingLabel: string // "5 min read"
    assignments: AssignmentItem[] // from the lesson's assignments[], device-filtered, in that order
  }[] // visible lessons by `order`
  checkpoints: AssignmentItem[] // kind checkpoint, in this course, listed by no lesson, device-filtered, by slug
  capstones: AssignmentItem[] // same rule, kind capstone
  hiddenNote: string | null
  empty: null | 'no-lessons' | 'all-hidden'
}

function lessonPageModel(catalog: Catalog, courseSlug: string, lessonSlug: string, gear: Gear): null | {
  title: string
  readingLabel: string
  body: string
  courseTitle: string
  courseHref: string
  breadcrumbs: Crumb[]
  deviceNote: string | null
  tip: { heading: string; title: string; body: string; device: 'camera' | 'phone' } | null // heading "On your <name>"
  assignments: AssignmentItem[] // device-filtered, unless the lesson itself is for the other device
  outline: { title: string; href: string; current: boolean }[] // visible lessons
}

function assignmentPageModel(catalog: Catalog, courseSlug: string, assignmentStem: string, gear: Gear): null | {
  title: string
  kind: 'drill' | 'checkpoint' | 'capstone'
  kindLabel: string
  objective: string
  brief: string
  constraint: string
  hardMode: string | null
  selfCheck: string[] // exactly 3; Zod guarantees it at parse time, so the model type is not a tuple
  shotsRequired: number
  progressLabel: string // "0 of 1 shot" | "0 of N shots"
  slots: { label: string; srLabel: string }[] // length shotsRequired; "Shot 2", "Shot 2 of 6, empty"
  breadcrumbs: Crumb[] // drill: Learn › Course › covered lesson › Drill
  covers: { title: string; href: string }[] // in covers order
  deviceNote: string | null
  body: string
}
```

Rules the tests pin:

- Filtering device is `gear.device` when `set`, else `null` (all lessons); assignments use the same rule as lessons
  (`any` always shows).
- `null` model ⇔ `notFound()`: unknown course; lesson or assignment whose slug `<courseSlug>/<x>` is not in the
  catalog (a real lesson under the wrong course URL is `null`).
- A lesson or assignment for the other device is **not** `null`: the model returns it with `deviceNote` set. `none`
  and `error` gear never produce a device note or a hidden note.
- `gearTipFor` matches both `lesson` and `profile` exactly; another profile's tip is never returned.
- Copy strings in the models equal §5 exactly, including singular forms.

### Rendered hooks (manual verifier now, L9 E2E later)

| Hook | Query |
|---|---|
| Home heading | `getByRole('heading', { level: 1, name: 'Learn' })` |
| Course list | `getByRole('list', { name: 'Courses' })`; rows `getByRole('link', { name: '<course title>' })` |
| Gear line | text "Showing lessons for Nikon Z30"; `getByRole('link', { name: 'Change gear' })` |
| No gear | text "Showing all lessons."; `getByRole('link', { name: 'Pick your gear on Me' })` |
| Breadcrumbs | `getByRole('navigation', { name: 'Breadcrumb' })`; current item has `aria-current="page"` |
| Lessons outline | `getByRole('list', { name: 'Lessons' })`; lesson links by title |
| Hidden note | text "2 camera-only lessons hidden" (phone user) |
| Drawer | below 1024 px: `getByText('Course outline')` summary; after toggle, `getByRole('navigation', { name: 'Course outline' })` visible |
| Outline column | at 1440 px: `getByRole('navigation', { name: 'Course outline' })` visible without toggling; current link `aria-current="page"` |
| Tip box | `getByRole('complementary', { name: 'On your Nikon Z30' })`; count 0 when no tip |
| Lesson assignments | `getByRole('region', { name: 'Assignments' })` |
| Frame slots | `getByRole('list', { name: 'Shot frames' })` has `shots_required` `listitem`s; first has text "Shot 1 of N, empty"; `getAllByRole('button', { name: /Add shot/ })` count 0 in L2 |
| Self-check | `getByRole('list', { name: 'Self-check' })` has 3 items |
| Hard mode | text "Hard mode:" present only when `hard_mode` is set |
| Not found | unknown slug: status 404, `getByRole('heading', { level: 1, name: 'Page not found' })` |

## 10. Open questions

Defaults below are applied in this spec; the owner may override at PR review.

1. **Greeting and Continue card (mockup 05).** Not in L2: the Continue card needs progress (L7), and "Good evening"
   needs the user's time zone (a server render would use the server's). Default: `h1` "Learn" now; L7 decides the
   greeting.
2. **Course cover photos (mockup 05 laptop cards).** Content has no image field, so Learn home uses the mockup's phone
   row layout at every width. Adding a `cover` field is a content schema decision.
3. **Lesson rail breakpoint.** At 1024 px the shell sidebar (220) + outline (200) + rail (280) leave under 300 px to
   read, so the right rail starts at 1280 px; 1024–1279 px keeps the rail under the lesson. This adds one layout query,
   not a token; confirm.
4. **"Phone" in sentences.** Copy uses the profile `name` verbatim: "Showing lessons for Phone", "On your Phone". Accept,
   or add a lower-case display form to the gear profile content.
5. **Checkpoint and capstone order** on the course page is by slug (assignments have no `order`). If authors need a
   different order, an `order` field on assignments is a content schema change.
6. **Phone breadcrumbs** show only the last two items (mockup 02 phone). The first items are hidden on phone; the tab
   bar's Learn link replaces them.
