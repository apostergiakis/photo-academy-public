# L6 Walls and lightbox — design spec

## 1. Subtask and sources

- Blueprint: [261015b_learn.md, L6](../../planning/completed/261015b_learn.md), "Walls and lightbox: assignment and lesson walls, signed GET"
- Mockup: [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html) "Laptop: assignment wall" (filled frame slots, meta line, 4-column grid) and "Laptop: lightbox" (photo stage, details panel, EXIF `dl`, self-check, "Also on"). Removed for PRD 2: Everyone and My shots tabs, the Camera/Phone segment, Private/Shared badges, the share switch, Delete (L8).
- [visual-direction.md](../visual-direction.md) (walls as clean grids, EXIF in small UI text, frame slots); [L2 spec](L2-learn-pages.md) (assignment and lesson page layout this extends); [4.6-offline.md](4.6-offline.md)
- [PRD 02](../../prd/02-learn.md) capstone story; design spec §4 (read rule) and §7; glossary: Shot, Wall, Self-check, Drill
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions: lightbox is a full page at `/shots/<id>?from=<wall href>` (allowlisted `from`, else `/shots`); no next/prev; no delete; thumbs are plain `<img>` inside links with `id="shot-<id>"`; Escape goes back; focus returns via the hash.

## 2. Layout

Mobile-first; shell, breadcrumbs and `h1` sizes inherited from 4.3 and L2.

### Assignment wall (assignment page)

DOM order is L2's, with the frame slots filled: breadcrumbs → `h1` → objective → frame slots → progress line → posting line → brief … body → "More shots" section (only with extras).

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Frame slots | L2 grid, 3 columns, 8 px gap, aspect 3 : 2 | L2 flex wrap, 150 × 100 px | same as tablet |
| Filled slot | `<img>` `object-fit: cover`, 6 px radius, fills the slot; no border | same | same |
| "More shots" grid | 2 columns, 8 px gap | 3 columns, 10 px gap | 4 columns, 10 px gap (mockup) |
| Thumb | aspect 4 : 3, `object-fit: cover`, 6 px radius | same | same |

Slots fill with the viewer's shots in posting order (`created_at`, then `id`); slot *n* holds shot *n*. Shots beyond `shots_required` go to "More shots", after the body, `h2` Instrument Serif 24 px (28 px from 768 px), 32 px above.

### Lesson wall (lesson page)

A `section` "Your shots" rendered after the Assignments section in the DOM, always (empty state when no shots).

| | Phone 390 px | Tablet 768 px | Laptop 1024–1279 px | Laptop 1440 px |
|---|---|---|---|---|
| Position | after Assignments | after Assignments | after Assignments, body column | grid area under the article in the body column (rail stays right) |
| Grid | 2 columns, 8 px gap | 3 columns, 10 px gap | 3 columns | 3 columns (body is 65ch) |

Thumbs as on the assignment wall. No captions on thumbs (the Everyone captions in the mockup carried names; own shots do not need them).

### Lightbox (`/shots/<id>`)

DOM order: Back link → `figure` (photo) → details: `h1` date → device line → EXIF `dl` → `h2` "Self-check" + list → "Also on" line. The owner's Self-critique section (P2) sits after Self-check; see [P2-self-critique.md](P2-self-critique.md). The owner's Pairs section (P3) follows the Self-critique; see [P3-shot-pairs.md](P3-shot-pairs.md).

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Grid | one column | one column, max 720 px | `1fr 320px`, 32 px gap |
| Back link | top, full-width row 44 px | same | top of the photo column |
| Photo | full width, `object-fit: contain`, max height 70 vh, 4 px radius | same, centred | max height `calc(100vh - 120px)`, sticky `top: 24px` |
| Details | 20 px below photo | same, max 62ch | right column, 1 px `--line` left rule, 24 px padding |
| EXIF `dl` | 2 columns, 12 × 14 px gap, `--line` rules above and below (mockup) | same | same |

