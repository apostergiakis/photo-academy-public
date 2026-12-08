# E7 Recently shared by friends — design spec

## 1. Subtask and sources

- Blueprint: [261016e_community.md, E7](../../planning/completed/261016e_community.md), "Recently shared by friends
  (Learn home strip)"; §4.2 Part B step 1; §4.3 gap J8
- Mockup: [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Learn home" and "Phone: Learn home".
  The strip has no mockup. It follows the E3 Everyone grid thumbs and sits in the mockup's single main column.
- Specs extended, not restyled: [E3-everyone-wall.md](E3-everyone-wall.md) (thumb, unavailable tile, thumb name, G2,
  `from` allow-list), [N3-bookmarks.md](N3-bookmarks.md) and [P5-rhythm.md](P5-rhythm.md) (Learn home sections),
  [L6-wall-lightbox.md](L6-wall-lightbox.md)
- PRODUCT.md principles 1 (shooting task first) and 2 (photos first); glossary: Shot, Shared, Drill, Assignment
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions (from the orchestrator, not reopened): up to 8 newest shared, not-hidden Shots by other users; the
`h2` "Recently shared by friends"; no strip at all when the list is empty or the read fails; thumb links to the
lightbox with `from` = the assignment's Everyone tab; thumb name "Shot by a member, *date*" (G2); caption = drill
title; one sideways-scrolling row, no carousel buttons, no JavaScript; a server component `shots/ui/RecentlyShared.tsx`
passed to `LearnHomeView` as the optional `recent` slot.

## 2. Layout

### 2.1 Placement

Learn home DOM order: `h1` → resume line → Continue card → rhythm line → bookmarks → **Recently shared by friends** →
Courses (head, gear line, list).

Why here: the resume line and the Continue card are the learner's next shooting task, so they stay first
(principle 1). Mockup 05 puts Courses straight after Continue; the strip goes between them because J8 is a
discoverability gap. Below a course list on the phone it would sit under the fold and stay undiscovered. The strip is
one short row of small thumbs, so Courses moves down by about 150 px on the phone. Bookmarks stay above it because
they are the learner's own saved work.

### 2.2 Sizes

The section is a `<section>` in the `.page` column (max 720 px). The `h2` uses the Learn home `h2` values (Instrument
Serif 24 px / 1.15, 32 px above, 12 px below). The section has no card, border or fill.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Row | one row, `overflow-x: auto`, scrolls sideways | same | same |
| Thumb width | 128 px (height 96 px) | 152 px (114 px) | 160 px (120 px) |
| Gap | 8 px | 10 px | 10 px |
| Visible | 2 thumbs and part of the third | 4 and part of the fifth | 4 and part of the fifth |
| Thumb | aspect 4 : 3, `object-fit: cover`, 6 px radius (E3, L6) | same | same |
| Caption | 12 px `--muted`, 5 px above, one line, ellipsis, as wide as its thumb | same | same |

The laptop does not get a non-scrolling row. Eight thumbs in 720 px would be 81 px wide, and a two-row grid would push
Courses down by about 300 px. The cut-off last thumb shows that the row scrolls, at every width.

The native scrollbar stays visible (`scrollbar-width: thin`). Mouse users can drag it; it is not hidden.

A Shot always has a caption: the query keeps only Shots with an assignment link, and a drill the catalog no longer
knows drops the Shot from the strip (there is no Everyone tab to open it from).

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Filled | 1 to 8 Shots | heading, then the row, newest first | open a Shot |
| One Shot | exactly 1 | heading, one thumb at the left; nothing stretches | open it |
| Empty | 0 Shots, or signed out | nothing: no heading, no gap; Courses follows bookmarks | — |
| Read failed | `recentlyShared` throws | nothing, as Empty. Learn home must render | — |
| Loading | page load | no own skeleton; the strip arrives with the page (parallel reads). A skeleton that might turn into nothing would make the page jump | — |
| Image unavailable | thumb URL is null | the E3 unavailable tile (`ImageOff` + "Image unavailable"), still a link, caption kept | open the lightbox |
| Unknown drill | the first link's assignment is not in the catalog | the Shot is left out of the strip | — |
| Offline | navigation without network | 4.6 offline page | as 4.6 |

## 4. Interactions

- **Open a Shot:** each thumb is a link to `shotHref(id, <assignment href>?view=everyone)` (the existing helper, as
  in E3). The lightbox `from` allow-list and the "Back to *assignment title*" label are unchanged from E3 §4.
- **Scroll:** touch swipe, trackpad, shift + wheel or the scrollbar. `scroll-snap-type: x proximity` on the row and
  `scroll-snap-align: start` on each item. Proximity, not mandatory, so snapping never fights a focus scroll.
- **Keyboard:** Tab moves through the thumb links in DOM order (newest first). The browser scrolls the focused link
  into view. The row itself is not a tab stop, because every item in it is focusable.
- **Focus ring inside the scroll box:** an `overflow` box clips outlines. The row has 4 px padding on every side and
  -4 px inline margin, plus `scroll-padding-inline: 4px`, so the 2 px ring with its 2 px offset is never clipped and
  the thumbs stay aligned with the heading.
- **Motion:** none added. `scroll-behavior` stays `auto`, so focus scrolling jumps rather than glides, and the global
  reduced-motion rule has nothing to remove.
- No optimistic updates and no undo: the strip is read-only.

## 5. Copy

The strings live in `RECENT_COPY` (`src/domains/shots/domain/everyone.ts`).

| Key | Where | String |
|---|---|---|
| `heading` | `h2` | Recently shared by friends |
| Thumb link name (from `alt`) | each thumb | Shot by a member, *date* (E3) |
| Unavailable tile | thumb with no URL | Image unavailable (visible); Shot by a member, *date*, image unavailable (visually hidden, E3) |
| Caption | under each thumb | the drill (assignment) title, for example *Lines to the subject* |

No names, no counts, no "see all" link, no empty or error copy.

## 6. Accessibility

- **Structure:** `<section aria-labelledby="recent-heading">` with `<h2 id="recent-heading">`. Inside it a
  `<ul role="list" aria-labelledby="recent-heading">` (the role keeps list semantics in Safari with `list-style:
  none`). Each `<li>` holds a `<figure>`: the link wrapping the `img` (the `alt` is the link name), then the
  `figcaption`, outside the link as in E3.
- **Truncated captions:** the ellipsis is CSS only. The full title is in the DOM, so screen readers read all of it.
  No `title` tooltip (it cannot be reached from the keyboard); the lightbox Back link names the full title.
- **Focus order:** bookmarks → thumb 1 … thumb *n* → the Courses gear-line links.
- **Visible focus:** the global 2 px `--accent` ring with a 2 px offset on each thumb link, unclipped (§4).
- **Targets:** thumbs are 128 × 96 px or larger.
- **Not by colour alone:** the strip has no state shown by colour; the unavailable tile has an icon and words.
- **Contrast** (tokens from `src/app/tokens.css`, ratios as E3 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (heading) | 18.9:1 | same | same | 18.9:1 | 3:1 (large) |
| `--muted` on `--bg` (captions, unavailable tile) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`. No new tokens.
- **Icons:** `ImageOff` only (Lucide, stroke 1.75), through the reused tile.
- **Reused from `shots-ui.module.css`:** `.thumb` (link and 4 : 3 image), `.missing` (unavailable tile), `.srOnly`,
  `.wallFigure`, `.caption` (one line with ellipsis). Reused helpers: `shotHref`, `shotDate`.
- **New classes** in `shots-ui.module.css`: `.strip` (the `ul`: flex row, gap, overflow, snap, focus padding),
  `.stripItem` (the `li`: fixed `flex: 0 0` width per breakpoint, snap align) and `.stripHeading` (the `h2` values
  above, because shots cannot import the learning CSS module).
- **New component:** `src/domains/shots/ui/RecentlyShared.tsx` (server); returns `null` for an empty list.
- **Changed:** `LearnHomeView` gains `recent?: ReactNode`, rendered between `bookmarks` and the Courses head. The
  Learn home route reads `recentlyShared()` in its existing `Promise.all` and a thrown read becomes an empty list, so
  `RecentlyShared` renders nothing.

## 8. Bans respected

- Emoji icons: none; Lucide `ImageOff` only.
- Kicker or eyebrow labels: none. The `h2` stands alone, and captions sit under the thumbs.
- Breadcrumbs: Learn home has none (top level); unchanged.
- Decorative monospace: none; captions use Inter.
- Glass, backdrop blur, gradient text: none. No fade masks on the row edges.
- Craft floor: no card around the strip or the thumbs, no carousel arrows or dots, no spinner, no invented counts.
- No author names (G2).

## 9. Test hooks

Unit: `tests/unit/shots/recently-shared.test.ts` renders `RecentlyShared` and checks the hooks below.

| Hook | Query |
|---|---|
| Section | `getByRole('region', { name: 'Recently shared by friends' })` |
| Heading | `getByRole('heading', { level: 2, name: 'Recently shared by friends' })` |
| List | `getByRole('list', { name: 'Recently shared by friends' })`; `getAllByRole('listitem')` count ≤ 8 |
| Thumbs | `getAllByRole('link', { name: /^Shot by a member, / })`; `href` starts `/shots/` and its `from` decodes to the assignment href with `?view=everyone` |
| Caption | the drill title as text in each `figure`; no profile or username text in the section |
| Unavailable | text "Image unavailable" inside the link; link name ends ", image unavailable" |
| Empty or failed | `queryByRole('region', { name: 'Recently shared by friends' })` is null; the component renders nothing |
| Placement | on Learn home the region comes after Bookmarks (when shown) and before the "Courses" heading in DOM order |

## 10. Open questions

Defaults are applied; the owner may override them at PR review.

1. **Placement above Courses.** It departs from mockup 05, which goes Continue → Courses (§2.1). The alternative is
   below Courses, which is quieter but undiscoverable on the phone.
2. **Laptop scrolls.** Four thumbs and part of the fifth show; the rest scroll. The alternative is a 4-column, 2-row
   grid (about 300 px taller).
3. **Shots with no known drill.** Resolved at build: they are left out (§3), so every thumb has a caption and an
   Everyone tab to return to.
