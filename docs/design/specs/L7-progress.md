# L7 Progress: lesson read, course progress, Continue and Up next — design spec

## 1. Subtask and sources

- Blueprint: [261015b_learn.md, L7](../../planning/completed/261015b_learn.md), "Progress: auto-completion, lesson read, course progress, Up next"
- Architect Stage 1 contract (2026-10-16, D1–D3): component names, props and placement (`MarkReadButton`, `ContinueCard`, `UpNextCard`, `up-next.tsx`, `CourseCard.progressLabel`, `LessonView.endOfLesson`)
- Mockups: [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Learn home" and "Phone: Learn home" (Continue card, course progress copy); [01-navigation.html](../mockups/01-navigation.html) option A (sidebar Up next card with frame slots)
- Prior specs this extends: [L2](L2-learn-pages.md) (Learn home rows, lesson grid, frame slots, copy rules), [L6](L6-wall-lightbox.md) (filled slots, image-unavailable tile), [4.3](4.3-app-shell.md) (sidebar, tab bar)
- [visual-direction.md](../visual-direction.md); [PRD 02](../../prd/02-learn.md) "see my progress per course"; design spec §4 (completion is automatic); glossary: Shot, Lesson, Assignment, Drill, Checkpoint, Capstone
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Deliberate departures from mockup 05, all inherited from L2 or forced by missing data (Open questions 1–4): no greeting (`h1` stays "Learn"), no hero photo in the Continue card (no cover field), no progress bars (course rows, not cards), zero state shows the lesson count instead of "Not started", empty slots have no `+` until L5 makes them buttons.

## 2. Layout

Mobile-first; shell, `h1` and section sizes inherited from 4.3 and L2. Breakpoints: phone < 768, tablet 768–1023, laptop ≥ 1024. Light and dark differ only by tokens.

### Mark as read (lesson page)

Rendered through `LessonView`'s `endOfLesson` slot: inside the `<article>`, after the tip box (or after the body when there is no tip), so it sits at the end of the reading column at every width. The Assignments section follows it in DOM order, as in L2.

| | Phone 390 px | Tablet 768 px | Laptop 1024–1279 / 1440 px |
|---|---|---|---|
| Position | after body/tip, 32 px above | same | same, in the body column (rail stays right at ≥ 1280) |
| Button | full width, 48 px high | auto width, min 180 px, 48 px | same as tablet |
| Status line | 8 px below the button, 14 px | same | same |

Button: 1 px `--muted` border, 10 px radius, `--bg` fill, `--fg` text, Inter 16 px 500, 0 24 px padding. Read state: border `--line`, 18 px `Check` icon then "Read", text `--fg`, `cursor: default`. Error line: 16 px `AlertCircle` icon + text in `--fg`.

### Course progress (Learn home rows)

No layout change. The meta line's first `<span>` (L2 count) shows the progress label when one exists, else the L2 count; the track marker stays after it. Phone: under the summary; tablet and laptop: right column, right-aligned (L2). No bar.

The course page is unchanged (mockup 05 shows progress only on Learn home).

### Continue card (Learn home)

- **Superseded 2026-10-17 by [U2](U2-practice-first.md):** Continue and the sidebar Up next prefer the open drill of the most recently read lesson (`practiseFirst`); the course page marker for a read lesson with an open drill is a half ring, not a filled disc.

DOM order on Learn home: `h1` "Learn" → Continue card → Courses header → course list. Extended by [P5-rhythm.md](P5-rhythm.md): the rhythm line sits between the Continue card and Bookmarks. Card margin 24 px above, 32 px below. Absent when there is nothing next; then the Courses header keeps L2's 24 px.

Card: `<section>`, 1 px `--line` border, 14 px radius (mockup 05). Inside, in order: `h2` assignment title → meta line → frame slots → actions.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Width | full | max 720 px (L2 column) | max 720 px |
| Padding | 16 px | 20 px 22 px | 20 px 22 px |
| `h2` | Instrument Serif 26 px / 1.05 | 34 px / 1 | 34 px / 1 |
| Meta | 13 px `--muted`, 6 px below `h2` | same | same |
| Slots | 56 × 42 px, 6 px gap, wrap, 12 px above | same | same |
| Actions | row, 16 px above; each button `flex: 1`, 44 px | row, auto width, 8 px gap, 44 px | same as tablet |

- Slots: all `shots_required` slots (max 10 in content, which wraps to two rows of 5 on phone). Filled first, in posting order (L6 `fillSlots`), then empty.
- Filled slot: thumb `object-fit: cover`, 4 px radius, no border. Image unavailable: 1 px `--line` border, centred 14 px `ImageOff` icon, no text.
- Empty slot: 1.5 px dashed `--muted` border, 4 px radius, empty (no icon until L5).
- Primary action "Open *kind*": `--accent` fill, `--bg` text, 10 px radius, Inter 14 px 500 (LoginForm `.primary` pattern at 44 px). Secondary "Read lesson": 1 px `--muted` border, `--bg` fill, `--fg` text. "Read lesson" renders only when `lesson` is not null; checkpoints and capstones show the primary alone (phone: full width).

### Up next card (sidebar, laptop only)

Rendered by `<UpNext />` inside the sidebar `<nav aria-label="Primary">`, between the nav list and the Me link (contract D2). The list keeps `flex: 1`, so the card sits at the sidebar bottom directly above Me with 8 px between. The sidebar is `display: none` below 1024 px, so phone and tablet never show it; the tab bar has no slot and the Continue card covers Learn home.

| Part | Laptop (sidebar 220 px) |
|---|---|
| Card | 1 px `--line` border, 10 px radius, 12 px padding, `--bg` fill (mockup 01) |
| Title | link, Inter 13 px 600 `--fg`, up to 2 lines then ellipsis (`line-clamp: 2`); `::after` stretches over the card |
| Meta | 12 px `--muted`, 2 px above, 10 px below |
| Slots | 44 × 33 px (4 : 3), 6 px gap, 3 per row, at most 6 shown (2 rows) |
| Filled / empty / unavailable | as the Continue card, at 44 × 33 px; `ImageOff` 14 px |

When `shots_required` > 6, the first 6 slots show (filled first) and the meta line carries the real numbers. Hover: title underline, offset 3 px. Focus: the card draws the ring (`:focus-within`, L2 course-row pattern).

### Assignment page

One addition: when an `assignment_progress` row exists, the progress line appends " · Completed" (§5). Same `<p>`, same 13 px `--muted`; a 14 px `Check` icon (`aria-hidden`) sits before "Completed". No banner, no colour change.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Mark as read, idle | lesson not in `lesson_progress` | button "Mark as read"; status line empty | Mark as read |
| Mark as read, pending | action in flight (`isPending`) | button text "Saving…", `aria-disabled="true"`, `cursor: progress`; repeat clicks ignored | none |
| Mark as read, read (on load) | row exists when the page renders | `Check` + "Read", `aria-disabled="true"`; status line empty | none |
| Mark as read, read (just now) | action returns `read` | same as read; status line (visually hidden) "Lesson marked as read." | none |
| Mark as read, error | action returns `error` | button back to "Mark as read"; error line "Couldn't save that. Try again." | Mark as read |
| Mark as read, offline | `navigator.onLine` is false, or the action call rejects | button back to "Mark as read"; error line "You're offline. Try again when you're back online." | Mark as read |
| Mark as read, no JS | form posts natively | full reload; page renders the read state from the server | n/a |
| Course row, not started | `courseProgressLabel` returns null (nothing read or done) | L2 count "8 lessons" | open course |
| Course row, started | ≥ 1 lesson read or ≥ 1 assignment done | "3 of 8 lessons · 2 of 6 assignments" | open course |
| Course row, no assignments | `assignmentsTotal` 0 | "2 of 5 lessons" | open course |
| Course row, all done | everything read and done | "8 of 8 lessons · 6 of 6 assignments" (numbers carry it; no badge) | open course |
| Course row, all hidden / no lessons | `lessonsTotal` 0 | L2 copy "No lessons for your gear" / "No lessons yet" | open course |
| Course row, progress error | `loadProgress` throws | page error boundary (L2 `learn/error.tsx`) | Try again |
| Continue, default | `nextUp` not null | title, meta, slots, actions | Open *kind* |
| Continue, new learner | nothing read or done | first assignment of the first course; all slots empty; "3 shots to go" | Open drill |
| Continue, posted ≥ required but not recorded | rare: count reached, row missing | meta uses "3 of 3 shots"; all slots filled | Open *kind* |
| Continue, thumb unavailable | signing failed for a slot | `ImageOff` tile in that slot | Open *kind* |
| Continue, nothing next | `nextUp` null (all done for this gear) | card absent; no message | n/a |
| Continue, error | `loadUpNext` throws | card absent; rest of the page renders | n/a |
| Up next | same data as Continue | compact card | open assignment |
| Up next, nothing next / error | null or throws | card absent; Me link unchanged | n/a |
| Up next, loading | `<Suspense fallback={null}>` | nothing; the card appears above Me without moving nav items | n/a |
| Assignment, completed | `assignment_progress` row exists | "3 of 3 shots · Completed"; after a later delete, "2 of 3 shots · Completed" (sticky) | open a shot |
| Learn home loading | navigation pending | L2 `learn/loading.tsx`, unchanged | none |
| Offline navigation | no network | 4.6 offline page | as 4.6 |

Private vs shared: not applicable (PRD 2 shots are private; progress rows are self-only).

## 4. Interactions

- **Mark as read** is a real `<form action={formAction}>` with a hidden `lesson` input and a submit button, via `useActionState`. Enter or Space on the button submits. Without JS the server action still runs and the page reloads into the read state.
- Pending and read use `aria-disabled="true"` rather than `disabled`, so focus stays on the button after success and the result is announced where the user is; the click handler returns early in those states. A native submit in the read state (no JS) is harmless: the upsert ignores duplicates.
- A rejected action call (network) never reaches `learn/error.tsx`. The `onLine` check in `MarkReadButton` covers the offline case before the call; `MarkReadBoundary` (an error boundary around the button) covers a call that rejects after it, shows the offline line and remounts the form on retry.
- No optimistic update: the button shows "Saving…" until the server answers, because counts on Learn home depend on it. No undo: read is sticky by design.
- After success, `revalidatePath('/learn', 'layout')` refreshes course rows and Up next on the next navigation.
- **Continue card:** two links (`next/link`); the title is not a link (mockup 05 has buttons). Slots are decorative.
- **Up next:** one link (the title) stretched over the card. Slots are decorative. Data is read on the server per navigation; after posting shots it can be stale until the next navigation or reload (contract risk, L5 follow-up).
- **Motion:** none added. Hover changes are colour or underline only.

## 5. Copy

Plurals: the noun agrees with the total; 1 takes the singular. *Kind* is the glossary word (Drill, Checkpoint, Capstone); lower case inside "Open *kind*".

| Where | String |
|---|---|
| Mark button, idle | Mark as read |
| Mark button, pending | Saving… |
| Mark button, read | Read |
| Status, success (visually hidden) | Lesson marked as read. |
| Error line | Couldn't save that. Try again. |
| Offline line | You're offline. Try again when you're back online. |
| Course progress, both | *a* of *L* lessons · *b* of *A* assignments (e.g. "3 of 8 lessons · 2 of 6 assignments", "1 of 1 lesson · 0 of 1 assignment") |
| Course progress, no assignments | *a* of *L* lessons |
| Course progress, nothing yet | null → L2 count ("1 lesson", "*N* lessons") |
| Continue region name | Continue |
| Continue `h2` | *assignment title* |
| Continue meta | *Course title* · *Kind* · *n* shot(s) to go (e.g. "Composition · Drill · 1 shot to go") |
| Continue meta, count reached but not recorded | *Course title* · *Kind* · *M* of *M* shots |
| Continue primary | Open drill · Open checkpoint · Open capstone |
| Continue secondary | Read lesson |
| Up next region name | Up next |
| Up next title | *assignment title* |
| Up next meta | *Kind* · *n* shot(s) to go (e.g. "Drill · 1 shot to go") |
| Assignment progress, completed | *n* of *M* shot(s) · Completed |

- "To go" is `shots_required − min(posted, shots_required)`: "1 shot to go", "3 shots to go".
- No guilt copy anywhere: no "You haven't…", no streaks, no "Not started", no message when nothing is next.
- No counts beyond the learner's own (PRODUCT.md, Evidence on Hand).

## 6. Accessibility

- **Landmarks:** Continue is `<section aria-label="Continue">` (region). Up next is `<section aria-label="Up next">` inside the Primary nav. Heading levels: Continue `h2` under the page `h1`; Up next has no heading (the link names it, the region gives context).
- **Live region:** `MarkReadButton` renders one `<p role="status">` that is always in the DOM (empty at rest). Success text is visually hidden; error and offline text are visible. Polite, announced once per result.
- **Names:** every control is named by visible text. Read state name "Read" plus `aria-disabled="true"`. Icons are `aria-hidden="true"`. Slot strips are `aria-hidden="true"` with `alt=""` thumbs; the meta line carries the count in words (L2 small-strip rule).
- **Focus order, lesson page:** L2 order → body links → tip links → Mark as read → assignment links → wall thumbs.
- **Focus order, Learn home:** shell → Open *kind* → Read lesson → gear link → course links.
- **Focus order, sidebar:** nav items → Up next link → Me.
- **Focus ring:** global 2 px `--accent`, 2 px offset; on Up next the whole card shows it (`:focus-within`), the link's own outline is removed.
- **Targets:** Mark as read 48 px; Continue buttons 44 px; Up next whole card (≥ 90 px tall); no slot is a target.
- **Not by colour alone:** read state is icon + word; completed is icon + word; error line is icon + words; empty slots are dashed shapes and the count is in text.
- **Reduced motion:** nothing animates.
- **Reflow:** at 320 px the Continue actions stay in one row (two buttons of ≥ 130 px); titles wrap with `overflow-wrap: anywhere`.

Contrast (tokens only; ratios from `src/app/tokens.css` and L2 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (titles, button text, error line) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (meta, progress, Up next meta) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Open *kind* button text) | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–6.9:1 | 4.5:1 |
| `--muted` border (secondary buttons, empty slots) on `--bg` | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–6.9:1 | 3:1 |

`--line` (card borders, read-state border) is never the only cue; the secondary button uses `--muted` instead of mockup 05's `#e3e3e3` for 3:1 non-text contrast.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens, no hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75): `Check` (read state, completed), `AlertCircle` (error and offline lines), `ImageOff` (unavailable thumb).
- **New, `src/domains/learning/ui/`:** `MarkReadButton` (client, `useActionState`), `ContinueCard` and `UpNextCard` (presentational, server; share one internal thumb-strip helper with a `size` of 56 × 42 or 44 × 33 and an optional `max`).
- **New, `src/app/(app)/_components/up-next.tsx`:** `<UpNext />` (sidebar) and `<ContinueCard />` composition over the cached `loadUpNext()`; both render `null` on error.
- **Changed:** `CourseCard` optional `progressLabel`; `LessonView` optional `endOfLesson`; `nav.tsx` mounts `<Suspense fallback={null}><UpNext /></Suspense>`; assignment route appends the completed suffix to `progressLabel`.
- **Reused:** L6 `fillSlots`, `.srOnly`, `.meta`, `.h2`, the course-row `:focus-within` ring, the LoginForm `.primary` button pattern.
- As built, Learn home does not await the Continue data in its `Promise.all`: `<ContinueCard />` is an async component passed to `LearnHomeView`, with no own Suspense boundary, and it renders nothing on error.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none; "Continue" and "Up next" are accessible names only, never text above a heading.
- Decorative monospace: none; counts use Inter tabular figures.
- Glass, blur, gradient text: none.
- Craft floor: no progress rings or bars, no hero-metric, no nested cards (one bordered card per surface), no coloured side border, no modal, no spinner, errors name the problem and the recovery.

## 9. Test hooks

### Pure functions (unit tests, `tests/unit/learning/progress.test.ts`)

`courseProgressLabel(p): string | null` — exact outputs:

| Input `{ lessonsRead, lessonsTotal, assignmentsDone, assignmentsTotal }` | Output |
|---|---|
| `{ 0, 8, 0, 6 }` | `null` |
| `{ 3, 8, 2, 6 }` | `"3 of 8 lessons · 2 of 6 assignments"` |
| `{ 0, 8, 1, 6 }` | `"0 of 8 lessons · 1 of 6 assignments"` |
| `{ 1, 1, 0, 1 }` | `"1 of 1 lesson · 0 of 1 assignment"` |
| `{ 2, 5, 0, 0 }` | `"2 of 5 lessons"` |
| `{ 8, 8, 6, 6 }` | `"8 of 8 lessons · 6 of 6 assignments"` |
| `{ 0, 0, 0, 0 }` | `null` |

`shotsToGoLabel(posted, required): string` — `(2, 3)` → `"1 shot to go"`, `(0, 3)` → `"3 shots to go"`, `(0, 1)` → `"1 shot to go"`, `(3, 3)` → `"3 of 3 shots"`, `(4, 3)` → `"3 of 3 shots"`.

`courseProgress` counts only lessons and assignments visible for the gear, so `lessonsRead ≤ lessonsTotal` always (a read other-device lesson is not counted).

### Rendered hooks (component tests now, L9 E2E later)

| Hook | Query |
|---|---|
| Mark as read, idle | `getByRole('button', { name: 'Mark as read' })`; enclosing `form` has a hidden input `name="lesson"` |
| Mark as read, read | `getByRole('button', { name: 'Read' })` with `aria-disabled="true"`; `queryByRole('button', { name: 'Mark as read' })` null |
| Status | `getByRole('status')` text "Lesson marked as read." after success; "Couldn't save that. Try again." on error |
| Course progress | in `getByRole('list', { name: 'Courses' })`: text "3 of 8 lessons · 2 of 6 assignments"; untouched course still "8 lessons" |
| Continue | `getByRole('region', { name: 'Continue' })`; `getByRole('heading', { level: 2, name: '<assignment title>' })`; `getByRole('link', { name: 'Open drill' })` href `/learn/<course>/assignments/<stem>`; `getByRole('link', { name: 'Read lesson' })` (absent for checkpoints and capstones); text "Composition · Drill · 1 shot to go" |
| Continue absent | `queryByRole('region', { name: 'Continue' })` null when `nextUp` is null or the load throws |
| Up next | within `getByRole('navigation', { name: 'Primary' })`: `getByRole('region', { name: 'Up next' })`, `getByRole('link', { name: '<assignment title>' })`, text "Drill · 1 shot to go"; not visible at 390 or 768 px |
| Slots | decorative: the strip has `aria-hidden="true"`; Up next renders at most 6 slot elements; Continue renders `shots_required` |
| Completed | assignment page text "3 of 3 shots · Completed" when the row exists; "2 of 3 shots" alone when it does not |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Zero state.** Mockup 05 says "Not started"; this spec keeps L2's "8 lessons" so the size of the course stays visible and nothing reads as a nudge. `courseProgressLabel` returns `null` here (the contract had it always returning a string).
2. **No progress bars.** Learn home uses rows (L2), matching the phone mockup, which has none; the text line carries the progress.
3. **No hero photo in Continue.** Content has no cover field (L2 open question 2); the learner's own shots in the slots are the photos.
4. **`+` in empty slots.** Left out until L5 makes empty slots "Add shot *n* of *N*" buttons; a `+` that does nothing would mislead.
5. **Greeting.** `h1` stays "Learn" (L2 open question 1: time zone).
6. **Completed mark on the assignment page.** Added as a " · Completed" suffix so sticky completion stays visible after a delete (L8). It needs `loadProgress` on the assignment route; drop it if the owner wants that page unchanged in L7.
7. **`aria-disabled` instead of `disabled`** for the read and pending states, so focus is not lost; this departs from the contract wording "disabled".
8. **Up next staleness** after posting shots until the next navigation (contract MEDIUM risk); needs `router.refresh()` in L5's upload sheet.
9. **Read markers in the course outline** (course page, lesson drawer) are not designed here; N2 added ticks and [U1](U1-tappable-rows.md) restyled the rows.