No grey stage fill (no token; the photo sits on `--bg`). No horizontal scroll from 320 px.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Assignment, empty | 0 own shots linked | L2 unchanged: dashed slots, "0 of 3 shots", posting line | read the brief |
| Assignment, partial | 0 < n < M | n filled slots, then M − n dashed slots; "2 of 3 shots" | open a shot |
| Assignment, full | n = M | all slots filled; "3 of 3 shots" | open a shot |
| Assignment, full + extras | n > M | all slots filled; "3 of 3 shots"; "More shots" grid with the rest | open a shot |
| Lesson wall, empty | no own shot linked to its drills or tagged with its technique on a capstone | `h2` "Your shots" + empty line + posting line | open an assignment (rail) |
| Lesson wall, filled | ≥ 1 shot | grid in posting order | open a shot |
| Image unavailable (thumb) | signing failed (null URL) | tile in the slot/grid shape: 1 px `--line` border, 20 px `ImageOff` icon, "Image unavailable" 12 px `--muted`; still a link | open the lightbox |
| Lightbox, full EXIF | all five fields present | five rows: Aperture, Shutter, ISO, Focal length, Lens | Back |
| Lightbox, partial EXIF | some fields null | only present rows, same order; no "—" placeholders | Back |
| Lightbox, no EXIF | all five null | no `dl`; line "No camera settings were saved with this shot." | Back |
| Lightbox, image unavailable | signing failed | photo area: `ImageOff` 32 px, "This image couldn't load. Try again in a moment.", link "Reload" (same URL); details render | Reload |
| Lightbox, no self-check | no linked assignment (capstone tag only, or none) | no Self-check heading or list | Back |
| Lightbox, no Also on | shot is on one wall only | no "Also on" line | Back |
| Lightbox, other user's or unknown id | RLS returns no row | 4.3 not-found page, HTTP 404; no URL signed | Go to Learn |
| Loading | navigation pending | `learn/loading.tsx` (L2) for walls; `shots/[id]/loading.tsx`: Back bar 120 × 14 px, photo block 100 % × 4 : 3, three bars 60/40/80 % × 14 px; `--line` fill, static | none |
| Error | query throws | route `error.tsx`: `h1` "Couldn't load this shot", line, "Try again" (`reset()`), link "Go to Learn" | Try again |
| Offline | navigation without network | 4.6 offline page; no wall or image caching | as 4.6 |

Private vs shared: not applicable in PRD 2 (every shot is private; no badge, no switch).

## 4. Interactions

- **Open:** each filled slot and grid thumb is one `<a href="/shots/<id>?from=<this page path>">` wrapping the `<img>`; Enter or tap opens. `id="shot-<id>"` sits on the link.
- **Back:** Back link `href` = allowlisted `from` + `#shot-<id>` (fallback `/shots`). Escape anywhere on the lightbox (client `EscapeTo`) navigates to the same href; ignored while a modifier key is held.
- **Focus return:** client `FocusFromHash` on wall pages focuses the element whose id matches the hash after navigation, without scrolling jumps beyond `scrollIntoView({ block: 'nearest' })`; focus ring shows.
- **Also on:** each link goes to that wall's href + `#shot-<id>`, so focus lands on the same shot there.
- Hover (pointer): thumb opacity stays; a 2 px `--fg` outline is not added (photos are not decorated); the link cursor is the only hover cue. Nothing moves. No transitions, so reduced motion needs nothing.
- No optimistic updates, no undo: L6 writes nothing.

## 5. Copy

`*date*` is `taken_at`, else `created_at`, formatted `12 October 2026` (en-GB, day month year). Singular for 1.

| Where | String |
|---|---|
| Progress line | 0 of 1 shot · *n* of *M* shots (n capped at M) |
| Posting line (until L5) | Posting shots arrives in a later update. |
| Extras `h2` | More shots |
| Lesson wall `h2` | Your shots |
| Lesson wall empty | No shots yet. Shots you post for this lesson's drills show here. |
| Filled slot link name (from `alt`) | Shot *n* of *M*, *date* |
| Extra thumb link name | Shot *n*, *date* (n continues from M + 1) |
| Lesson thumb link name | *Assignment title*, *date* |
| Unavailable tile text | Image unavailable |
| Unavailable link name | the thumb name + ", image unavailable" |
| Back link | Back to *wall title* (fallback: Back to My shots) |
| Lightbox `h1` | *date* |
| Lightbox photo `alt` | Your shot for *wall title*, *date* |
| Device line | Camera · Phone |
| EXIF terms and values | Aperture f/8 · Shutter 1/320 s · ISO 100 · Focal length 24 mm · Lens *lens text* (aperture and focal length drop trailing zeros: f/2.8, 50 mm) |
| No EXIF | No camera settings were saved with this shot. |
| Self-check `h2` | Self-check |
| Also on | Also on: *wall title*, *wall title* |
| Image unavailable (lightbox) | This image couldn't load. Try again in a moment. · Reload |
| Error | Couldn't load this shot · Something went wrong loading this shot. Try again, or go back to Learn. · Try again · Go to Learn |
| Page title | *date* · Photo Academy |

Wall titles come from content (assignment or lesson title). No counts beyond the viewer's own shots.

## 6. Accessibility

- **Landmarks and headings:** lightbox has one `h1` (date), `h2` "Self-check"; photo is a `figure` without a visible caption. Lesson wall is `<section aria-labelledby>` (region "Your shots"); extras are `<section aria-labelledby>` (region "More shots").
- **Lists:** frame slots keep `<ol aria-label="Shot frames">`; empty slots keep L2's text; filled slots hold the link. Lesson and extras grids are `<ul>` of links. Self-check is `<ol aria-labelledby>`, plain text, no checkboxes (G4: read-only). EXIF is `<dl>`, `dt` 11 px `--muted`, `dd` 15 px 500 tabular.
- **Names:** link names come from the `img` `alt` (§5); unavailable tiles carry the name as visually hidden text, icon `aria-hidden`. Back link has a visible label and a 20 px `ChevronLeft` (`aria-hidden`).
- **Focus order, assignment page:** shell → breadcrumbs → filled slot links in slot order → covers links → body links → extras links.
- **Focus order, lesson page:** L2 order → assignment links → wall thumb links.
- **Focus order, lightbox:** shell → Back → Reload (unavailable only) → Also on links. Escape = Back.
- **Focus ring:** global 2 px `--accent`, 2 px offset, drawn outside the photo so it is never lost against image pixels.
- **Targets:** slots ≥ 100 × 66 px; phone grid thumbs ≥ 160 px wide; Back row 44 px; Also on and Reload links 44 px min height.
- **Not by colour alone:** unavailable state is icon + words; empty slots are dashed + text.
- **Reduced motion:** no motion added. Skeletons static.

