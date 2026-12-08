# L8 My shots archive, delete, quota on Me — design spec

## 1. Subtask and sources

- Blueprint: [261015b_learn.md, L8](../../planning/completed/261015b_learn.md), "My shots archive, delete, quota on Me"
- Mockups: [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Me" (Location row, Storage `h2`, count
  line, 6 px meter); [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html) "Laptop: assignment wall"
  (4-column grid) and "Laptop: lightbox" ("Delete shot" with trash icon at the bottom of the details panel). No archive
  mockup exists; the archive is derived from the wall grid.
- Prior specs extended, not restyled: [L6-wall-lightbox.md](L6-wall-lightbox.md) (grid, thumb, unavailable tile,
  lightbox, Back), [L5-upload-sheet.md](L5-upload-sheet.md) (sheet, native `<dialog>`, scrim literal, banners),
  [4.4-gear-picker.md](4.4-gear-picker.md) (Me section boxes), [4.6-offline.md](4.6-offline.md)
- [PRD 02](../../prd/02-learn.md) scope: archive filtered by course and assignment, delete (DB + R2), quota 2,000 with a
  warning at 80%; glossary: Shot, Wall
- L8 Stage 1 contract: `parseArchiveFilters`, `archiveFilterHref`, `quotaDisplay`, `myShots`, `shotCount`, the delete
  server action redirecting to `/shots`. Completion stays sticky after delete (DL-0013, L7).
- Extended by [P3-shot-pairs.md](P3-shot-pairs.md): the Pairs section above the grid and the `?pairWith=` pick mode.
- Extended by [P5-rhythm.md](P5-rhythm.md): the rhythm line under the count, hidden in pick mode and on the empty archive.
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions: filters are a plain GET form with an explicit Apply button and no auto-submit; the confirm step is a
native `<dialog>`; Back from an archive lightbox goes to `/shots` (unfiltered); the quota warning never disables Post.

## 2. Layout

Mobile-first; shell, `h1` sizes and `--bg` page inherited from 4.3 and L6. No breadcrumbs: My shots is a top-level tab.

### Archive (`/shots`)

DOM order: `h1` "My shots" → count line → filter form → results (grid, or the no-matches block). The empty archive
replaces count line, form and results with the empty block.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Count line | 14 px `--muted`, 4 px under `h1` | same | same |
| Filter form | 16 px below; selects stacked, full width, 44 px high, 8 px gap; then a row: Apply (full width, 44 px) and Clear filters link under it | 20 px below; one wrapping row: three selects `flex: 1 1 180px` + Apply; Clear filters at the row end | one row: selects 220 px each, Apply, Clear filters; 24 px below |
| Select | native, label above in 13 px 500 `--fg`, 1 px `--muted` border, 10 px radius (L5 select) | same | same |
| Apply | `--accent` fill, `--bg` text, 15 px 600, 10 px radius | auto width, 20 px side padding | same |
| Grid | 2 columns, 8 px gap, 20 px below the form | 3 columns, 10 px gap | 3 columns at 1024–1439, 4 columns from 1440 (L6 `Wall columns={4}`) |
| Thumb | L6 thumb: 4 : 3, `object-fit: cover`, 6 px radius, no caption, lazy | same | same |

No horizontal scroll from 320 px. The grid fills the main column; no max width (photos lead).

### Lightbox delete (`/shots/<id>`)

L6 layout unchanged. One addition at the end of the details column, after "Also on": a 1 px `--line` rule, 24 px above,
then the **Delete shot** button (left aligned, 44 px high, no fill, no border, `--fg` text 14 px 500, `Trash2` 18 px).
On phone and tablet it sits after the details, before the page end; on laptop it is the last item in the right column.

**Confirm dialog:** native `<dialog>` with `showModal()`, centred at every width, `width: min(400px, 100% - 32px)`, 14
px radius, 24 px padding, `--bg` surface, 1 px `--line` border, no shadow; scrim `rgb(0 0 0 / 0.4)` (L5 open question
1, same literal). Inside: `h2` 24 px Instrument Serif, body 15 px / 1.5, message line, then the buttons. Phone: buttons
stacked full width, 48 px, Cancel first, 8 px gap. From 768 px: one row, right aligned, Cancel then Delete shot, 44 px.
Delete shot in the dialog is the Ink-style primary: `--fg` fill, `--bg` text.

