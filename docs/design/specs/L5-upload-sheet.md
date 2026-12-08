# L5 Upload sheet — design spec

## 1. Subtask and sources

- Blueprint: [261015b_learn.md §L5](../../planning/completed/261015b_learn.md), "Upload pipeline: EXIF, resize, offline
  queue, upload sheet"
- Mockups: [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html) "Phone: post shots" (title, picked
  strip with dashed add tile, "Posting to" field, technique chips, 48 px Post button, offline/location note), with the
  **Share to Everyone** row removed (PRD 6); [01-navigation.html](../mockups/01-navigation.html) option A (filled camera
  in the tab bar)
- [visual-direction.md](../visual-direction.md); [PRD 02](../../prd/02-learn.md) "Upload sheet with context
  pre-selected"; [design spec §6](../../superpowers/specs/2026-10-15-photo-academy-design.md) (upload flow)
- L5 architect contract §2 (`upload-sheet-model.ts`: `validatePick`, `destinationFromPath`, `techniqueChips`,
  `postLabel`, `canPost`, `UPLOAD_COPY`) and §3 (`?post` URL state, native `<dialog>` in the `(app)` layout, links as
  triggers, native `<select>` picker, chips on capstones only, no share toggle, no quota warning). Settled; not
  re-decided here.
- Precedents: [4.3-app-shell.md](4.3-app-shell.md) (camera, tab bar), [L2-learn-pages.md](L2-learn-pages.md) (frame
  slots, assignment page), [4.6-offline.md](4.6-offline.md)
- Extended by P4: reshoot mode (`?post&reshoot=<shotId>`) is in [P4-year-ago-reshoot.md](P4-year-ago-reshoot.md)
- Limits: `MAX_INPUT_BYTES` (20 MB), `MAX_SHOTS_PER_USER` (2,000) in `src/domains/shots/domain/limits.ts`
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

## 2. Layout

The sheet is one `<dialog>` (`showModal()`), open while the URL has `?post`. One DOM at every width; CSS moves it.

DOM order inside the dialog:

1. Header row: `h2` "Post *shots*" (Instrument Serif, "shots" italic) and the Close icon button
2. Stopped banner (only in a stopped state, §3)
3. **Compose**: picked strip (tiles + "Choose photos" tile), file error list, "Posting to" select, technique chips
   (capstones only), helper line, Post button, privacy note
4. **Posting** list: `h3` "Posting" and one row per queued or just-posted Shot (only when it has rows)

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Position | bottom sheet, full width, anchored to the bottom | bottom sheet, 560 px wide, centred horizontally | centred dialog, 520 px wide |
| Shape | top corners 20 px radius | top corners 20 px | 14 px radius all corners |
| Height | content, max `90dvh`; body scrolls inside | max `80dvh` | max `80dvh` |
| Padding | 16 px top, 18 px sides, `max(22px, env(safe-area-inset-bottom))` bottom | 24 px | 28 px |
| `h2` | 28 px / 1.1 | 30 px | 30 px |
| Picked tiles | 76 × 76 px, 8 px gap, one row, scrolls horizontally | same, wraps | same, wraps |
| Empty "Choose photos" tile | full width, 120 px high | full width, 140 px high | full width, 140 px high |
| Post button | full width, 48 px high | full width, 48 px | full width, 48 px |
| Posting rows | 56 px thumb, text, actions under the text | actions right of the text | same as tablet |

- Surface `--bg`, 1 px `--line` border (top edge only on phone and tablet), no shadow: in dark mode the border is what
  separates the sheet from the page. `::backdrop` scrim per Open question 1.
- No grab handle: the mockup's handle promises drag-to-dismiss, which is not built. Close button instead (§4).
- Vertical rhythm: 12 px `h2` to strip; 14 px strip to select; 10 px select to chips; 12 px to Post; 8 px Post to note;
  24 px note to "Posting".
- No horizontal page scroll from 320 px; long file names and titles wrap (`overflow-wrap: anywhere`).

