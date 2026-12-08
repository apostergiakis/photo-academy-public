# P3 Before/after pairs — design spec

## 1. Subtask and sources

- Blueprint: [261016f_progress.md, P3](../../planning/completed/261016f_progress.md), "Before/after pairs: 'Pair with…', pair view, Pairs on My shots"; §3 Learner journey, "Phone: the first before/after pair" steps 2–5 and "Laptop" steps 2–3. Gates (owner-approved 2026-10-16): G1 a shot is the "after" of at most one pair and the "before" of any number; G7 reshoot takes one file (P4, not here); G8 the server orders by shot date, no swap control.
- [PRD 07](../../prd/07-progress.md) user story 1 and [§Copy rule](../../prd/07-progress.md#copy-rule); glossary: Before/after pair, Shot, Self-critique.
- Prior specs extended, not restyled: [L6-wall-lightbox.md](L6-wall-lightbox.md) (lightbox, thumb, unavailable tile, Back, `EscapeTo`), [L8-my-shots.md](L8-my-shots.md) (archive, filter form, `.delete` text-button treatment, `useActionState` pattern of `DeleteShot`), [P2-self-critique.md](P2-self-critique.md) (details column order, alert and status lines).
- Code read: `shots/ui/Lightbox.tsx`, `ArchiveView.tsx`, `ThumbGrid.tsx`, `SelfCritique.tsx`, `archive.module.css`, `shots-ui.module.css`, `app/(app)/shots/page.tsx`, `app/(app)/shots/[id]/page.tsx`, `shots/domain/archive.ts`, `shots/domain/lightbox-model.ts` (`dateLabel`).
- Mockups: none shows pairs. The lightbox section follows the Self-check / Self-critique block; the Pairs section and pick mode follow the L8 archive grid.
- [visual-direction.md](../visual-direction.md); `.agents/skills/ui-implementation/SKILL.md`; craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied).

Fixed decisions: pick mode is the L8 archive at `/shots?pairWith=<id>`; the URL is the state (DL-0019); no swap control (G8); no new dependency, token or icon set.

## 2. Layout

`*date*` everywhere is `shotDate` (`taken_at ?? created_at`) through `dateLabel`, e.g. `3 March 2026`.

### Lightbox: "Before and after" section (`/shots/<id>`, owner only)

DOM order of the details column: `h1` date → device line → EXIF → Self-check (when present) → Self-critique (P2) → **Before and after** → Also on → Delete shot. Not rendered, and no pair fetched, when the viewer does not own the shot.

Section contents, top to bottom:

1. `h2` "Before and after" (existing `.h2`), `id="pairs"` on the section (the return target after pairing).
2. **Partner list** (only when the shot is in at least one pair): `<ul>`, 12 px gap. The shot's own "Before" (when it is an "after") comes first; then each newer partner ("After"), oldest first. So the list reads in time order, and an "after" shows at most one Before row (G1).
3. **No pairs:** one line instead of the list, `.empty` style (14 px `--muted`).
4. **Pair with…**, 4 px below the list or line.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Position | under the photo, full width of the details column | one column, details max 62ch | right details column, 296 px content |
| Partner row | grid `112px 1fr`, 12 px gap, `align-items: center` | same | same (112 + 12 + 172 px fits 296 px) |
| Partner thumb | link, 112 × 84 px (4 : 3), `object-fit: cover`, 6 px radius; unavailable: L6 missing tile at the same size | same | same |
| Row text | label "Before" or "After" 15 px 500 `--fg`; date 13 px `--muted` tabular, 2 px below; Unpair under it | same | same |
| Unpair | L8 `.delete` treatment: `Unlink` 18 px + "Unpair", 500 14 px `--fg`, min 44 px high, no fill or border | same | same |
| Pair with… | link with the `.delete` treatment: `Columns2` 18 px + "Pair with…" | same | same |

Nothing collapses between breakpoints; the details column itself moves (L6 §2). No card, fill or border around rows; the thumbnails are the only weight.

### Pick mode (`/shots?pairWith=<id>`)