### Me (`/me`)

Superseded in part by [E2](E2-share-by-default.md): E2 renamed this box Sharing and added the share-by-default switch and shared count. The text below is L8 as built.

Order (DOM = visual = focus): `h1` → Gear (4.4) → Appearance (4.5) → **Privacy and Storage box** → Log out. The new
box follows the mockup's right-hand box (one bordered box, two `h2`s) and 4.4's section box: 1 px `--line`, 14 px
radius, 14 px padding (18 px from 768 px), max 560 px wide, one column at every width (4.4: no grid until Sharing).

1. `h2` "Privacy", then the Location row: left "Location" 14 px 500 with "Always removed from every shot." 13 px
   `--muted` under it; right "Removed" 13 px `--muted`. 12 px vertical padding.
2. `h2` "Storage" (16 px above), count line 14 px tabular `--fg`, meter 6 px high, full width, 6 px radius, `--line`
   track, `--fg` fill to `used / 2,000` (min 0, max 100%), 8 px above and 4 px below.
3. Warning line (≥ 1,600 only), 10 px below the meter: `Info` 16 px + text 14 px `--fg` + link "Go to My shots".

### Upload sheet

One line added inside Compose, directly above the Post button (after the helper line), 12 px above Post: `Info` 16 px +
13 px `--fg` text + link "Go to My shots". Hidden while the L5 "Stopped, quota" banner shows (no duplicate message).

## 3. States

### Archive

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default | ≥ 1 own Shot, no filter | count "*n* shots"; form with all selects at "All …"; no Clear filters; grid newest first | open a Shot |
| Filtered | any valid filter in the URL | selects show the URL values; count "*m* of *n* shots"; Clear filters link; grid | open a Shot |
| No matches | filters valid, 0 results | form stays; text "No shots match these filters." and link "Clear filters" in place of the grid | Clear filters |
| Empty archive | 0 own Shots | no count, no form; text "No shots yet. Post your first shot for a drill and it shows here." and link "Post your first shot" (`?post`, opens the L5 sheet) | Post your first shot |
| Unknown filter value | value not in the allowlist | dropped by `parseArchiveFilters`; page renders as if absent; select shows "All …" | as Default |
| Image unavailable | thumb URL null | L6 tile: `ImageOff`, "Image unavailable"; still a link | open the lightbox |
| Loading | navigation pending | `shots/loading.tsx`: `h1` bar 160 × 32 px, count bar 80 × 14 px, one 44 px bar (form), 8 tiles 4 : 3 in the grid columns; `--line` fill, static | none |
| Error | query throws | `shots/error.tsx`: `h1` "Couldn't load your shots", line, button "Try again" (`reset()`), link "Go to Learn" | Try again |
| Offline | navigation without network | 4.6 offline page | as 4.6 |

### Delete

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Idle | lightbox open | Delete shot button | Delete shot |
| Confirm | Delete shot pressed | dialog: heading, body, Cancel, Delete shot; focus on Cancel | Cancel or Delete shot |
| Pending | Delete shot in dialog pressed | dialog button reads "Deleting…", both buttons disabled, dialog `aria-busy="true"`; Escape ignored | wait |
| Success | action ok | redirect to `/shots`; Shot gone from the archive and every wall | none |
| Failed, kept | R2 or server failure (`server_error`, R2 codes) | dialog stays; message "Couldn't delete this shot. It's still in My shots. Try again in a moment."; buttons re-enabled | Delete shot (retry) |
| Not found | `invalid` or `not_found` | message "This shot couldn't be found. It may already be deleted." + link "Back to My shots" | Back to My shots |
| Signed out | `unauthenticated` | message "You're signed out. Sign in and try again." + link "Sign in" (`/login`) | Sign in |
| Offline | `navigator.onLine` false on confirm | not submitted; message "You're offline. Try again when you're back online." | Cancel |

### Me Storage and sheet line (`quotaDisplay(used)`)

| State | Trigger | Me | Sheet |
|---|---|---|---|
| Normal | used < 1,600 | count line, meter | nothing |
| Warning | 1,600 ≤ used < 2,000 | count, meter, warning line | warning line |
| Full | used ≥ 2,000 | count, full meter, full line | full line; Post stays enabled (queue holds Shots, L5) |
| Count failed | `shotCount` fails | count line replaced by "Couldn't load your storage. Reload to try again."; no meter | nothing |

