# N2 Learn navigation: previous and next, completion ticks, resume — design spec

## 1. Subtask and sources

- Blueprint: [261016c_learn-navigation-progress.md, N2](../../planning/completed/261016c_learn-navigation-progress.md), "Lesson and course navigation, completion ticks, resume", including the Appendix architect notes
- Prior specs this extends, unchanged except where stated: [L2](L2-learn-pages.md) (lesson grid, course outline, compact outline, assignment page, breadcrumbs, copy rules), [L7](L7-progress.md) (Mark as read, Continue card, Up next, " · Completed" on the assignment page)
- Mockup: [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Learn home" and "Phone: Learn home". The small muted line under the `h1` is the slot the resume line uses; the Continue card is L7's, untouched. No mockup shows previous and next or ticks; both are derived from L2 and L7.
- [visual-direction.md](../visual-direction.md) (breadcrumbs, bans); [PRD 02](../../prd/02-learn.md); [glossary](../../engineering/glossary.md): Lesson, Course, Assignment, Drill, Checkpoint, Capstone
- [PRODUCT.md](../../../PRODUCT.md) principles 1 and 2: the next shooting task stays the Continue card; navigation is quiet chrome at the end of the reading column
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Nothing here is written to the database. Ticks and resume read L7's `lesson_progress` and `assignment_progress` through the user's client; previous and next come from catalog `order`.

## 2. Layout

Mobile-first; breakpoints and shell from 4.3 and L2 (phone < 768, tablet 768–1023, laptop ≥ 1024, lesson rail from 1280). Light and dark differ only by tokens.

### The visible sequence (shared rule)

One ordered list drives previous, next and resume: courses by `order`, then each course's lessons visible for the gear by `order` (L2 filtering: gear `set` filters by device, `none` and `error` show all). Courses with no visible lessons contribute nothing.

### Lesson footer (lesson page)

- **Superseded 2026-10-17 by [U2](U2-practice-first.md):** the pager next link reads "Skip to next lesson" (or "Skip to next course") and is quiet while a drill of the lesson is open; the practise step now sits before the pager.

DOM order inside the `<article>`: prose → tip box (if any) → L7 Mark as read (the `endOfLesson` slot, unchanged) → **lesson pager** `<nav aria-label="Previous and next">`. The Assignments section and "Your shots" wall follow the article as before.

| | Phone 390 px | Tablet 768 px | Laptop 1024–1279 / 1440 px |
|---|---|---|---|
| Position | 24 px below the Mark as read status line | same | same, in the body column (rail stays right from 1280) |
| Grid | 2 equal columns, 8 px gap | 2 equal columns, 12 px gap, max 65ch (body width) | same as tablet |
| Previous | column 1 | column 1 | column 1 |
| Next | column 2; spans both columns when there is no Previous | column 2 always | column 2 always |
| Item min height | 64 px | 64 px | 64 px |
| Direction line | 13 px `--muted` | same | same |
| Title line | Inter 15 px 500 `--fg`, wraps (`overflow-wrap: anywhere`), no clamp | 16 px | 16 px |

Pager item (a link): `display: flex`, `align-items: center`, 8 px gap, padding 12 px 14 px, 1 px `--line` border, 10 px radius, `--bg` fill, no underline at rest. Text block is two stacked lines: the direction line, then the neighbour title. Icon: 16 px Lucide, stroke 1.75, `currentColor` in `--muted`, `aria-hidden`.

| Item | Side | Direction line | Title line | Icon |
|---|---|---|---|---|
| Previous lesson | left, text left-aligned | Previous lesson | previous lesson title | `ChevronLeft` before the text |
| Next lesson | right, text right-aligned | Next lesson | next lesson title | `ChevronRight` after the text |
| Next course | right | Next course | next course title | `ChevronRight` after the text |
| Back to Learn | right | none (one line) | "Back to Learn" in the title style | `ChevronRight` after the text |

- Previous stays inside the course: the first visible lesson of every course has no Previous (the breadcrumb and outline lead back).
- Next crosses courses: the last visible lesson of a course shows "Next course", linking to that course's first visible lesson; courses with no visible lessons are skipped. The last visible lesson of the last such course shows "Back to Learn" (`/learn`).
- A lesson for the other device (not in the outline, L2 device note) renders **no pager**. Mark as read stays (L7).

### Assignment page footer

DOM order: L2 / L7 assignment content → "More shots" wall (if any) → **lesson pager**, same component and layout as the lesson footer, inside the 720 px column, 32 px above.

| Assignment | Previous side | Next side |
|---|---|---|
| Drill (listed in a lesson's `assignments[]`) | "Back to lesson" + owning lesson title, `ChevronLeft` | the owning lesson's Next item (Next lesson, Next course or Back to Learn) |
| Drill whose owning lesson is for the other device | "Back to lesson" + title | none (the owning lesson has no Next) |
| Checkpoint, Capstone (no owning lesson) | none | none; no pager at all. The breadcrumb's course link is the way back. |

Owning lesson: the first lesson by `order` in the assignment's course whose `assignments[]` lists the stem, preferring a visible one (same first-owner rule as L7 `nextUp`). When Back to lesson is the only item it stays in column 1 at every width.

### Completion ticks

A tick is a 14 px Lucide `Check` (stroke 1.75, `--muted`, `aria-hidden`) plus a word. No colour change, no badge.

| Where | Row today (L2) | With tick |
|---|---|---|
| Course page, lesson entry | title link, then meta "5 min read" | meta "5 min read · `Check` Read" (visible word) |
| Course page, assignment under a lesson | title link, meta "Drill · 6 shots", small slots | meta "Drill · 6 shots · `Check` Complete" |
| Course page, Checkpoints and Capstone rows | meta "4 shots" | meta "4 shots · `Check` Complete" |
| Lesson page, Assignments section (rail) | meta "Drill · 6 shots" | meta "Drill · 6 shots · `Check` Complete" (same `AssignmentList`) |
| Lesson page, compact outline (drawer and column) | link, 44 px row | link, then the `Check` icon at the row end, with a visually hidden "Read" |

- **Superseded by [U1](U1-tappable-rows.md) for the course page:** meta stacks under the title at every width, so the tick follows the meta on that line at all widths; U1 also prefers a filled number disc over a tick for the marker (the "Read" word stays). The next sentence is historical.
- Phone and tablet: the course page meta sits under the title (L2); the tick follows the existing meta text on the same line and wraps with it. Laptop: meta right of the title (L2), tick at its end.
- Compact outline row: `display: flex; align-items: center; gap: 8px`; the link takes the remaining width (keeps its 44 px height); the icon is `flex: none`. The current lesson keeps L2's `--accent` and weight 600 on the link; its tick stays `--muted`.
- The tick is never inside a link: link names stay the titles (L2 hooks unchanged).

### Resume line (Learn home)

- **Superseded 2026-10-17 by [U2](U2-practice-first.md):** when the most recently read lesson has an open drill, the line reads "Practise *drill title* before moving on" and links to that drill. The rules below apply when no drill is open.

DOM order: `h1` "Learn" → **resume line** → L7 Continue card → Courses header → course list. It sits where mockup 05 has its small line under the `h1`.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Position | 4 px below `h1` | same | same |
| Line | `<p>`, 14 px; wraps | same | same |
| Link | `inline-flex`, `align-items: center`, min 44 px high, 6 px gap: "Next unread lesson:" in `--muted`, then the lesson title in `--fg` 500, then 16 px `ArrowRight` (`aria-hidden`) | same | same |
| Course | after the link: " · *Course title*" in `--muted`, not a link | same | same |

- The Continue card keeps its 24 px top margin below the line. When the card is absent (L7 `nextUp` null or error), the Courses header keeps its 24 px below the line.
- No card, no border, no icon before the text: the line is chrome; the card stays the primary action (principle 2).
- Hover: title underlined, offset 3 px.

No horizontal scroll from 320 px; long titles wrap.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Lesson, middle of course | visible lesson with visible neighbours | Previous lesson + Next lesson | Next lesson |
| Lesson, first of course | first visible lesson of its course | Next only (phone: full row) | Next lesson |
| Lesson, last of course | last visible lesson, a later course has a visible lesson | Previous + Next course | Next course |
| Lesson, next courses hidden | the following course(s) have no visible lessons | Next course skips them to the first course that has one | Next course |
| Lesson, very last | last visible lesson of the last course with visible lessons | Previous + Back to Learn | Back to Learn |
| Lesson, only one visible anywhere | single visible lesson in the catalog | Back to Learn only | Back to Learn |
| Lesson, other device | gear `set`, lesson is for the other device | no pager; L2 device note; Mark as read stays | Mark as read |
| Lesson, gear none or error | gear not `set` | sequence includes every lesson | Next |
| Drill page | drill with an owning lesson | Back to lesson + the owner's Next item | Next |
| Drill, owner other device | owning lesson hidden for the gear | Back to lesson only | Back to lesson |
| Checkpoint or Capstone page | no owning lesson | no pager | breadcrumb course link |
| Ticks, nothing done | no progress rows | rows exactly as L2 | open a lesson |
| Ticks, some done | rows exist for catalog slugs | "Read" / "Complete" on those rows only | open the next unticked row |
| Ticks, orphaned rows | a row's slug is not in the catalog | ignored; nothing renders for it | n/a |
| Ticks, other-device lesson read | read row for a lesson hidden by the gear | not shown (the lesson is not listed) | n/a |
| Resume, new learner | no read rows (or none in the visible sequence) | "Next unread lesson: *first visible lesson*" | open it |
| Resume, mid-way | latest read lesson in the sequence has an unread lesson after it | the first unread lesson after it | open it |
| Resume, wrap | every lesson after the latest read one is read, an earlier one is not | the first unread lesson from the start | open it |
| Resume, all read | every visible lesson read | line absent; no message | Continue card or courses |
| Resume, empty catalog or all hidden | sequence empty | line absent; L2 empty or count copy | n/a |
| Resume, Continue absent | L7 `nextUp` null, resume exists | resume line, then the Courses header; no card | open the lesson |
| Progress load fails | `loadProgress` throws | Learn home, course, lesson and assignment pages: L2 `learn/error.tsx` (Learn home already awaits it in L7; the course page now does too) | Try again |
| Loading | navigation pending | L2 `learn/loading.tsx`, unchanged | none |
| Offline navigation | no network | 4.6 offline page | as 4.6 |
| Hover (pointer) | over a pager item | border `--muted`, title underlined (offset 3 px); nothing moves | n/a |
| Focus-visible | keyboard | global 2 px `--accent` ring, 2 px offset, on the whole pager item | n/a |

Resume rules, pinned for tests:

1. Anchor: the most recently read lesson (`read_at` latest) that is in the visible sequence. Read rows for orphaned slugs or other-device lessons are skipped, and the next most recent is used.
2. From the anchor, the first unread lesson after it in the sequence.
3. None after it: the first unread lesson from the start of the sequence.
4. No anchor (nothing read in the sequence): the first lesson of the sequence.
5. All read, or the sequence is empty: no resume (`null`).

`read_at` is insert-only (DL-0013), so re-opening an older read lesson never moves the anchor.

Not applicable: private vs shared Shot (no Shots shown here); optimistic updates and undo (nothing is written).

## 4. Interactions

- Every pager item, the resume link and outline links are `next/link`. No client components are added.
- Tab reaches each pager item once; Enter follows it. The route announcer reads the new page title (L2). No custom focus moves.
- Ticks are not interactive. They update on the next render after Mark as read (L7's `revalidatePath('/learn', 'layout')`) or an assignment completing.
- Mark as read and the pager are independent: tapping Next does not mark the lesson read (Blueprint risk: Resume depends on Mark as read, which sits directly above Next).
- Motion: none. Hover changes colour and underline only.

## 5. Copy

| Where | String |
|---|---|
| Pager nav name | Previous and next |
| Previous direction line | Previous lesson |
| Next direction line | Next lesson |
| Next course direction line | Next course |
| Last lesson | Back to Learn |
| Assignment back direction line | Back to lesson |
| Pager title line | the neighbour's lesson title, or the next course's title (from content) |
| Visually hidden separator between the two lines | ": " (so names read "Next lesson: Leading lines") |
| Lesson tick (course page, visible) | Read |
| Lesson tick (compact outline, visually hidden) | Read |
| Assignment tick (visible) | Complete |
| Tick separator | " · " before the icon, as in L2 meta lines |
| Resume link | Next unread lesson: *lesson title* |
| Resume course | · *Course title* |

- No new error, empty or offline strings: those states reuse L2 and 4.6 copy.
- No guilt copy: nothing for all read, nothing for not started, no streaks or counts beyond L7's.
- The assignment page itself keeps L7's " · Completed" suffix; lists say "Complete" per the acceptance criterion (Open question 2).

## 6. Accessibility

- **Landmarks:** the pager is `<nav aria-label="Previous and next">`, rendered only when it has at least one item. The lesson page then has Primary, Breadcrumb, Course outline and Previous and next navs, all distinct. The pager is a `<ul>` of up to two `<li>`; no `rel` attributes needed.
- **Names:** pager items are named by their content: direction line + hidden ": " + title, giving "Previous lesson: *title*", "Next lesson: *title*", "Next course: *course title*", "Back to lesson: *title*", "Back to Learn". Label in name holds (WCAG 2.5.3). Resume link: "Next unread lesson: *title*". Icons `aria-hidden="true"`.
- **Ticks:** on the course page and in rails the word is visible text in the meta, after the link, so it is read in list context. In the compact outline the icon is `aria-hidden` and a sibling `<span class="srOnly">Read</span>` follows the link inside the same `<li>`. Link names stay the bare titles.
- **Focus order, lesson page:** L7 order → body links → tip links → Mark as read → Previous → Next → assignment links → wall thumbs.
- **Focus order, assignment page:** L2 / L7 order → More shots thumbs → Back to lesson → Next.
- **Focus order, Learn home:** shell → resume link → Open *kind* → Read lesson → gear link → course links.
- **Focus order, course page:** unchanged (ticks are not focusable).
- **Targets:** pager items ≥ 64 px high and ≥ 160 px wide at 390 px; resume link 44 px high; outline links keep 44 px.
- **Not by colour alone:** ticks are a shape plus a word; direction is a word plus a chevron; the current outline lesson keeps weight 600.
- **Reduced motion:** nothing animates.
- **Reflow:** at 320 px the two pager columns are about 148 px each; titles wrap, nothing truncates.

Contrast (tokens only; ratios from L2 §6 and L7 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (pager titles, resume title) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (direction lines, tick word, resume prefix, course) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--muted` icons (chevrons, tick, arrow) on `--bg` | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–6.9:1 | 3:1 |

`--line` (pager item border) is never the only cue: the text and chevron identify each item. The hover border uses `--muted`.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`. No new tokens, no hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75): `ChevronLeft`, `ChevronRight` (pager), `Check` (ticks, already used by L7), `ArrowRight` (resume link).
- **New, `src/domains/learning/ui/`, server components:**
  - `LessonPager({ prev, next }: { prev: PagerLink | null; next: PagerLink | null })`: renders `null` when both are null. Used by `LessonView` (after `endOfLesson`, inside the article) and `AssignmentView` (after `AssignmentBrief`).
  - `ResumeLine({ resume }: { resume: ResumeLesson })`: the Learn home line.
- **Changed:**
  - `LessonOutline` full variant: each lesson gains `read: boolean`; compact variant: each item gains `read: boolean`.
  - `AssignmentList`: reads `complete` from each `AssignmentItem`.
  - `LessonView`: renders `<LessonPager prev={model.prev} next={model.next} />`.
  - `AssignmentView`: renders `<LessonPager prev={model.prev} next={model.next} />` after the brief.
  - `LearnHomeView`: new optional prop `resume?: ResumeLesson | null`, rendered between `h1` and `continueCard`.
  - Course route loads `loadProgress()` with the catalog and gear (`Promise.all`).
- **Reused:** `.srOnly`, `.meta`, `.inlineIcon` (tick icon in meta lines), L2 hover underline pattern. Suggested new classes in `learn.module.css`: `.pager`, `.pagerItem`, `.pagerNext`, `.pagerDir`, `.pagerTitle`, `.tick`, `.resume`.
- **Not changed:** `MarkReadButton`, `ContinueCard`, `UpNextCard`, `up-next.tsx`, `progress.module.css`.

### Model fields (assumed; the test-writer and implementer use these names)

```ts
// page-model.ts
type PagerLink = {
  label: 'Previous lesson' | 'Next lesson' | 'Next course' | 'Back to lesson' | 'Back to Learn'
  title: string | null // neighbour lesson title, next course title; null only for 'Back to Learn'
  href: string // lesson href; for 'Next course' the course's first visible lesson; '/learn' for 'Back to Learn'
}

type AssignmentItem = { /* L2 fields */ complete: boolean } // false when no progress is passed

// progress is optional so generateMetadata, courseProgress and nextUp keep their calls; absent = nothing read.
function coursePageModel(catalog, courseSlug, gear, progress?: Progress): null | {
  /* L2 fields */
  lessons: { slug; href; title; readingLabel; read: boolean; assignments: AssignmentItem[] }[]
}

function lessonPageModel(catalog, courseSlug, lessonSlug, gear, progress?: Progress): null | {
  /* L2 fields */
  outline: { title: string; href: string; current: boolean; read: boolean }[]
  prev: PagerLink | null // label 'Previous lesson'; null for the first visible lesson of the course
  next: PagerLink | null // 'Next lesson' | 'Next course' | 'Back to Learn'; null only for an other-device lesson
}

function assignmentPageModel(catalog, courseSlug, assignmentStem, gear): null | {
  /* L2 fields */
  prev: PagerLink | null // 'Back to lesson' + owning lesson title; null for checkpoints, capstones, unowned drills
  next: PagerLink | null // the owning lesson's `next`; null when there is no visible owner
}

// progress.ts
type Progress = {
  readLessons: ReadonlySet<string>
  completedAssignments: ReadonlySet<string>
  readOrder: readonly string[] // lesson slugs, latest read_at first (query: order by read_at desc, lesson_slug asc)
}
type ResumeLesson = { title: string; href: string; courseTitle: string }
function resumeLesson(catalog: Catalog, gear: Gear, progress: Progress): ResumeLesson | null
```

The view builds each pager item's accessible name from its content: the label, a visually hidden ": ", then the title when it is not null.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none above any heading. The pager's direction line is part of a link's own text, not a label above a heading; the resume prefix is inline in one sentence.
- Breadcrumbs for wayfinding: unchanged (L2); the pager adds sequence, not location.
- Decorative monospace: none.
- Glass, blur, gradient text: none.
- Craft floor: no nested cards (pager items are links in the article, not inside a card), no coloured side borders, no progress rings or bars, no badge for done, no modal, no spinner, no grey text under 4.5:1.

## 9. Test hooks

### Pure functions (unit tests)

- `tests/unit/learning/lesson-navigation.test.ts`: `lessonPageModel(...).prev` / `.next` and `assignmentPageModel(...).prev` / `.next`, exact `PagerLink` values for: middle lesson; first lesson (`prev` null); last of course (`{ label: 'Next course', title: <course title>, href: <first visible lesson href> }`); skipping a course with no visible lessons; very last (`{ label: 'Back to Learn', title: null, href: '/learn' }`); other-device lesson (both null); drill (`prev.label === 'Back to lesson'`, `next` equals its owning lesson's `next`); checkpoint and capstone (both null).
- `tests/unit/learning/completion-ticks.test.ts`: `coursePageModel(..., progress).lessons[i].read`, `.assignments[j].complete`, `checkpoints[k].complete`; `lessonPageModel(..., progress).outline[i].read`; orphaned slugs in the sets change nothing; without `progress` everything is false.
- `tests/unit/learning/resume.test.ts`: `resumeLesson` for the five rules in §3 (new learner, mid-way, wrap, all read → null, empty sequence → null), plus an orphaned and an other-device slug at the head of `readOrder` being skipped.

### Rendered hooks (component tests now, L9 E2E later)

| Hook | Query |
|---|---|
| Pager | `getByRole('navigation', { name: 'Previous and next' })`; absent (`queryByRole` null) on an other-device lesson and on checkpoint and capstone pages |
| Previous | `getByRole('link', { name: 'Previous lesson: <title>' })`; absent on the first lesson of a course |
| Next | `getByRole('link', { name: 'Next lesson: <title>' })` |
| Next course | `getByRole('link', { name: 'Next course: <course title>' })` with href of that course's first visible lesson |
| Back to Learn | `getByRole('link', { name: 'Back to Learn' })` href `/learn` |
| Back to lesson | assignment page: `getByRole('link', { name: 'Back to lesson: <lesson title>' })` |
| Lesson tick, course page | within `getByRole('list', { name: 'Lessons' })`, the lesson's `listitem` contains text "Read"; link name is still `<title>` |
| Assignment tick | the assignment's `listitem` contains text "Complete" |
| Outline tick | within `getByRole('navigation', { name: 'Course outline' })`, the lesson's `listitem` text includes "Read"; the link name is exactly `<title>` |
| Resume | `getByRole('link', { name: 'Next unread lesson: <title>' })` href `/learn/<course>/<lesson>`; absent when all read |
| Resume order | on Learn home the resume link precedes `getByRole('region', { name: 'Continue' })` in DOM order |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Previous across courses.** Previous stays inside the course (first lesson of each course has none); Next crosses courses as the Blueprint asks. Say if Previous should also reach the previous course's last lesson ("Previous course: *title*").
2. **"Complete" vs "Completed".** Lists say "Complete" per the acceptance criterion; the assignment page keeps L7's "Completed". Pick one word for both if the mismatch bothers you (one-line copy change).
3. **Checkpoints and capstones get no pager.** They belong to no lesson, so there is no lesson to go back to or past; the breadcrumb leads to the course. Alternative: a single "Back to *course*" item.
4. **Resume and the Continue card may point at different lessons.** Resume follows reading (`read_at`); Continue's "Read lesson" follows the next unfinished assignment. Both stay, by design; say if Resume should hide when it equals Continue's lesson.
5. **Resume label for a new learner** stays "Next unread lesson" (one string, no "Start here" variant).
6. **Model change in L7's `Progress`.** Resume needs `readOrder` (latest `read_at` first), so `loadProgress` selects `read_at` too. This is a read-only query change, no migration.