The L8 archive with four changes. DOM order: **Cancel pairing** link → `h1` "Pair with…" → **lead line** → count line → filter form (with a hidden `pairWith`) → alert slot → grid of **choose buttons** (or the no-matches block). The Pairs section and the hint are not rendered in pick mode (a focused task; nothing above the grid but the instructions).

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Cancel pairing | L6 `.back` link: `ChevronLeft` 20 px + text, 44 px row, above `h1` | same | same |
| Lead line | 15 px `--fg`, line height 1.5, max 62ch, 4 px under `h1`; count line follows 4 px below | same | same |
| Filter form, grid | L8 unchanged: 2 / 3 / 4 columns | same | same |
| Choose tile | L6 thumb inside a `<button>`: no border, no padding, `--bg`, 6 px radius, full cell width, `cursor: pointer` | same | same |
| Alert slot | between the form and the grid, 0 or one line, 16 px below the form, P2 alert line (icon 16 px + 14 px `--fg`) | same | same |

The source shot is excluded from the grid. The count line counts the choices: `archiveCountLabel(items.length, total - 1, filtered)`.

### My shots: Pairs section (`/shots`, not in pick mode)

DOM order: `h1` "My shots" → count line → [P5 rhythm] → [P4 A year ago] → **Pairs** → filter form → grid. P4 and P5 insert their blocks above Pairs later; this spec reserves the slot and changes nothing else.

- **With pairs:** `<section>` with `h2` "Before and after" (`.h2`; 24 px, 28 px from 768 px; 32 px above, 12 px below), then a `<ul>` of pairs, newest pair first (`created_at desc`). Then an `h2` "All shots" (same style) directly above the filter form, so the form and grid are not read as part of Pairs.
- **No pairs, two or more shots:** one hint line under the count line (L8 `.none` style, 15 px `--muted`, 16 px above the form), no heading, no "All shots" heading.
- **Fewer than two shots:** nothing; L8 renders exactly as today.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Pairs list | 1 pair per row, 20 px row gap | 2 pairs per row, 24 px column gap, 20 px row gap | 3 pairs per row, 24 px column gap |
| One pair | 2-column grid, 8 px gap: Before left, After right (older left, G8) | same | same |
| Each side | link: L6 thumb (4 : 3, 6 px radius), caption 6 px below: "Before" or "After" 13 px 500 `--fg` + date 13 px `--muted`, one line, wraps | same | same |

At 390 px each side is about 171 px wide; no horizontal scroll from 320 px.

## 3. States

### Lightbox section

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Not the owner | `shot.owner_id !== user.id` | no section, no pair fetched | none |
| No pairs | owner, shot in no pair | `h2`, line "Pair this shot with an older or newer shot of the same subject.", Pair with… | Pair with… |
| After | shot is the `after_shot_id` of a pair | Before row (older partner), Pair with… | open the Before |
| Before of one or more | shot is the `before_shot_id` of N pairs | N After rows, oldest first, Pair with… | open an After |
| Both | shot is an after and also a before | Before row first, then After rows | open a partner |
| Partner image unavailable | thumb URL null | L6 missing tile (`ImageOff` 20 px, no visible words at 112 px; the name still says "image unavailable"); still a link | open the partner |
| Unpairing | Unpair pressed, request pending | that button reads "Unpairing…" and is disabled; section `aria-busy="true"` | none |
| Unpaired | action ok | the row disappears; status announces "Unpaired"; focus moves to Pair with… | Pair with… |
| Unpair failed | action error (network, RLS refusal, not found) | row kept; alert line under the list "Couldn't unpair these shots. Try again." | Unpair again |
| Unpair offline | `navigator.onLine` false at submit | nothing sent; alert line "You're offline. Unpair when you're back online." | Unpair when online |
| Arrived after pairing | redirect to `/shots/<id>#pairs` | the new row in place; the page scrolls to the section | none |
| Loading | navigation | unchanged L6 `shots/[id]/loading.tsx`; pairs arrive with the server render | none |

