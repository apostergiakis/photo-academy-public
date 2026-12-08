# S5 Shots on a spin: spin wall, upload sheet target, past spin thumbnails — design spec

## 1. Subtask and sources

- Blueprint: [261016d_spin.md, S5](../../planning/completed/261016d_spin.md), "Shots on a spin"; learner journey §3
  steps 7, 9–13, 19–20 and 25
- Extends [S4-spin-wheel.md](S4-spin-wheel.md). Everything S4 pins (layout, reels, timer, copy, tokens) stands; this
  spec only replaces the S4 wall placeholder and adds to the past spins rows, the upload sheet and the lightbox.
- Mockups: [03-spin-board.html](../mockups/03-spin-board.html), Spin halves only: "Laptop: Spin" past-spin rows (two
  34 × 26 mini frames per row, filled or dashed). The board cards' three 4 : 3 frame slots are the nearest approved
  pattern for the spin wall (a board target is a spin). [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html)
  for the wall, lightbox and sheet.
- [visual-direction.md](../visual-direction.md): frame slots are the signature; dashed frames for missing shots
- [PRD 04](../../prd/04-spin.md); glossary: Spin, Shot, Twist
- S5 contract (orchestrator notes): `outsideTime`, `spinWall(spinId)`, spin `Destination`, `destinationFromPath`
  matching `/spin/<uuid>`, lightbox `?from` allowing `/spin/<uuid>`, `spin_pending` → 503 (retried by the queue)