The scroll body's natural content must contribute to the auto-height dialog's size while remaining
shrinkable within the viewport cap. U1 makes that basis explicit with `flex: 1 1 auto`; a padding-only
sheet with clipped controls fails the layout contract. See [U1](U1-iphone-upload-sheet.md) for the manual
checks. An isolated desktop Safari fixture retained short-content sizing and long-content scrolling;
the recorded iPhone failure did not reproduce there, and actual iPhone confirmation remains pending.

### Triggers (outside the sheet)

- **Tab bar camera** (phone, tablet): `<Link href="?post" scroll={false}>`, 48 px circle, `--accent` fill, `--bg`
  icon (mockup 01), replacing the dashed disabled button.
- **Sidebar "Post shots"** (laptop, decision of this spec): a link between the Primary list and the Me link, 44 px
  high, 1 px `--muted` border, 10 px radius, `Camera` 18 px + "Post shots". Without it, laptop users could only post
  from a frame slot.
- **Frame slot** (assignment page): the first empty large slot becomes a link `href="?post"`: same dashed frame, but
  `--fg` text "Add shot" under the `Camera` icon, and the border turns `--fg` on hover. Other empty slots stay
  non-interactive "Shot *n*". The line "Posting shots arrives in a later update." is removed.
- **Pending badge**: when this owner's queue has items, the camera and the sidebar link show a count badge (18 px
  circle, `--fg` fill, `--bg` 11 px 600 tabular number) on the top-right. The number carries the meaning, not the
  colour. No badge at 0.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Empty | sheet opens, nothing picked | full-width dashed "Choose photos" tile with `ImagePlus` and the size hint; select; helper "Choose photos to post."; Post disabled, label "Post shots" | Choose photos |
| Destination preselected | opened on `/learn/<course>/assignments/<stem>` | select shows that assignment | Choose photos |
| No destination | opened anywhere else | select shows "Choose an assignment" (empty value); helper "Choose where to post them." once photos are picked | choose assignment |
| No assignments | catalog has none | select disabled; helper "Nothing to post to yet. Assignments appear once a course is published." | Close |
| Preparing | files accepted by `validatePick`; EXIF read and resize run immediately, one at a time | a tile per file, `--line` fill, no image, visually hidden "Preparing"; helper "Preparing photos…"; Post disabled | wait |
| Picked | all accepted files prepared | tiles show the 400 px thumb, each with a Remove button; small dashed "+" tile after them; Post enabled, label `postLabel(n)` | Post *n* shots |
| Rejected at pick | non-image or empty MIME, or over 20 MB | no tile; a row in the error list under the strip: `AlertCircle` + file name + message | choose again |
| Couldn't open | `resizeImage` returns `unreadable` (typically HEIC outside Safari) | tile removed; error row "Couldn't open this photo. Choose a JPEG instead." | choose a JPEG |
| Couldn't prepare | `resizeImage` returns `encode_failed` | tile removed; error row "Couldn't prepare this photo. Try another one." | choose another |
| Capstone | destination kind `capstone` with covers | "Technique (optional)" chips; none selected by default | pick up to 5 |
| Posting, online | Post pressed | tiles leave compose (compose resets to Empty, destination kept); rows appear in Posting, "Waiting to upload" | none |
| Uploading | flush is signing, PUT-ing or confirming this item | row status "Uploading" | none |
| Waiting offline | `navigator.onLine` false | note switches to the offline note; rows "Waiting for a connection" | none |
| Backing off | transient failure, `nextAttemptAt` set | row "Trying again soon" | none |
| Posted | confirm 200 | row `Check` icon + "Posted"; row stays until the sheet closes | none |
| Failed | item state `failed` | row `AlertCircle` + "Couldn't post this shot."; Retry, Discard | Retry |
| Stopped, signed out | flush `stopped:unauthenticated` | banner: signed-out copy + link "Sign in" (`/login`); rows keep their state | Sign in |
| Stopped, quota | `stopped:quota` | banner: quota copy + link "Go to My shots" (`/shots`) | Go to My shots |
| Stopped, rate limited | `stopped:rate_limited` | banner: rate copy; rows "Waiting to upload" | none |
| Stopped, unavailable | `stopped:unavailable` | banner: unavailable copy + button "Try now" (runs flush) | Try now |
| Reopened with queue | sheet opens, `pending(store, owner)` non-empty | Empty compose plus the Posting list from the queue | as per row |