Private vs shared: pairs are owner-only (P1 RLS, read by the table's own `owner_id`). When sharing arrives (PRD 6) a viewer of a shared shot still sees no section.

### Pick mode

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default | valid own `pairWith`, other shots exist | Cancel pairing, `h1`, lead line, count, form, grid of choose buttons | choose a shot |
| Filtered | any valid filter plus `pairWith` | L8 filtered state; Clear filters keeps `pairWith` | choose a shot |
| No matches | filters give 0 choices | L8 "No shots match these filters." + Clear filters (keeps `pairWith`) | Clear filters |
| Nothing to pair with | the source is the only shot | no count, no form; line "You need one more shot to make a pair. Post a newer shot of the same subject, then pair them." + link "Post a shot" (`?post`) | Post a shot |
| Pairing | a tile pressed, request pending | every choose button disabled; status announces "Pairing…" | none |
| Paired | action ok | redirect to `/shots/<source>#pairs` (lightbox, After or Before row in place) | none |
| Already paired (G1) | `23505` on `after_shot_id`: the newer of the two already has a Before (the source, the picked shot, or this exact pair) | alert: "The newer of these shots already has a Before. Unpair it in its lightbox first, or choose another shot."; nothing written; grid re-enabled; focus to the alert | choose another shot |
| Not found | either shot missing or not the user's (deleted in another tab) | alert: "One of these shots couldn't be found. It may have been deleted." + link "Back to My shots" | Back to My shots |
| Failed | any other error | alert: "Couldn't pair these shots. Try again." | choose again |
| Signed out | no session | alert: "You're signed out. Sign in and try again." + link "Sign in" (`/login`) | Sign in |
| Offline | `navigator.onLine` false at submit | nothing sent; alert: "You're offline. Pair these shots when you're back online." | choose again when online |
| Bad `pairWith` | not a uuid, repeated, or not an own shot | dropped like an unknown filter: the normal archive renders; no shot of another user is read or shown | as L8 Default |
| Loading, error | navigation, query throws | L8 `shots/loading.tsx` and `shots/error.tsx` unchanged | as L8 |

### My shots Pairs section

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Hidden | fewer than two own shots, or pick mode | nothing | as L8 |
| Hint | two or more shots, no pairs | the hint line | open a shot |
| Pairs | one or more pairs | section, list, then `h2` "All shots" | open a side |
| Side image unavailable | thumb URL null | L6 missing tile with "Image unavailable"; still a link | open the lightbox |
| Pairs failed | `myPairs` fails | section `h2` + line "Couldn't load your pairs. Reload to try again."; the archive still renders | reload |
| Shot deleted | either shot deleted (L8) | the pair is gone (P1 cascade); with no pairs left, the hint or nothing | as above |

## 4. Interactions

- **Pair with…** is a plain link to `pairPickHref(shot.id)` (`/shots?pairWith=<id>`). No JS needed.
- **Pick mode URL:** `parseArchiveFilters` gains `pairWith` (uuid or null). `archiveFilterHref` keeps `pairWith`, so Clear filters goes to `/shots?pairWith=<id>`. The filter form keeps `action="/shots"` and adds `<input type="hidden" name="pairWith">`, so Apply keeps the mode. The page re-reads the source with `.eq('owner_id', user.id)`; no row means pick mode is dropped.
- **Choose a shot:** the grid is one client island (`PairPickGrid`) with `useActionState(createPairAction)`. Each tile is `<form action={formAction}>` with hidden `source` and `target` and one submit `<button>` wrapping the thumb. This also works before hydration (React progressive enhancement for server actions). On success the action revalidates `/shots` and `/shots/<source>`, then redirects to `/shots/<source>#pairs`. The server orders the pair by shot date (G8); the learner never picks a side.
- **Offline check:** each form's `onSubmit` checks `navigator.onLine` first (as `DeleteShot` does); offline prevents the submit and shows the offline alert.
- **Errors:** the alert renders in the slot above the grid with `tabIndex={-1}`, and focus moves to it so the message is read before the grid. Choosing again clears it.
- **Cancel pairing:** link to `/shots/<source>#pairs`. Escape anywhere in pick mode does the same (reuse `EscapeTo`; it already ignores modifier keys and open dialogs).
- **Keyboard path (pick mode):** Tab from the shell → Cancel pairing → Course → Assignment → Device → Apply filters → Clear filters (when filtered) → choose buttons in grid order. Enter or Space on a choose button pairs and returns to the lightbox.
- **Return to the lightbox:** the redirect drops the original `?from=`, so Back reads "Back to My shots" (L6 fallback). The `#pairs` hash scrolls the section into view natively; focus is not moved (the new page and its `h1` are the arrival cue).
- **Partner thumb (lightbox) and pair sides (My shots):** links to `shotHref(partnerId, '/shots')`, so Back from there reads "Back to My shots".
- **Unpair:** a client island for the section (`ShotPairs`) with `useActionState(deletePairAction)`; each row is `<form action>` with a hidden `pairId` and the Unpair submit button. No confirm dialog: unpairing deletes no shot and is redone with Pair with…. No optimistic removal; the row leaves after the action succeeds and the route revalidates. No undo. Focus then moves to Pair with…, and the status announces "Unpaired".
- **No optimistic pairing:** the pair shows only after the server saved it.
- **Motion:** none. Reduced motion needs nothing.

## 5. Copy

Final strings, in one exported `PAIRS_COPY` object in `shots/domain/pairs.ts`. None names a streak, loss, countdown or another learner (PRD 7 copy rule). Errors never include a shot id. "…" is the single character U+2026.

| Where | String |
|---|---|
| Section `h2` (lightbox and My shots) | Before and after |
| Row and side labels | Before · After |
| Lightbox, no pairs | Pair this shot with an older or newer shot of the same subject. |
| Pair with… link | Pair with… |
| Unpair button (visible) | Unpair |
| Unpair button (accessible name) | Unpair *Before* or *After*, *date* (the partner's label and date), e.g. `Unpair Before, 3 March 2026` |
| Unpair, pending | Unpairing… |
| Status, unpaired | Unpaired |
| Unpair error | Couldn't unpair these shots. Try again. |
| Unpair offline | You're offline. Unpair when you're back online. |
| Pick mode page title | Pair with… · Photo Academy |
| Pick mode back link | Cancel pairing |
| Pick mode `h1` | Pair with… |
| Pick mode lead line | Choose a shot to pair with your shot from *date*. The older one shows as Before. |
| Choose button name | Pair with *thumb name* (the L8 name, e.g. `Pair with Golden hour, 3 March 2026`) |
| Pick mode, nothing to pair with | You need one more shot to make a pair. Post a newer shot of the same subject, then pair them. |
| Its link | Post a shot |
| Status, pairing | Pairing… |
| Already paired (G1) | The newer of these shots already has a Before. Unpair it in its lightbox first, or choose another shot. |
| Not found | One of these shots couldn't be found. It may have been deleted. · Back to My shots |
| Pair failed | Couldn't pair these shots. Try again. |
| Signed out | You're signed out. Sign in and try again. · Sign in (reuse `DELETE_COPY`) |
| Pair offline | You're offline. Pair these shots when you're back online. |
| My shots hint | Pair an early shot with a newer one of the same subject to see what's changed. Open either shot and choose Pair with… |
| My shots grid heading (only with pairs) | All shots |
| Pairs failed | Couldn't load your pairs. Reload to try again. |
| Image `alt` (lightbox partner, My shots side) | *Before* or *After*, *date*, e.g. `Before, 3 March 2026` |
| Unavailable thumb name | *Before* or *After*, *date*, image unavailable |

## 6. Accessibility

- **Lightbox structure:** `<section aria-labelledby>` named by the `h2` (region "Before and after"). Partner rows are a `<ul aria-label="Paired shots">`. Each thumb link takes its name from the `img` alt ("Before, 3 March 2026"); the visible label and date beside it are plain text (they repeat the name for sighted users; the link name stays short and unique per row).
- **My shots structure:** region "Before and after"; `<ul aria-label="Your pairs">`; each pair is an `li` holding two links in DOM order Before, After. Each link's name is the img alt; the visible caption inside the link is `aria-hidden="true"` so the name is not read twice.
- **Pick mode structure:** one `h1`; L8 form `aria-label="Filter shots"`; the grid stays `<ul aria-label="Your shots">` of `li` > `form` > `button`. Button name: visually hidden "Pair with " + the img alt. Busy: the `ul` gets `aria-busy="true"` while pairing.
- **Live regions:** one visually hidden `role="status"` per island: "Pairing…" in pick mode; "Unpaired" in the lightbox section. Every error, offline and not-found line is `role="alert"`.
- **Focus order, lightbox (owner):** Back → … Self-critique controls → partner thumb 1 → Unpair 1 → … → Pair with… → Also on links → Delete shot.
- **Focus order, My shots with pairs:** shell → pair 1 Before → pair 1 After → … → filter form → grid.
- **Focus moves:** after Unpair to Pair with…; after a pick error to the alert (`tabIndex={-1}`). Nothing else moves focus.
- **Focus ring:** global 2 px `--accent`, 2 px offset on links, choose buttons and Unpair. The choose button keeps the 6 px radius so the ring follows the thumb.
- **Targets:** Pair with…, Unpair, Cancel pairing, Post a shot and alert links are at least 44 px high; lightbox partner thumbs 112 × 84 px; choose tiles and pair sides are at least 160 px wide on phone.
- **Not by colour alone:** Before and After are words on every side and in every name; disabled choose buttons are not styled by colour (the status line says "Pairing…"); alerts carry an icon and words.
- **Reduced motion:** nothing animates; hash scroll uses the browser default.

Contrast (tokens from `src/app/tokens.css`):

| Pair | Light | Dark | Needs |
|---|---|---|---|
| `--fg` on `--bg` (labels, Unpair, Pair with…, lead, alerts) | 18.9:1 | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (dates, hint, no-pairs line) | 5.3:1 | 6.7:1 | 4.5:1 |
| Focus ring `--accent` on `--bg`, Ink · vermilion · cobalt | 18.9 · 5.12 · 7.06:1 | 18.9 · 6.65 · 6.85:1 | 3:1 |
| L8 Apply (`--bg` on `--accent`) | unchanged from L8 | unchanged | 4.5:1 |

`--line` (missing tile border) is never the only cue; the icon and the name carry it.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens, no hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `Columns2` (Pair with…), `Unlink` (Unpair), `AlertCircle` (errors), `WifiOff` (offline), plus L6's `ChevronLeft` and `ImageOff`.
- **New components:**
  - `shots/ui/ShotPairs.tsx`: client island for the lightbox section (rows, Unpair forms, status, alert).
  - `shots/ui/PairPickGrid.tsx`: client island for the pick-mode grid (choose forms, status, alert slot).
  - `shots/ui/PairsSection.tsx`: server component for My shots (list, hint, failed line). No client JS.
- **Changed:** `Lightbox` renders `ShotPairs` after `SelfCritique` when the viewer owns the shot; `ArchiveView` takes optional `pairWith` (source date for the lead) and `pairs` props, renders pick mode or the Pairs section; `ThumbGrid` stays the link grid (pick mode does not reuse it; `PairPickGrid` reuses its `.grid`, `.grid4`, `.thumb` and `.missing` classes); `parseArchiveFilters` and `archiveFilterHref` carry `pairWith`; new `pairPickHref`.
- **Reused:** `.h2`, `.empty`, `.srOnly`, `.back`, `.delete`, P2's `.critiqueAlert` look for alert lines, L8 `.none`, `.link`, `.start`, `shotHref`, `dateLabel`, `shotDate`, `EscapeTo`, `DELETE_COPY.signedOut` and `signIn`.
- **Styles:** a `/* P3 pairs */` block in `shots-ui.module.css` (lightbox rows, choose button) and in `archive.module.css` (Pairs list, lead line).

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. "Before" and "After" are captions under or beside a photo, not labels above a heading.
- Breadcrumbs: not needed; pick mode has a Cancel pairing link and the lightbox keeps L6 Back.
- Decorative monospace: none; dates use Inter tabular figures.
- Glass, blur, gradient text: none; no fill, frame or shadow around pair photos.
- Craft floor: no cards around pairs or rows, no modal (unpair is reversible), no spinner (button and status text change), no hero metric or pair count, controls name their action, errors name the problem and the recovery.

## 9. Test hooks

| Hook | Query |
|---|---|
| Lightbox section | `getByRole('region', { name: 'Before and after' })`; absent for a non-owner (`queryByRole` null) |
| Partner list | `within(region).getByRole('list', { name: 'Paired shots' })` |
| Partner link | `getByRole('link', { name: 'Before, 3 March 2026' })`, href starts `/shots/<partner uuid>?from=` ; After rows `/^After, \d{1,2} \w+ \d{4}$/`, in date order |
| No pairs line | text "Pair this shot with an older or newer shot of the same subject." |
| Pair with… | `getByRole('link', { name: 'Pair with…' })`, href `/shots?pairWith=<uuid>` (built by `pairPickHref`) |
| Unpair | `getByRole('button', { name: 'Unpair Before, 3 March 2026' })`; "Unpairing…" disabled while pending |
| Unpair status / error | `getByRole('status')` "Unpaired"; `getByRole('alert')` "Couldn't unpair these shots. Try again." |
| Pick heading | `getByRole('heading', { level: 1, name: 'Pair with…' })`; `getByRole('link', { name: 'Cancel pairing' })` href `/shots/<uuid>#pairs` |
| Pick lead | text matching `/^Choose a shot to pair with your shot from \d{1,2} \w+ \d{4}\. The older one shows as Before\.$/` |
| Pick filters | L8 form hooks; `form` contains `input[type=hidden][name=pairWith]`; Clear filters href `/shots?pairWith=<uuid>` |
| Choose buttons | `within(getByRole('list', { name: 'Your shots' })).getAllByRole('button', { name: /^Pair with / })`; none for the source id |
| Pick alerts | `getByRole('alert')` text equals the §5 string per code (`already_paired`, `not_found`, `failed`, `unauthenticated`, offline) |
| Bad `pairWith` | `/shots?pairWith=<foreign uuid>` renders `heading` "My shots", no button named `/^Pair with /` |
| My shots section | `getByRole('region', { name: 'Before and after' })`; `getByRole('list', { name: 'Your pairs' })`; each `listitem` has two links, first `/^Before, /`, second `/^After, /` |
| Grid heading | `getByRole('heading', { level: 2, name: 'All shots' })` only when pairs exist |
| Hint | text starts "Pair an early shot with a newer one"; absent with fewer than two shots and in pick mode |
| Pairs failed | text "Couldn't load your pairs. Reload to try again." |

Unit tests pin `PAIRS_COPY` to §5, the `pairWith` round trip (`parseArchiveFilters(new URLSearchParams(pairPickHref(id, filters)))` returns the same `pairWith` and filters), and the error-code to message mapping.

## 10. Open questions

Resolved: the owner accepted all defaults. Each is as built.

1. **Back after pairing.** The redirect to `/shots/<source>#pairs` drops the original `?from=`, so Back reads "Back to My shots". Keeping it means carrying `from` through pick mode; default: not kept.
2. **Bad or foreign `pairWith`.** Dropped silently and the normal archive renders (as L8 drops unknown filter values). Alternative: a 404. Default: drop.
3. **Pairs list length.** Every pair shows on My shots, newest pair first, uncapped (bounded by G1 at the shot quota). If a long list pushes the grid too far on a phone, cap it with a "Show all pairs" link later.
4. **Unpair placement.** Only in the lightbox, no confirm, no undo. My shots is read-only for pairs. Default: keep.
5. **Pair with… with one shot.** Shown even when the learner has one shot; pick mode then shows "You need one more shot…". Default: keep (no extra count query on the lightbox).
6. **"All shots" heading.** Added above the filter form only when pairs exist, so the form is not read as part of Pairs. P4 and P5 may want it whenever their blocks render; they decide then.