- Existing UI extended, not restyled: `challenges/ui/{SpinDetail,PastSpins}.tsx`,
  `shots/ui/{UploadSheet,ThumbGrid,Lightbox}.tsx`, `learning/ui/{FrameSlots,ThumbStrip}.tsx` (patterns only)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- One control posts to a spin from its page: the first empty frame on the spin wall, "Post shots" (the assignment
  wall's "Add shot" slot pattern). It links to `?post`; the sheet preselects the spin from the path. It stays after
  "Time's up".
- "Outside time" is a caption under the thumbnail, never over the photo, never blocking, and always words plus an
  icon.
- Spin details stay owner-only. Nothing on these screens is visible to other users, and a shot shared to Everyone
  never names its spin to anyone but the owner.

## 2. Layout

Mobile-first, inside S4's 880 px column. Widths checked at 390, 768 and 1440 px.

### `/spin/[id]` — spin wall

S4 DOM order holds; the wall replaces the placeholder:

breadcrumbs → `h1` → twist line → meta line → timer readout → lesson link → `h2` "Your shots" → outside-time note
(only when a shot is flagged) → frame grid → empty line (0 shots) or failed line.

**Frame grid.** `<ul>`, 3 equal columns at every width (the board card's three frames; phone is not a squeezed
laptop: three 114 px frames fit 390 px and keep the slot rhythm). Items, in posting order (`created_at` ascending):

1. one filled frame per shot (thumbnail link to the lightbox)
2. one **Post shots** frame (link)
3. decorative empty frames until the grid holds at least 3 items

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| `h2` | S4: 24 px, 32 px above | 28 px | 28 px |
| Outside-time note | 13 px `--muted`, 8 px under `h2`, max 62ch | same | same |
| Grid | 3 columns, 8 px gap, 12 px under `h2` (or note) | 3 columns, 10 px gap | 3 columns, 12 px gap, grid max 720 px |
| Frame | 4 : 3, 6 px radius (~114 × 85 px) | ~236 × 177 px | ~232 × 174 px |
| Caption row | under the frame, 6 px gap, 12 px Inter `--muted`, `Clock` 14 px | same | 13 px |
| Empty / failed line | 14 px `--muted`, 12 px under the grid | same | same |

**Filled frame:** the `ThumbGrid` thumb (image `object-fit: cover`, 6 px radius; "Image unavailable" fallback when the
URL failed to sign) and the owner's `ShareBadge` as on other walls. Under it, only for a flagged shot, the caption
row: `Clock` icon + "Outside time".

**Post shots frame:** 1.5 px dashed `--muted` border, 6 px radius, `--bg` fill, `Camera` 20 px and "Post shots"
(13 px 500 `--fg`) stacked and centred; hover tint `color-mix(in srgb, var(--fg) 4%, var(--bg))` (U1). Same as the
learning `slotAdd` frame.

**Decorative empty frame:** 1.5 px dashed `--muted`, no icon, no text, `aria-hidden`. They only show while the
learner has 0 or 1 shot.

### `/spin` — past spins thumbnails

Each S4 row gains a **mini frame strip** of exactly 2 frames: the first two shots in posting order, then dashed
frames for the rest (0 shots: 2 dashed; 1 shot: 1 photo + 1 dashed; 2 or more: 2 photos). Two is the mockup's count.
The strip is decorative (`aria-hidden`); the row link carries the count in words (§6).

| | Phone 390 px | Tablet 768 px and laptop 1440 px |
|---|---|---|
| Position | under the meta line, 8 px above, left-aligned in the text column | right side of the row, before the chevron, vertically centred (mockup) |
| Frame | 44 × 33 px (learning `thumbSmall`), 4 px radius, 6 px gap | 34 × 26 px (mockup `mini`), 3 px radius, 4 px gap |
| Empty frame | 1.5 px dashed `--muted` | same |
| Unsigned photo | 1 px `--line` border, `ImageOff` 14 px `--muted` (learning `thumbMissing`) | same, icon 12 px |

Row height grows on phone (about 100 px with a twist line); the stretched row link still covers the whole row. When
the thumbnails read fails, no strip is shown on any row (an all-dashed strip would claim "no shots").

### Upload sheet — destination list

The native `<select>` stays (L5). A **Spins** `<optgroup>` comes first, above the course groups:

- the active spin (S4 `activeSpin`: newest spin with a running timer), if any
- then the most recent other spins, newest first, up to 5 (so at most 6 spin options)
- plus the spin of the current path, appended last, when the learner is on `/spin/<id>` of an older spin that is in
  the layout's recent set but not in those six

Option text (plain text, the select cannot style parts): *prompt* · Twist: *twist* · *when*. *When* is "Timer
running" for the active spin, else the S4 `spinDateLabel` ("Today", "Yesterday", "Tuesday", "12 October"). No kind
label, no technique chips: `techniqueChips` returns none for a spin, so the Technique fieldset never shows.

Examples: `Something red · Timer running` · `Doors · Twist: Shoot from ground level · Yesterday` ·
`Find Aperture in the wild · 12 October`.

Sheet layout, widths and every other row are unchanged (L5, E1).

### Lightbox

Unchanged layout. A spin is one of the shot's walls: Back reads "Back to Spin: *prompt*", and when opened from
elsewhere the spin appears under "Also on". No self-check for spins.

## 3. States

### `/spin/[id]` wall

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Empty | `spinWall` returns 0 shots | Post shots frame + 2 decorative frames; line "No shots yet. Go shoot it, then post your shots here." | Post shots |
| Some shots | ≥ 1 shot | thumbnails in posting order, then Post shots, then padding to 3 | Post shots |
| Outside time | `outsideTime(shot, spin)` true for ≥ 1 shot (timed spins only) | caption "Outside time" under each flagged thumb; the note under `h2` | none (informational) |
| Untimed spin | `timer_ends_at` null | never flagged, no note | Post shots |
| Time's up | timer ended (at load or while open) | S4 readout "Time's up"; the wall and Post shots unchanged | Post shots |
| Thumb unsigned | thumb URL null | `ThumbGrid` "Image unavailable" frame, still a lightbox link | open the shot |
| Wall failed | `spinWall` throws | Post shots frame only; line "Couldn't load your shots for this spin. Reload to try again." The rest of the page renders | Post shots |
| Loading | navigation pending | `spin/[id]/loading.tsx`: S4 bars, then `h2` bar 140 × 24 and three 4 : 3 frame blocks in the 3-column grid; `--line` fill, static | none |
| Uploading / queued | shots posted from the sheet, not yet confirmed | the wall does not show queued shots; the sheet's Posting list does (L5 rows). After a flush posts, `router.refresh()` adds them to the wall | sheet Retry when failed |
| Spin not yet synced | confirm returns 503 `spin_pending` | sheet row "Trying again soon" (existing back-off), then posts | wait |
| Offline | no network | page: 4.6 offline page; sheet: "Waiting for a connection" rows and the offline note (L5) | none |

Other S4 states (not found, error, loading of the header) are unchanged.

### `/spin` past spins

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Thumbnails | thumbs read succeeds | 2-frame strip per row as §2 | open a spin |
| No shots on a spin | 0 shots for that spin | 2 dashed frames; row name ends "no shots yet" | open a spin |
| Thumbs failed | thumbs read throws | rows without strips; no extra message (the rows still work) | open a spin |
| List failed / empty / loading | S4 | S4 lines; loading rows become 92 px on phone with two 44 × 33 blocks, 56 px with two 34 × 26 blocks from 768 px | S4 |

### Upload sheet

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Opened on `/spin/<id>` | path matches a listed spin | that spin selected; no Technique row | Choose photos |
| Opened elsewhere, spins exist | any other path | nothing selected; placeholder "Choose a spin or assignment" | Choose photos |
| No spins | user has no spins | no Spins group; placeholder "Choose an assignment" (L5) | Choose photos |
| No spins, no assignments | both empty | L5 helper "Nothing to post to yet. Assignments appear once a course is published." | none |
| Spin missing from the list | path spin outside the layout's recent set | nothing selected; helper "Choose where to post them." | choose |
| Posting row for a spin | queued item with a spin link | row title = the spin prompt; "Spin" when the spin is not in the list | — |

### Lightbox

| State | Trigger | What shows |
|---|---|---|
| From the spin wall | `?from=/spin/<id>` and the shot is linked to that spin | Back "Back to Spin: *prompt*" → `/spin/<id>#shot-<id>`; image alt names the spin |
| From elsewhere | other `from`, or none | "Also on: Spin: *prompt*" link with the shot's other walls |
| `from` not this shot's spin | forged or stale `from` | ignored; Back goes to My shots (existing allowlist rule) |
| Viewer is not the owner | a shared shot opened by someone else | no spin named anywhere (spins are owner-only under RLS) |

## 4. Interactions

- **Post shots frame** (`/spin/[id]`): `<Link href="?post" scroll={false}>`. The sheet opens with the spin preselected
  (`destinationFromPath` on `/spin/<uuid>`); focus starts on Choose photos (L5). Close returns to the spin page with
  focus on the Post shots frame (L5 close behaviour).
- **Posting:** `linksFor` builds `{ spinId }` for a spin destination. After a Post, the existing queue, back-off and
  refresh run; a 503 `spin_pending` is retried like any 503. No optimistic tile on the wall.
- **Thumbnail:** link to `/shots/<id>?from=/spin/<id>` (`shotHref`). Back and Escape return to `/spin/<id>#shot-<id>`;
  `FocusFromHash` puts focus back on that thumbnail.
- **Destination choice:** a manual choice holds on the path it was made on (`chosenFor`), spins included.
- **Dates in option text** use the device timezone with the S4 hydrated pattern (UTC before hydration).
- **Outside-time flag** is computed on the server for the page render (`outsideTime` with `takenAt ?? createdAt`). It
  is not live: a shot is flagged by when it was taken, which does not change while the page is open.
- **Motion:** none added. Hover tints only (120 ms colour transition).
- **Keyboard path, `/spin/[id]`:** primary nav → breadcrumb "Spin" → Open the lesson (if any) → shot thumbnails in
  posting order (each followed by its share badge control, as on other walls) → Post shots → end. Decorative frames
  and the mini strips take no focus.
- **Keyboard path, `/spin`:** unchanged from S4; strips add no tab stops.

## 5. Copy

New strings join `SPIN_COPY` (challenges), `UPLOAD_COPY` (shots) or the walls copy (shots); names are the
implementer's call, the strings are not.

| Where | String |
|---|---|
| Post shots frame (visible) | Post shots |
| Post shots frame (name) | Post shots to this spin |
| Empty wall line | No shots yet. Go shoot it, then post your shots here. |
| Wall failed | Couldn't load your shots for this spin. Reload to try again. |
| Outside-time caption | Outside time |
| Outside-time note | Outside time means the photo was taken before this spin or after its timer ended. It stays on this spin. |
| Thumb name | Shot *n*, *date* (existing `extraName`); flagged: Shot *n*, *date*, outside time |
| Past row, extra name text | *n* shots · 1 shot · no shots yet (visually hidden, appended to the row link name after a comma) |
| Sheet optgroup | Spins |
| Sheet placeholder with spins | Choose a spin or assignment |
| Sheet option | *prompt* · Twist: *twist* · *when* (twist part only when present) |
| Option *when*, active | Timer running |
| Option *when*, other | S4 `spinDateLabel` |
| Posting row title, unknown spin | Spin |
| Lightbox wall title | Spin: *prompt* |
| Lightbox back | Back to Spin: *prompt* (existing "Back to *wall title*") |
| Lightbox image alt | Your shot for Spin: *prompt*, *date* (existing pattern) |
| Lightbox also on | Also on: Spin: *prompt* (existing pattern) |

Removed: the S4 wall placeholder "Posting shots to a spin arrives in a later update." No counts of other learners and
no scores. "Outside time" never says "late", "invalid" or "doesn't count".

## 6. Accessibility

- **Wall structure:** `<section aria-labelledby>` on the `h2` "Your shots"; the grid is `<ul aria-label="Shots on
  this spin">`. Filled frames are links named by the thumbnail `alt` (the thumb name). The caption row is visible
  text inside the `<li>`, after the link, and the "outside time" fact is also in the link name, so a screen reader
  user hears it on the link. Decorative frames are `<li aria-hidden="true">`.
- **Post shots frame:** a link, `aria-label="Post shots to this spin"` (distinct from the nav's "Post shots" camera
  link). Icon `aria-hidden`.
- **Outside-time note:** a plain `<p>`; not a live region (it is present at render).
- **Past rows:** the strip is `aria-hidden`. The row link's name is the prompt plus the visually hidden count, e.g.
  "Something red, 2 shots". Without thumbs data, no count text.
- **Sheet:** options are native; the Spins optgroup has `label="Spins"`. The select keeps its "Posting to" label.
- **Lightbox:** Back link text names the spin; no other change.
- **Targets:** phone frames are ~114 × 85 px; Post shots frame is the whole frame. Mini strips are not targets (the
  row is). All ≥ 44 px.
- **Focus:** global 2 px `--accent` ring, 2 px offset, on thumbnails and the Post shots frame (6 px radius follows).
- **Not by colour alone:** outside time is words + `Clock` icon + link name; dashed vs solid frames differ by border
  style and content, not colour.
- **Reduced motion:** nothing animates beyond the global hover rule.
- **Reflow:** at 320 px and 200% text, frames shrink in the 3-column grid and captions wrap; no sideways scroll.

Contrast (tokens from `src/app/tokens.css`, ratios as in S4):

| Pair | Light (all accents) | Dark (all accents) | Needs |
|---|---|---|---|
| `--muted` on `--bg` (caption, note, empty line) | 5.3:1 | 6.7:1 | 4.5:1 |
| `--fg` on `--bg` (Post shots label) | 18.9:1 | 18.9:1 | 4.5:1 |
| `--muted` dashed frame border on `--bg` | 5.3:1 | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | Ink 18.9 · vermilion 5.1 · cobalt 7.1:1 | 18.9 · 6.65 · 6.85:1 | 3:1 |

`--line` (unsigned mini frame border) is never the only cue; the `ImageOff` icon is.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75): `Camera` (Post shots frame), `Clock` (outside time), `ImageOff` (unsigned
  thumbs). All others as S4.