- Rows and badge show only the signed-in owner's items (shared device).
- The Posting list renders after the queue read resolves; there is no skeleton because the read is local and short.
- Private vs shared: every Shot posts private (no share toggle in L5); the sheet says nothing about sharing.
- Progress is per step, not a percentage: `fetch` gives no upload progress, and a step word is honest.

## 4. Interactions

- **Open:** any trigger link pushes `?post` (history entry). The dialog calls `showModal()`; the page behind is inert.
  Focus goes to the "Choose photos" input (`autoFocus`).
- **Close:** Close button, Escape (dialog `cancel` event, default prevented, same handler) and the backdrop click all
  call `router.replace(pathname)` (contract). Back on phone pops `?post`, and the sheet closes from the URL. Native
  `<dialog>` returns focus to the trigger.
- **Closing while posting is safe.** The component stays mounted in the layout; preparing and flushing continue. Posted
  rows clear on close; waiting and failed rows come back on reopen.
- **Choose photos:** a visually hidden `<input type="file" accept="image/*" multiple>` inside a `<label>` styled as the
  tile; Enter or Space opens the OS picker. Each pick adds to the current tiles and replaces the error list.
- **Remove** (on a tile): drops that photo before posting; focus moves to the next tile's Remove, else to Choose
  photos.
- **Posting to:** native `<select>`, one `<optgroup>` per course (course title), options "*Title* · *Kind*".
  Changing it re-derives the chips and clears chosen techniques.
- **Technique chips:** checkboxes styled as pills. With 5 chosen, the rest are disabled and the hint "Up to 5
  techniques." shows.
- **Post:** native `disabled` while `canPost` is false; the helper line under the select says why and is linked with
  `aria-describedby`. Pressing Post enqueues every prepared photo, then focus moves to the "Posting" `h3`
  (`tabIndex={-1}`).
- **Retry** sets the item back to waiting and starts a flush; focus stays on the row. **Discard** deletes the item, no
  confirm (the original stays on the device); focus moves to the next row's first action, else to the "Posting"
  heading, else to Choose photos.
- **Motion:** phone and tablet slide up 200 ms ease-out (`transform`); laptop fades in 160 ms. The global
  reduced-motion rule removes both. No other motion; no spinners.

## 5. Copy

These strings are `UPLOAD_COPY`. `*n*` is a number; singular for 1.

| Where | String |
|---|---|
| Sheet `h2` | Post *shots* |
| Close button name | Close |
| Choose tile, empty | Choose photos |
| Choose tile hint | Up to 20 MB each |
| Add tile name | Add more photos |
| Tile, preparing (hidden) | Preparing |
| Tile image alt | Photo *n* |
| Remove button name | Remove photo *n* |
| Error list name | Photos not added |
| Not an image | *file name*: not a photo. Choose an image file. |
| Too large | *file name*: over 20 MB. Choose a smaller photo. |
| Couldn't open | *file name*: couldn't open this photo. Choose a JPEG instead. |
| Couldn't prepare | *file name*: couldn't prepare this photo. Try another one. |
| Select label | Posting to |
| Select placeholder | Choose an assignment |
| Chips legend | Technique (optional) |
| Chip limit hint | Up to 5 techniques. |
| Helper, nothing picked | Choose photos to post. |
| Helper, no destination | Choose where to post them. |
| Helper, preparing | Preparing photos… |
| Helper, no assignments | Nothing to post to yet. Assignments appear once a course is published. |
| Post button (`postLabel`) | Post shots · Post 1 shot · Post *n* shots |
| Note, online | Location is removed before upload. |
| Note, offline | Posts when you're back online. Location is removed. |
| Posting `h3` | Posting |
| Row title | *Assignment title* |
| Row status | Waiting to upload · Waiting for a connection · Uploading · Trying again soon · Posted · Couldn't post this shot. |
| Row actions | Retry · Discard |
| Banner, signed out | You're signed out. Sign in and your shots will post. |
| Banner, quota | You've reached the limit of 2,000 shots. These stay here until you make room. |
| Banner, rate limited | You've posted a lot in the last hour. The rest will post in about 10 minutes. |
| Banner, unavailable | Uploads aren't working right now. We'll keep trying. |
| Banner actions | Sign in · Go to My shots · Try now |
| Live: added | 1 photo ready · *n* photos ready |
| Live: errors | 1 photo couldn't be added · *n* photos couldn't be added |
| Live: queued | 1 shot waiting to post · *n* shots waiting to post |
| Live: posted | Shot posted |
| Live: failed | A shot couldn't be posted |
| Camera / sidebar name | Post shots · Post shots, *n* waiting |
| Frame slot link | Add shot (visible) · Add shot 1 of *N* (name) |