Private vs shared: not applicable in PRD 2 (every Shot is private). When sharing arrives (PRD 6), Delete shows only to
the owner.

## 4. Interactions

- **Filters:** `<form method="get" action="/shots">` with three named selects (`course`, `assignment`, `device`) and a
  submit button. No auto-submit on change, with or without JS (no change of context on input, WCAG 3.2.2). Apply
  reloads `/shots?…`; the URL is the state, so reload and Back keep it. "All …" options have `value=""`;
  `parseArchiveFilters` treats empty as absent. Assignment lists every assignment (no course-dependent narrowing); a
  course and assignment that do not overlap give No matches.
- **Clear filters:** a link to `/shots`.
- **Open a Shot:** each thumb is the L6 link `shotHref(id, '/shots')`, with `id="shot-<id>"`.
- **Back from the lightbox:** `/shots` is not a Wall href, so `lightboxModel` falls back to `/shots`: the Back link
  reads "Back to My shots" and goes to the unfiltered archive at `#shot-<id>` (`FocusFromHash` focuses the thumb).
  Escape does the same. The browser Back button returns to the filtered URL. "Also on" lists every Wall the Shot is on.
- **Delete:** Delete shot opens the dialog (`showModal()`); focus moves to Cancel (`autoFocus`, the safe default).
  Cancel, Escape (native `cancel`) and a backdrop click close it; native `<dialog>` returns focus to Delete shot. The
  dialog's Delete shot submits a form with a hidden `shotId` to the server action (`useActionState`). While pending,
  the `cancel` event is prevented. On failure the message renders in the dialog and focus moves to it
  (`tabIndex={-1}`). On success the action redirects; the archive renders without the Shot.
- **Escape conflict:** L6 `EscapeTo` ignores Escape while any `dialog[open]` exists, so Escape closes the dialog and
  never also navigates Back.
- **No optimistic removal, no undo:** delete is irreversible (R2 objects first, then the row); the dialog says so.
- **Motion:** none added. The dialog appears without transition; reduced motion needs nothing.

## 5. Copy

