# N3 Lesson bookmarks: lesson header toggle and Learn home section — design spec

## 1. Subtask and sources

- Blueprint: [261016c_learn-navigation-progress.md, N3](../../planning/completed/261016c_learn-navigation-progress.md), "Lesson bookmarks"
- Mockups: [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Learn home" and "Phone: Learn home" (section rhythm: Continue, then `h2` sections). No mockup shows a bookmark; the toggle follows the nearest approved pattern, L7's `MarkReadButton`.
- Prior specs this extends: [L2](L2-learn-pages.md) (lesson header, Learn home rows, copy rules), [L7](L7-progress.md) (Continue card, Mark as read form, status line, contrast table)
- [visual-direction.md](../visual-direction.md); [PRD 02](../../prd/02-learn.md); [PRODUCT.md](../../../PRODUCT.md) principles 1, 2 and 5
- Glossary: Lesson, Course. **Bookmark** (a lesson the learner saved to return to) is added to the glossary by this subtask.
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Data contract (Blueprint): `toggleBookmark` takes `lesson` (catalog slug `<course>/<stem>`) and `bookmarked` (`'true'` or `'false'`, the desired state). The button always posts the opposite of the state it shows.

## 2. Layout

Mobile-first; shell and `h1` sizes inherited from 4.3 and L2. Light and dark differ only by tokens.

### Bookmark toggle (lesson header)

DOM order inside `<header>`: breadcrumbs → `h1` → **meta row** (reading time, then the bookmark form) → status line → device note (when present). The meta row replaces the bare `.meta` paragraph: a flex row, `align-items: center`, 16 px gap, wraps if needed.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Position | meta row under `h1`, left-aligned after "5 min read" | same | same; the header spans all grid columns, the row stays left-aligned under `h1` (never pushed to the far right over the rail) |
| Button | 44 px high, auto width, icon + visible "Bookmark" | same | same |
| Status line | 8 px below the row, 14 px, full width; no height when empty | same | same |

Button: `inline-flex`, 8 px gap, 0 14 px padding, 1 px `--muted` border, 10 px radius, `--bg` fill, `--fg` text, Inter 14 px 500. Icon 18 px, stroke 1.75: `Bookmark` when off, `BookmarkCheck` when on. On state also sets the border to `--fg` (shape and border both change; colour is never the only cue). No accent fill: the toggle stays quieter than the lesson's photos.

### Bookmarks section (Learn home)

DOM order on Learn home: `h1` "Learn" → Continue card (L7, Resume from N2) → **Bookmarks section** → Courses header → course list. Continue stays first because it is the next shooting task (principle 1); bookmarks sit above the course list so they are not buried under it on phone.

The section is a `<section aria-labelledby="bookmarks-heading">` with `h2` "Bookmarks" (L2 `.h2`, same size as "Courses"), then a `<ul>` of rows. It renders only when at least one bookmark survives the catalog filter. Margin 24 px above (L2 `homeHead` rhythm); the Courses header keeps its own 24 px.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Width | full | max 720 px (L2 column) | max 720 px |
| `h2` | Instrument Serif 24 px | 26 px | 26 px |
| Row | stacked: lesson title, then course title | grid `1fr auto`: lesson title left, course title right (L2 course-row pattern) | same as tablet |
| Lesson title | Inter 16 px 500 `--fg`, link | same | same |
| Course title | 13 px `--muted` | same, right-aligned | same |

- Rows: 1 px `--line` rule between rows, 12 px vertical padding, no cards, no icons (L2 course rows). The lesson title link's `::after` stretches over the row, so the whole row is the target and the name stays the lesson title.
- Order: newest bookmark first (`created_at` descending).
- No cap. Every bookmark shows (Open question 2).
- A lesson hidden by the learner's gear still shows here: the learner chose it explicitly, and the lesson page already explains the device mismatch with its device note (L2).

No horizontal scroll from 320 px; long titles wrap with `overflow-wrap: anywhere`.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Toggle, off | no row for this lesson | `Bookmark` icon + "Bookmark", `aria-pressed="false"`, `--muted` border | Bookmark |
| Toggle, on | row exists | `BookmarkCheck` icon + "Bookmark", `aria-pressed="true"`, `--fg` border | Bookmark (removes) |
| Toggle, pending | action in flight | current state unchanged (no optimistic flip), `aria-disabled="true"`, `cursor: progress`; repeat clicks ignored | none |
| Toggle, saved on | action returns on | on state; status (visually hidden) "Lesson bookmarked." | Bookmark |
| Toggle, saved off | action returns off | off state; status (visually hidden) "Bookmark removed." | Bookmark |
| Toggle, error | action returns `error` | state unchanged; visible status `AlertCircle` + "Couldn't save the bookmark. Try again." | Bookmark |
| Toggle, offline | `navigator.onLine` false, or the call rejects | state unchanged; visible status `AlertCircle` + "You're offline. Try again when you're back online." | Bookmark |
| Toggle, state unreadable | reading this lesson's bookmark fails at render | toggle absent; the rest of the lesson renders (showing "off" when it might be on would mislead) | n/a |
| Toggle, no JS | form posts natively | full reload into the new state | n/a |
| Toggle, other-device lesson | gear set, lesson for the other device | toggle shows as normal | Bookmark |
| Home, bookmarks | ≥ 1 row whose slug is in the catalog | section with rows, newest first | open a lesson |
| Home, none | no rows, or every row orphaned | section absent; no heading, no empty-state copy | n/a |
| Home, orphaned row | slug no longer in the catalog | that row skipped; never a broken link | n/a |
| Home, gear-hidden lesson | gear set, bookmarked lesson for the other device | row shows as normal | open the lesson |
| Home, load error | `loadBookmarks` throws | section absent; Continue and Courses render (L7 Continue precedent) | n/a |
| Home, loading | navigation pending | L2 `learn/loading.tsx`, unchanged | none |
| Offline navigation | no network | 4.6 offline page | as 4.6 |

Private vs shared: not applicable; bookmarks are owner-only (RLS) and never shown to anyone else.

## 4. Interactions

- **Toggle** is a real `<form action={formAction}>` via `useActionState`, with hidden inputs `lesson` (slug) and `bookmarked` (`'true'` when the shown state is off, `'false'` when on) and one submit button. Enter or Space submits. The action is passed in as a prop (MarkReadButton precedent: `ui/` never imports `server/`).
- Pending uses `aria-disabled="true"`, not `disabled`, so focus stays on the button and the result is announced where the user is. The click handler returns early while pending.
- No optimistic flip: the pressed state changes when the server answers, so `aria-pressed` never lies. A double tap is ignored while pending, and the server is idempotent anyway (insert on conflict do nothing; delete of a missing row is a no-op).
- Undo is the same button: tapping again reverses it. No toast, no confirm.
- Offline check before the call (MarkReadButton pattern); an error boundary around the toggle catches a call that rejects after it and shows the offline line.
- After success the action revalidates `/learn`, so the Bookmarks section is current on the next navigation.
- **Home rows:** one `next/link` per row (lesson title) to `/learn/<course>/<lesson>`. Hrefs come from catalog slugs only.
- **Motion:** none. Hover on the toggle: border `--fg`; hover on a row title: underline, offset 3 px.

## 5. Copy

| Where | String |
|---|---|
| Toggle visible label (both states) | Bookmark |
| Status, saved on (visually hidden) | Lesson bookmarked. |
| Status, saved off (visually hidden) | Bookmark removed. |
| Error line | Couldn't save the bookmark. Try again. |
| Offline line | You're offline. Try again when you're back online. |
| Home section `h2` | Bookmarks |
| Home row | *Lesson title* (link) · *Course title* (meta) |

- Titles come from content; the UI hard-codes none.
- No counts, no "You have N bookmarks", no empty-state message.

## 6. Accessibility

- **Toggle name and state:** accessible name "Bookmark", from the visible text (WCAG 2.5.3 label in name; no `aria-label`). State is `aria-pressed`, so screen readers say "Bookmark, toggle button, pressed / not pressed". The name never changes with state (changing both name and `aria-pressed` reads as double negation). Icons `aria-hidden="true"`.
- **Live region:** one `<p role="status">` per toggle, always in the DOM, empty at rest. Success text visually hidden (`.srOnly`); error and offline text visible with an icon.
- **Focus order, lesson page:** shell → breadcrumb links → Bookmark → drawer summary (below 1024 px) or outline column links → body links → tip links → Mark as read → assignment links → wall.
- **Focus order, Learn home:** shell → Continue actions → bookmark row links → gear link → course links.
- **Landmarks:** Bookmarks is a region (`<section aria-labelledby>`) with `h2` under the page `h1`; its list is `<ul aria-labelledby="bookmarks-heading">`.
- **Focus ring:** global 2 px `--accent`, 2 px offset on the toggle; rows draw it around the whole row (`:focus-within`, L2 course-row pattern).
- **Targets:** toggle 44 px high and ≥ 44 px wide; rows full-row, ≥ 44 px.
- **Not by colour alone:** on vs off differs by icon shape (`BookmarkCheck`), border and `aria-pressed`; errors have an icon and words.
- **Reduced motion:** nothing animates.

Contrast (tokens only; ratios from `src/app/tokens.css`, L2 and L7 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (toggle text, row titles, on-state border, error line) | 18.9:1 | same | same | 18.9:1 | 4.5:1 text, 3:1 border |
| `--muted` on `--bg` (off-state border, course title meta) | 5.3:1 | same | same | 6.7:1 | 4.5:1 text, 3:1 border |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–6.9:1 | 3:1 |

`--line` (row rules) is never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens, no hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75): `Bookmark`, `BookmarkCheck` (new to the app, same library and stroke), `AlertCircle`.
- **New, `src/domains/learning/ui/`:** `BookmarkButton` (client, `useActionState`; props `lesson`, `initiallyBookmarked`, `action`) and `BookmarkList` (server, presentational; the Learn home section, renders `null` for an empty list).
- **Changed:** `LessonView` gets an optional `bookmark` slot rendered in the header meta row; `LearnHomeView` gets an optional `bookmarks` slot between `continueCard` and the Courses header.
- **Reused:** `progress.module.css` `.markStatus` and `.srOnly`; the `MarkReadButton` offline and error-boundary pattern; L2 course-row stretched link and `:focus-within` ring; L2 `.h2`.

## 8. Bans respected

- Emoji icons: none; Lucide `Bookmark` / `BookmarkCheck` only.
- Kicker or eyebrow labels: none; "Bookmarks" is a real `h2`.
- Breadcrumbs for wayfinding: unchanged on the lesson page.
- Decorative monospace: none.
- Glass, blur, gradient text: none.
- Craft floor: no cards (rows), no coloured side border, no modal, no toast, no spinner, no count badge; errors name the problem and the recovery.

## 9. Test hooks

| Hook | Query |
|---|---|
| Toggle, off | `getByRole('button', { name: 'Bookmark', pressed: false })`; enclosing form has hidden inputs `name="lesson"` (the slug) and `name="bookmarked"` value `'true'` |
| Toggle, on | `getByRole('button', { name: 'Bookmark', pressed: true })`; hidden `bookmarked` value `'false'` |
| Toggle, pending | button has `aria-disabled="true"`; `aria-pressed` unchanged |
| Status | `getByRole('status')` text "Lesson bookmarked." / "Bookmark removed." after success; "Couldn't save the bookmark. Try again." on error; "You're offline. Try again when you're back online." offline |
| Toggle absent | `queryByRole('button', { name: 'Bookmark' })` null when the bookmark state can't be read |
| Home section | `getByRole('region', { name: 'Bookmarks' })`; `getByRole('heading', { level: 2, name: 'Bookmarks' })`; `getByRole('list', { name: 'Bookmarks' })` |
| Home rows | within the list, `getAllByRole('link')` in newest-first order; each named by the lesson title with href `/learn/<course>/<lesson>`; the row's text includes the course title |
| Home none | `queryByRole('region', { name: 'Bookmarks' })` null with no rows, only orphaned rows, or a load error |
| Gear-hidden lesson | with a phone gear, a bookmarked camera lesson's link is still present |
| Section order | in DOM order: Continue region, then Bookmarks region, then the Courses heading |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Constant visible label "Bookmark".** The state is carried by the icon, border and `aria-pressed`, not by the text. Alternative: drop the visible text and use an icon-only button with `aria-label="Bookmark"` (smaller, less clear on phone).
2. **No cap on the Learn home list.** Learners are expected to keep a few; if the list grows long enough to push Courses down on phone, add a cap with a "All bookmarks" page later.
3. **No optimistic update.** Matches Mark as read; the button waits for the server so `aria-pressed` is always true to the stored state.
4. **Section position.** Bookmarks sit between Continue and Courses. Alternative: after the course list (quieter, but buried on phone).