- No error codes, no counts beyond the learner's own queue, no apology words. 2,000 is `MAX_SHOTS_PER_USER`, read
  from the constant, not typed into copy.

## 6. Accessibility

- **Dialog:** `<dialog aria-labelledby>` pointing at the `h2`; modal via `showModal()` (focus contained, page inert).
- **Focus order:** Close → banner action → Choose photos → each tile's Remove → Add more photos → Posting to → chips →
  Post → Posting rows (Retry, Discard per row). DOM order equals visual order at every width.
- **Names:** Close `aria-label="Close"` (`X` icon); Remove "Remove photo *n*"; Retry and Discard
  `aria-label="Retry shot *n*"` / `"Discard shot *n*"` (*n* = row position), containing the visible word (WCAG
  2.5.3); camera link "Post shots" or "Post shots, *n* waiting". All icons `aria-hidden="true"`.
- **Roles:** picked tiles `<ul aria-label="Picked photos">`; errors `<ul aria-label="Photos not added">`; chips
  `<fieldset>` + `<legend>`; Posting `<section aria-labelledby>` with an `<ol>`; banner `role="alert"` (it stops the
  queue and needs action).
- **Live region:** one `role="status"` (polite) per sheet for the "Live" strings in §5, one sentence per event, never
  per step. Row status text is not live (too chatty).