Constants are pinned in `shots/domain` (`ARCHIVE_COPY` in `archive.ts`, `QUOTA_COPY` in `quota.ts`, `DELETE_COPY`
next to the action model; names are the implementer's call, the strings are not). Numbers use en-GB grouping
(`1,600`); 2,000 comes from `MAX_SHOTS_PER_USER`. Singular for 1.

| Where | String |
|---|---|
| Page title | My shots · Photo Academy |
| `h1` | My shots |
| Count, unfiltered | 1 shot · *n* shots |
| Count, filtered | *m* of *n* shots (`1 of 1 shot` for n = 1) |
| Course select label / first option | Course / All courses |
| Assignment select label / first option | Assignment / All assignments |
| Assignment options | `<optgroup>` per course title; option "*Title* · *Kind*" (L5 format) |
| Device select label / options | Device / All devices · Camera · Phone |
| Submit | Apply filters |
| Clear | Clear filters |
| No matches | No shots match these filters. |
| Empty archive | No shots yet. Post your first shot for a drill and it shows here. |
| Empty action | Post your first shot |
| Grid list name | Your shots |
| Thumb link name (from `alt`) | *Assignment title*, *date* (no linked assignment: Your shot, *date*); L6 date format |
| Unavailable thumb | L6: "Image unavailable"; name + ", image unavailable" |
| Error | Couldn't load your shots · Something went wrong loading My shots. Try again, or go to Learn. · Try again · Go to Learn |
| Lightbox Back | Back to My shots (L6 fallback) |
| Delete button | Delete shot |
| Dialog `h2` | Delete this shot? |
| Dialog body | It leaves My shots and every wall. Completed assignments stay completed. This can't be undone. |
| Dialog buttons | Cancel · Delete shot |
| Pending | Deleting… |
| Failed, kept | Couldn't delete this shot. It's still in My shots. Try again in a moment. |
| Not found | This shot couldn't be found. It may already be deleted. · Back to My shots |
| Signed out | You're signed out. Sign in and try again. · Sign in |
| Offline | You're offline. Try again when you're back online. |
| Me `h2`s | Privacy · Storage |
| Location row | Location · Always removed from every shot. · Removed |
| Storage count (`quotaDisplay.label`) | *n* of 2,000 shots (`0 of 2,000 shots`, `1 of 2,000 shots`, `1,600 of 2,000 shots`) |
| Warning (Me and sheet) | You're close to the limit of 2,000 shots. Delete shots you no longer need to make room. |
| Full (Me and sheet) | You've reached the limit of 2,000 shots. Delete shots to post new ones. |
| Quota link | Go to My shots (reuses `UPLOAD_COPY.goToShots`) |
| Count failed | Couldn't load your storage. Reload to try again. |

No percentages on screen, no counts beyond the learner's own, no apology words, no error codes.

## 6. Accessibility

- **Archive structure:** one `h1`. Filters are a `<form aria-label="Filter shots">` (role `search` is not used; this is
  a filter, not a search). Each `<select>` has a visible `<label for>`. The grid is `<ul aria-label="Your shots">` of
  links (L6 thumb markup). The count line is plain text; full page loads need no live region.
- **Focus order, archive:** shell → Course → Assignment → Device → Apply filters → Clear filters → thumbs in grid
  order. Empty archive: shell → Post your first shot.
- **Focus order, lightbox:** L6 order → Delete shot. Dialog: Cancel → Delete shot (→ message link when shown).
- **Dialog:** `<dialog aria-labelledby>` (the `h2`) and `aria-describedby` (the body). Messages render in a
  `role="alert"` element inside the dialog, so the failure is announced; focus also moves there.
- **Me:** each block is `<section aria-labelledby>` (regions "Privacy", "Storage"). The meter is `aria-hidden="true"`;
  the count line carries the value as text. Warning is plain text, not an alert (it is read in page order).
- **Sheet line:** plain text in the Compose order: … helper → quota line link → Post.
- **Names:** Delete shot, Cancel, Apply filters are visible text buttons; icons `aria-hidden`. Thumbs named by `alt`.
- **Targets:** selects, Apply, Clear filters, Delete shot, dialog buttons, Post your first shot and Go to My shots all ≥
  44 px high (inline links get padding to 44 px); thumbs ≥ 160 px wide on phone.
- **Not by colour alone:** delete is named in words with an icon; warning and full are sentences with `Info`; the
  meter is never the only cue.
- **Focus ring:** global 2 px `--accent`, 2 px offset, including inside the dialog.
- **Reduced motion:** nothing animates. Skeleton static.

Contrast (tokens from `src/app/tokens.css`):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (text, Delete shot, warning) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (count, labels' sub-text, "Removed") | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Apply) | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 4.5:1 |
| `--bg` on `--fg` (dialog Delete shot) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` select border | 5.3:1 | same | same | 6.7:1 | 3:1 |

`--line` (meter track, rule above Delete, box and dialog borders) is never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens. Scrim:
  the L5 literal `rgb(0 0 0 / 0.4)`.
- **Icons** (`lucide-react`, stroke 1.75): `Trash2` (Delete shot), `Info` (quota line), plus L6's `ImageOff`,
  `ChevronLeft`.
- **Reused:** L6 grid, thumb and unavailable markup (`Wall` styles; extract the list or add an untitled variant,
  implementer's call), `shotHref`, `EscapeTo` (gains the open-dialog guard), `FocusFromHash`, L5 select style, L5
  scrim, 4.4 section box, `page.module.css` `.button`, `.link`, `.lead`.
- **New:** `ArchiveFilters` (server-rendered form, no client JS), `DeleteShot` (client: button, dialog, form,
  `useActionState`), `StorageSection` on Me (server). Routes `shots/loading.tsx`, `shots/error.tsx`.
- **Changed:** `Lightbox` (renders `DeleteShot` last), `UploadSheet` (optional quota prop, one line), Me page.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none; select labels are form labels, sections start with their `h2`.
- Breadcrumbs: not needed on a top-level tab; the lightbox keeps L6's Back link.
- Decorative monospace: none; counts use Inter tabular figures.
- Glass, backdrop blur, gradient text: none; the scrim is flat with no blur.
- Craft floor: the modal is earned (irreversible action, protected focus); no cards around thumbs; no hero metric for
  storage (a line and a thin meter); no coloured side borders on the warning; errors name the problem and the
  recovery; no spinner.

## 9. Test hooks

Unit (`tests/unit/shots/`):

- `quota-display.test.ts`: `quotaDisplay(0|1|1599|1600|1999|2000)` → labels "0 of 2,000 shots", "1 of 2,000 shots",
  "1,599 of 2,000 shots", "1,600 of 2,000 shots", …; `warn` false at 1,599 and true at 1,600, 1,999, 2,000; `full`
  false at 1,999 and true at 2,000.
- `archive-filters.test.ts`: empty strings and unknown values dropped; `device` only `camera` or `phone`; array values
  ignored; `archiveFilterHref({})` is `/shots`.
- `delete-shot-action.test.ts`: messages equal §5 per error code; foreign or unknown `shotId` returns the Not found
  message and deletes nothing; R2 failure returns the Failed, kept message and the row stays.

| Hook | Query |
|---|---|
| Archive heading | `getByRole('heading', { level: 1, name: 'My shots' })` |
| Filters | `getByRole('form', { name: 'Filter shots' })`; `getByRole('combobox', { name: 'Course' })`, `'Assignment'`, `'Device'`; `getByRole('button', { name: 'Apply filters' })` |
| Clear | `getByRole('link', { name: 'Clear filters' })` (only when filtered) |
| Grid | `getByRole('list', { name: 'Your shots' })`; thumbs `getByRole('link', { name: /, \d{1,2} \w+ \d{4}$/ })` |
| Count | text "3 shots", "1 of 3 shots" |
| No matches | text "No shots match these filters." |
| Empty archive | text "No shots yet. Post your first shot for a drill and it shows here."; `getByRole('link', { name: 'Post your first shot' })` href contains `?post` |
| Error | `getByRole('heading', { level: 1, name: "Couldn't load your shots" })`; `getByRole('button', { name: 'Try again' })` |
| Back | `getByRole('link', { name: 'Back to My shots' })` |
| Delete | `getByRole('button', { name: 'Delete shot' })` (lightbox, before the dialog opens) |
| Dialog | `getByRole('dialog', { name: 'Delete this shot?' })`; focused `getByRole('button', { name: 'Cancel' })`; confirm `within(dialog).getByRole('button', { name: 'Delete shot' })`; Escape closes it and the URL is unchanged |
| Pending | `within(dialog).getByRole('button', { name: 'Deleting…' })` disabled |
| Delete messages | `within(dialog).getByRole('alert')` text equals the §5 string |
| Me regions | `getByRole('region', { name: 'Privacy' })` contains "Always removed from every shot."; `getByRole('region', { name: 'Storage' })` contains "*n* of 2,000 shots" |
| Warning | text "You're close to the limit of 2,000 shots. Delete shots you no longer need to make room."; `getByRole('link', { name: 'Go to My shots' })` |
| Full | text "You've reached the limit of 2,000 shots. Delete shots to post new ones." |
| Sheet line | inside `getByRole('dialog', { name: 'Post shots' })`, the warning text; Post button not disabled at 2,000 |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Red delete.** The mockup shows Delete shot in red (`#b42318`). No danger token exists, so the default is `--fg`
   text with a `Trash2` icon, and the dialog's words carry the weight. Alternative: a new `--danger` token (light and
   dark values, AA-checked) in `tokens.css`.
2. **Back keeps filters?** Default: Back from an archive lightbox goes to unfiltered `/shots` (the browser Back button
   keeps filters). Keeping them needs `lightboxModel` to accept a validated `/shots?…` `from`; a small follow-up if
   wanted.
3. **Deleted confirmation.** After the redirect the archive shows no "Shot deleted." line (the contract redirects to
   plain `/shots`). Adding one needs a URL flag or flash; confirm it is not needed.
4. **"Privacy" heading.** The mockup's box is headed "Sharing", which arrives with PRD 6. Default: "Privacy" now, with
   the Location row; PRD 6 may rename it or add Sharing above.
   Resolved by E2: the heading is now "Sharing" ([E2 spec](E2-share-by-default.md)).
5. **`shotCount` failure.** The contract returns a number; this spec needs a failure value (for example `null`) so Me
   shows "Couldn't load your storage…" and the layout does not throw. Confirm with the implementer.
6. **Archive size.** All own Shots render in one page (≤ 2,000, lazy thumbs), per the contract ceiling; pagination
   later if a full archive feels slow on a phone.