Contrast (tokens only; ratios from `src/app/tokens.css`, as in L2 §6): `--fg` on `--bg` 18.9:1 all themes; `--muted` on `--bg` 5.3:1 light, 6.7:1 dark (dates, EXIF terms, tile text, empty line); `--accent` focus ring ≥ 5.1:1 in every accent and scheme (needs 3:1); `--line` borders are never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens, no hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75): `ChevronLeft` (Back), `ImageOff` (unavailable), `Camera`, `Smartphone` (device line, empty slot as L2).
- **New components** (`src/domains/shots/ui/`): `Wall` (thumb grid, used by lesson wall and extras), `Lightbox` (page body), `EscapeTo` and `FocusFromHash` (tiny client components). `ShotThumb` stays internal to `Wall`.
- **Changed:** `learning/ui/FrameSlots` large variant accepts filled slots (`{ href, id, src | null, name }`); `AssignmentView` and `LessonView` take an optional `wall` prop. Learning never imports shots; routes compose.
- **Reused:** `Breadcrumbs`, `.h2`, `.meta`, `.srOnly`, the 4.3 not-found page, L2 loading skeleton.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kickers: none; the Back link and breadcrumbs carry wayfinding, the date is the heading.
- Decorative monospace: none; EXIF uses Inter tabular figures.
- Glass, blur, gradient text: none; no scrim, no shadow over photos, no colour fill behind images.
- Craft floor: no cards around thumbs, no modal (full page), no spinner (skeleton), no checkbox costume for read-only questions, errors name the problem and the recovery.

## 9. Test hooks

| Hook | Query |
|---|---|
| Frame slots | `getByRole('list', { name: 'Shot frames' })`; filled: `getByRole('link', { name: 'Shot 1 of 3, 12 October 2026' })` |
| Progress line | text "2 of 3 shots" |
| Extras | `getByRole('region', { name: 'More shots' })`; links `/^Shot 4, /` |
| Lesson wall | `getByRole('region', { name: 'Your shots' })`; empty text "No shots yet. Shots you post for this lesson's drills show here." |
| Unavailable thumb | `getByRole('link', { name: /image unavailable$/ })`; text "Image unavailable" |
| Thumb anchor | link element has `id="shot-<id>"`; after Back, `document.activeElement.id === 'shot-<id>'` |
| Lightbox heading | `getByRole('heading', { level: 1, name: '12 October 2026' })` |
| Lightbox photo | `getByRole('img', { name: /^Your shot for / })` |
| Back | `getByRole('link', { name: /^Back to / })`; `keyboard.press('Escape')` reaches the same URL |
| EXIF | `getByRole('term')` texts in order Aperture, Shutter, ISO, Focal length, Lens (present ones only); `getByRole('definition')` "f/8", "1/320 s", "24 mm" |
| No EXIF | text "No camera settings were saved with this shot." |
| Self-check | `getByRole('list', { name: 'Self-check' })` 3 items; `getAllByRole('checkbox')` count 0 |
| Also on | text "Also on:"; links by wall title |
| Not found | other user's id: status 404, `getByRole('heading', { level: 1, name: 'Page not found' })` |
| Upload absent | `getAllByRole('button', { name: /Add shot/ })` count 0 in L6 |

Unit tests pin the pure models (`fillSlots`, `mergeWall`, `exifRows`, `lightboxModel`) to §5 strings exactly.

## 10. Open questions

1. **Progress cap.** "3 of 3 shots" with extras below (n capped at M). Alternative "4 of 3 shots" reads as an error; confirm the cap.
2. **Date time zone.** Server render formats in UTC unless the owner names a zone; a shot taken near midnight can show the neighbouring day.
3. **Self-check source** when a shot links to more than one assignment: the `from` wall's assignment, else the first linked one by posting order.
4. **Slug conflict (from the architect contract).** `shot_links` CHECKs reject `<course>/<stem>` slugs, so the lesson-wall capstone criterion cannot pass until the `fix/shot-link-slugs` subtask lands; design is unaffected.
5. **Lesson wall position at 1440 px.** Placed under the article in the body column while the rail holds Assignments; DOM order (rail, then wall) differs from visual order on wide screens. Confirm, or move the wall into the rail.