- **Targets:** Post 48 px high, full width; camera 48 px; Close, Remove, Retry, Discard, chips, select and banner
  actions 44 px minimum (Remove's hit area extends past its 28 px visual circle on the tile corner).
- **Visible focus:** global 2 px `--accent` ring, 2 px offset; the hidden file input shows its ring on the tile
  (`label:has(input:focus-visible)`).
- **Not by colour alone:** chosen chips add a `Check` icon; Posted and Failed carry an icon and words; errors are
  words with `AlertCircle`; disabled Post is a dashed `--muted` outline with no fill (4.3 camera precedent).
- **Reduced motion:** see §4. **Zoom:** at 400 % the sheet fills the viewport and scrolls inside; nothing clips.

Contrast (tokens from `src/app/tokens.css`):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--bg` text on `--accent` (Post, camera icon) | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 4.5:1 |
| `--fg` on `--bg` (title, errors, rows) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (hint, note, labels, disabled Post) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--fg` (chosen chip, badge) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` borders (chips, select, dashed tiles) | 5.3:1 | same | same | 6.7:1 | 3:1 |

`--line` (sheet border, preparing tile fill) is never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens; the
  backdrop is Open question 1.
- **Icons** (`lucide-react`, stroke 1.75): `Camera`, `ImagePlus`, `Plus`, `X`, `Check`, `AlertCircle`, `WifiOff`
  (offline note), `ShieldCheck` is not used; the online note has no icon.
- **Type:** `h2`, `h3` Instrument Serif; everything else Inter; Post 15 px 600; tabular numbers for counts.
- **New:** `src/domains/shots/ui/UploadSheet.tsx` (client; the only `ui/` export from `@/domains/shots`); a small
  client `PendingBadge` used by the tab bar and sidebar (wiring is the implementer's call).
- **Changed:** `nav.tsx` (camera link, sidebar link), `FrameSlots.tsx` and `AssignmentBrief.tsx` (`postHref`, first
  slot link, posting line removed).
- **Reused:** global focus ring and reduced-motion rule; 4.3 camera geometry; L2 dashed slot style.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none; "Posting to" is a form label, "Technique (optional)" a legend.
- Breadcrumbs: not in the sheet (it is an overlay on the page that has them).
- Decorative monospace, glass, backdrop blur, gradient text: none; the scrim is a flat colour with no blur.
- Craft floor: modal is justified (protected focus while picking and posting, URL-addressable); no spinner; no grey
  text under 4.5:1; no coloured side borders on error rows; errors name the problem and the recovery.

## 9. Test hooks

Unit (`tests/unit/shots/client/upload-sheet-model.test.ts`): `postLabel(0|1|3)` equals "Post shots" / "Post 1 shot" /
"Post 3 shots"; `validatePick` messages equal §5; `UPLOAD_COPY` contains every §5 string verbatim.

| Hook | Query |
|---|---|
| Camera (390, 768 px) | `getByRole('link', { name: /^Post shots/ })` inside `getByRole('navigation', { name: 'Primary' })` |
| Sidebar link (1440 px) | `getByRole('link', { name: /^Post shots/ })` |
| Sheet | `getByRole('dialog', { name: 'Post shots' })`; URL contains `?post` |
| Close | `getByRole('button', { name: 'Close' })`; after it, dialog count 0 and no `?post` |
| Choose photos | `getByLabel('Choose photos')` (file input); focused on open |
| Picked | `getByRole('list', { name: 'Picked photos' })`; `getByRole('button', { name: 'Remove photo 1' })` |
| Errors | `getByRole('list', { name: 'Photos not added' })` item text contains "not a photo" / "over 20 MB" / "couldn't open this photo" |
| Destination | `getByRole('combobox', { name: 'Posting to' })` has the assignment preselected on its page |
| Chips | `getByRole('group', { name: 'Technique (optional)' })` present only for a capstone; `getByRole('checkbox', { name: '<lesson title>' })` |
| Post | `getByRole('button', { name: /^Post (shots\|1 shot\|\d+ shots)$/ })`, 48 px high, disabled when empty |
| Note | text "Posts when you're back online. Location is removed." when offline |
| Posting | `getByRole('region', { name: 'Posting' })`; rows `listitem`; `getByRole('button', { name: 'Retry shot 1' })`, `'Discard shot 1'` |
| Live | `getByRole('status')` contains "3 shots waiting to post" after posting 3 |
| Banner | `getByRole('alert')` contains the §5 banner text; `getByRole('link', { name: 'Sign in' })` when signed out |
| Frame slot | `getByRole('link', { name: 'Add shot 1 of 3' })` on a 3-shot assignment; one per page; text "Posting shots arrives in a later update." absent |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Backdrop colour.** No token exists for a scrim, and `--fg`-based mixing would turn white in dark mode. Default:
   `::backdrop { background: rgb(0 0 0 / 0.4) }` in both schemes (mockup scrim is `rgba(17,17,17,.35)`), as one
   literal in the sheet CSS module. Alternative: a new `--scrim` token in `tokens.css`.
2. **Grab handle dropped.** The mockup's handle implies drag-to-dismiss, which L5 does not build. Default: Close
   button instead. Confirm, or ask for drag-to-dismiss as later polish.
3. **Prepare on pick, not on Post.** Photos are read and resized as soon as they are picked, so HEIC and size errors
   show before Post and tiles use the stripped thumb (no preview of the original file). Confirm.
4. **Laptop "Post shots" sidebar link** added (allowed by the contract). Confirm placement between Primary and Me.
5. **Quota banner recovery.** Points to My shots; deleting Shots arrives with L6. Until then the banner's link has no
   delete to offer. Acceptable at 2,000 Shots.
6. **Close uses `router.replace(pathname)`** (contract), so after open then Close, Back stays on the same page once.
   Not changed here; noted for the owner.