- **Reused:** `ThumbGrid` thumb markup and `ShareBadge`, `shotHref`, `extraName`, `shotDate`, `FocusFromHash` (shots);
  the learning `slotAdd` / `thumbSmall` / `thumbEmpty` / `thumbMissing` styles as the visual reference (copied into the
  owning context's CSS, not imported across contexts); S4 `spinDateLabel`, `activeSpin`.
- **New, `shots/ui/`:** `SpinWall.tsx` (server: section, note, grid, Post shots frame, padding, empty and failed
  lines). The route passes it into `SpinDetail` as a `wall` node, replacing the placeholder.
- **Changed:** `SpinDetail` (takes `wall: ReactNode`); `PastSpins` (takes per-spin thumbs, or null when the read
  failed, and renders the strip); `UploadSheet` and `upload-sheet-model` (spin destinations, optgroup, placeholder,
  option text, row title); `lightbox-model` callers (spin wall refs); `spin/[id]/loading.tsx`, `spin/loading.tsx`.
- **Data the routes compose** (through each `index.ts`): `spinWall(spinId)`; first-two-thumbs-and-count per spin for
  the past list; spin destinations for the layout; spin wall refs (`{ href: '/spin/<id>', title: 'Spin: <prompt>',
  selfCheck: null }`) for the lightbox.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. "Outside time" is a caption under a photo, not a label above a heading; the Spins
  optgroup is a native group label.
- Breadcrumbs for wayfinding: unchanged from S4; the lightbox Back link names its wall.
- Decorative monospace: none.
- Glass and blur: none. Captions sit below photos; nothing overlays them except the existing share badge.
- Gradient text: none.
- Craft floor: no new modal (the sheet is the existing dialog), no nested cards, no coloured side borders, no hero
  metrics, skeletons not spinners, errors name the problem and the recovery.

## 9. Test hooks

### Pure functions

- `challenges/domain/timer.ts` `outsideTime({ takenAt, createdAt }, { spunAt, timerEndsAt })` —
  `tests/unit/challenges/outside-time.test.ts`: inside (incl. both bounds) → false; before `spunAt` → true; after
  `timerEndsAt` → true; `takenAt` null uses `createdAt` (inside and outside cases); `timerEndsAt` null → false.
- `shots/domain/upload-sheet-model.ts` — `tests/unit/shots/upload-sheet-model.test.ts`:
  - `destinationFromPath('/spin/<uuid>', dests)` selects the spin; an unknown uuid, a non-uuid and `/spin` select
    nothing; assignment paths behave as before.
  - spin destinations: active first, then up to 5 newest others (6 inputs + active → 6 options, never 7 without the
    path spin); the path spin is appended once when outside the six; no active → 5 newest.
  - option text: `Something red · Timer running`; with twist `Doors · Twist: Shoot from ground level · Yesterday`.
  - `techniqueChips(spinDest)` is empty; `linksFor(spinDest, ['x'])` is `[{ spinId }]`.
  - placeholder is "Choose a spin or assignment" with spins and "Choose an assignment" without.
  - `postedRows` titles a spin row by its prompt, and "Spin" when the spin is absent.
- `shots/domain/lightbox-model.ts`: with a spin wall ref, `from=/spin/<id>` → `back` `/spin/<id>`, the spin not in
  `alsoOn`; another `from` → spin listed in `alsoOn`; a `from` naming a different spin → `/shots`.

### Accessible handles

| Hook | Query |
|---|---|
| Wall | `getByRole('region', { name: 'Your shots' })` → `getByRole('list', { name: 'Shots on this spin' })` |
| Shot thumbs | within the list, `getAllByRole('link', { name: /^Shot \d+, / })`, in posting order |
| Outside time | `getByRole('link', { name: /, outside time$/ })`; visible text "Outside time"; note text starting "Outside time means" |
| Post shots | `getByRole('link', { name: 'Post shots to this spin' })` with `href` ending `?post` |
| Empty | text "No shots yet. Go shoot it, then post your shots here." |
| Wall failed | text "Couldn't load your shots for this spin. Reload to try again." |
| Placeholder gone | `queryByText('Posting shots to a spin arrives in a later update.')` is null |
| Past row | `getByRole('region', { name: 'Recent spins' })` → `getByRole('link', { name: 'Something red, 2 shots' })`; zero: name ends ", no shots yet" |
| Sheet | `getByRole('dialog', { name: 'Post shots' })` → `getByRole('combobox', { name: 'Posting to' })` has the spin selected on `/spin/<id>`; `getByRole('group', { name: 'Spins' })` is not queryable for optgroups in all engines, so assert `getByRole('option', { name: 'Something red · Timer running' })` and option order (spins before assignments) |
| No chips | `queryByRole('group', { name: 'Technique (optional)' })` is null with a spin selected |
| Lightbox back | `getByRole('link', { name: 'Back to Spin: Something red' })` with `href` `/spin/<id>#shot-<shotId>` |
| Lightbox also on | `getByRole('link', { name: 'Spin: Something red' })` |

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; the keyboard path in §4; post two
shots to a spin from its page (one with a `taken_at` before `spun_at`, shown "Outside time"); post after "Time's up";
open the sheet from Learn and see the Spins group; open a wall thumbnail and press Back; a second user cannot open the
spin (S4 not found) and sees no spin named on a shared shot.

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Older spins in the sheet.** The layout cannot read the current path, so the sheet only knows the spins the layout
   passes. Default: the layout passes the same 20 newest spins S4 lists; the sheet shows active + 5 and appends the
   path spin when it is among the 20. A spin older than that (reachable only by a saved URL) opens the sheet with
   nothing selected. Alternative: carry the spin id in the link (`?post=<id>`), which needs the title fetched in the
   sheet.
2. **Active + five: six or five options.** Default: the active spin plus five others (up to 6). Change to five in
   total if the list feels long on phone.
3. **Preselect the active spin away from its page.** Default: no; the learner picks (journey step 10 only asks that it
   is listed). Preselecting would risk posting an assignment shot to a spin by accident.
4. **Two mini frames per past row.** Default: 2 at every width (mockup), first two shots in posting order. A spin
   with more shows no "+n" (the count is in the link name only). A visible count can follow if learners ask.
5. **Outside time in the lightbox.** Default: not shown there; the wall carries it. Adding it needs the spin window in
   the lightbox query.
6. **Spin wall order.** Default: posting order (oldest first), matching assignment slots. Newest first would differ
   from every other wall.
