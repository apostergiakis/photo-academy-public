# E1 Share toggle on own Shots — design spec

## 1. Subtask and sources

- Blueprint: [261016e_community.md, E1](../../planning/completed/261016e_community.md), "Share toggle on own Shots
  (nobody else can read yet)"; §1 Constraints; §4.2 Part A steps 1–6, Part D step 1, Part E step 5; §4.3 gaps J1,
  J2, J3, J5
- Mockup: [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html): frame-slot badges (Private with
  lock, Shared with globe, bottom-left pill), the lightbox "Share to Everyone" switch row (after Self-check, before
  "Also on", hairline above) and the upload sheet switch row (after the chips, before Post). Mockup 05 for context
  only (E2 owns Me → Sharing).
- Specs extended, not restyled: [L5-upload-sheet.md](L5-upload-sheet.md), [L6-wall-lightbox.md](L6-wall-lightbox.md),
  [L8-my-shots.md](L8-my-shots.md)
- [PRD 06](../../prd/06-community.md) user story 1; ADR 0009 (private by default); glossary: Shot, Shared, Wall,
  Everyone (E3 adds the glossary row)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- Every share control is a real `<form>` posting to `setShotShared` with hidden `shotId` and `shared` (the next
  value, `"true"` or `"false"`). It works without JavaScript; with JavaScript it runs through `useActionState`
  (precedent: `learning/ui/BookmarkButton.tsx`).
- No optimistic flip. The control shows the server's answer, so its name never lies.
- E1 is honest about the end state: the copy says friends see shared Shots on Everyone, which arrives in E3
  (accepted by the Blueprint). E1 designs nothing from E2 or E3.

## 2. Layout

Mobile-first; shell, walls and lightbox inherit L6 and L8. Nothing else on those screens moves.

### 2.1 Share badge (own thumbnails)

Shown on every own thumbnail on: assignment frame slots (filled), the assignment "More shots" grid, the lesson
"Your shots" wall, and the My shots archive. Not on the Up next mini slots or the course outline.

Markup per thumbnail: the `li` (or filled slot) holds the existing thumbnail link, then the badge `<form>` as a
**sibling**, never inside the `<a>`. The `li` is `position: relative`; the form is absolutely positioned over the
thumb's bottom-left corner.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Hit area (the `button`) | min 44 × 44 px, anchored `left: 0; bottom: 0` of the thumb | same | same |
| Visible pill (inner span) | 24 px high, 6 px from the left and bottom edges, padding 0 8 px, 999 px radius | same | same |
| Pill content | 14 px icon + 12 px 500 word, 4 px gap | same | same |
| Pill surface | solid `--bg` fill, 1 px `--line` border, `--fg` text (mockup's 92 % white, made opaque) | same | same |

- Frame slots on phone are about 110 × 73 px; the hit area takes the bottom-left 44 px band of the pill's width, the
  rest of the thumb still opens the lightbox.
- The pill never covers more than the bottom-left corner; no fill behind the rest of the image.

### 2.2 Share toast (walls and archive)

One small status bar, fixed to the viewport, used after a badge action.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Position | `left: 16px; right: 16px; bottom: calc(64px + env(safe-area-inset-bottom) + 12px)` (above the tab bar) | same, `max-width: 420px`, centred | `right: 24px; bottom: 24px; width: min(420px, 100% - 48px)` (clear of the sidebar's Up next card) |
| Surface | `--fg` fill, `--bg` text, 10 px radius, padding 12 × 14 px, no shadow | same | same |
| Content | 16 px icon, 14 px / 1.4 text, then a 44 × 44 px Dismiss icon button (`X`) at the end | same | same |

### 2.3 Lightbox share row (own Shot)

Inserted in the details column after Self-check (or after EXIF when there is no Self-check), before "Also on", as
in mockup 02. Delete shot (L8) stays last.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Row | 1 px `--line` rule above, 12 px top padding, 20 px above the rule | same | same, in the 320 px right column |
| Label line | "Share to Everyone" 15 px 500 `--fg` left; switch right, vertically centred on the label | same | same |
| Switch | 44 × 44 px button; visible track 40 × 24 px, 999 px radius; 18 px knob | same | same |
| Help text | 13 px / 1.45 `--muted`, under the label, full row width, max 56ch | same | same |
| Hidden line | 13 px `--fg` with 16 px `EyeOff`, 6 px under the help text | same | same |
| Result line | 13 px `--fg`, 8 px under the help text (inline, not floating: nothing covers the photo) | same | same |

Switch visuals: off is a 1.5 px `--muted` outline track on `--bg` with a `--muted` knob on the left; on is an
`--accent` track with a `--bg` knob on the right. The knob position carries the state, not only the colour.

### 2.4 Upload sheet switch row

Inside Compose, after the technique chips (or after "Posting to" when there are none), before the helper line. L5
rhythm otherwise unchanged; the L8 quota line stays directly above Post.

- 1 px `--line` rule above, 12 px vertical padding, 12 px above the rule.
- Label "Share to Everyone" 14 px 500 left, switch right (same visuals and 44 px hit area as 2.3).
- Subtitle 13 px / 1.45 `--muted` under the label.
- Same at every width (the sheet is 520–560 px wide from 768 px up).

### 2.5 My shots: Shared filter

A fourth field in L8's GET filter form, after Device: a native checkbox `name="shared" value="1"` with the label
"Shared only".

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Field | own row after Device, 44 px high, checkbox 20 px, label 14 px 500 `--fg`, 10 px gap | in the wrapping row, `flex: 0 0 auto`, 44 px high, aligned to the selects' bottom edge | in the one row after the Device select, before Apply filters |

### 2.6 Delete confirm (L8)

No layout change. For a shared Shot the dialog body gains one sentence (§5).

## 3. States

### 3.1 Share badge

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Private | `is_shared = false` | pill: `Lock` + "Private" | tap to share |
| Shared | `is_shared = true`, `is_hidden = false` | pill: `Globe` + "Shared" | tap to make private |
| Hidden | `is_hidden = true` | static pill (not a button): `EyeOff` + "Hidden"; not interactive in E1 | open the Shot |
| Pending | form submitted, action running | pill text and icon `--muted`, border 1 px dashed `--muted`; button `aria-disabled="true"`, further taps ignored; label unchanged | wait |
| Done, shared | action `ok`, now shared | pill becomes Shared; toast "Shared…" (§5) | Dismiss |
| Done, private | action `ok`, now private | pill becomes Private; toast "Removed from Everyone…" | Dismiss |
| Not found | `not_found` (also a Zod failure, as L8 reads `invalid`) | pill unchanged; error toast with `AlertCircle` | Dismiss, reload |
| Signed out | `unauthenticated` | pill unchanged; error toast + link "Sign in" (`/login`) | Sign in |
| Server error | `server_error` | pill unchanged; error toast | tap the badge again |
| Offline | `navigator.onLine` false on submit, or the call rejects | not submitted; pill unchanged; error toast | tap again when online |
| No JS | JavaScript off | the form posts, the page re-renders with the new pill and the toast from the action state; Dismiss does nothing, the toast goes on the next navigation | none |

Only one toast at a time: a new submit of any share form on the page clears the previous toast (for example a
`submit` listener on `document` filtered to share forms; implementer's call). A toast stays until Dismiss, the next
share action or navigation. No timer: the unshare line carries a privacy fact and must not vanish before it is read
(WCAG 2.2.1).

Loading: no new skeleton. Badges render with the thumbs; L6 and L8 skeletons are unchanged (no pill bars).

### 3.2 Lightbox share row

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Off | own Shot, `is_shared = false` | switch off, help text | turn on |
| On | `is_shared = true`, not hidden | switch on, help text | turn off |
| Hidden | `is_hidden = true` | switch on and native `disabled` (`--muted` track, `--bg` knob); help text; hidden line. E3 replaces this with its J7 copy | none (Delete shot still works) |
| Pending | submitted | switch `aria-disabled="true"`, knob stays put, track dashed | wait |
| Done | `ok` | switch moves; result line with the shared or unshared copy | none |
| Error states | `not_found`, `unauthenticated`, `server_error`, offline | switch unchanged; result line with the error copy (+ "Sign in" link when signed out) | as 3.1 |
| Other user's Shot | n/a in E1 | the lightbox 404s (L6); no switch is ever rendered for a Shot the viewer does not own | — |

The toast copy on the lightbox uses the assignment variant when Back points to an assignment wall, else the general
variant (§5).

### 3.3 Upload sheet switch

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default | sheet opens | switch off, subtitle | Post |
| On | learner turns it on | switch on; every Shot in this Post is queued with `isShared: true` | Post |
| After Post | Post pressed | compose resets (L5); the switch resets to off | — |
| Offline | `navigator.onLine` false | switch works as normal; the choice travels with the queued item (DL-0035) | Post |
| Queued before E1 | item in IndexedDB without `isShared` | posts private; no UI change | — |

Posting rows do not show the share choice (L5 rows unchanged). Once posted, the thumbnail badge shows it.

### 3.4 My shots Shared filter

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Off | no `shared` in the URL | checkbox clear; L8 behaviour | — |
| On | `shared=1` | checkbox ticked; count "*m* of *n* shots"; Clear filters link; only shared Shots | open a Shot |
| None shared | `shared=1` is the only filter, 0 results | form stays; the "None shared" line (§5) and link "Clear filters" | Clear filters |
| No matches | `shared=1` with other filters, 0 results | L8 "No shots match these filters." | Clear filters |
| Bad value | `shared` anything but `1` | dropped by `parseArchiveFilters`; as Off | — |

### 3.5 Delete confirm

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Private Shot | `is_shared = false` | L8 body unchanged | as L8 |
| Shared Shot | `is_shared = true` | L8 body with "It will also leave Everyone." after the first sentence | as L8 |

## 4. Interactions

- **Badge tap / Enter / Space:** submits the badge form. Focus stays on the badge button; after the action its name
  changes to the new state. The toast's polite live region announces the result. No focus move to the toast.
- **Thumb vs badge:** a tap inside the 44 px badge area hits only the button (sibling stacked above the link); a tap
  anywhere else opens the lightbox as before. Hover: the pill border turns `--fg`; the cursor is the pointer.
- **Dismiss:** closes the toast; focus is not moved (it stays where it was, normally the badge).
- **Lightbox switch:** a `<button type="submit" role="switch" aria-checked>` inside the form. Tap, Enter or Space
  submits. Focus stays on the switch. The result line under the help text is the J2 "toast" for this screen.
- **Lightbox Escape:** unchanged (L6 `EscapeTo`, Back).
- **Sheet switch:** a native `<input type="checkbox" role="switch">` inside a `<label>`; Space toggles. It is local
  state read at Post time; it never submits on its own.
- **Shared filter:** part of the GET form; nothing applies until Apply filters (L8, WCAG 3.2.2). `archiveFilterHref`
  writes `shared=1` when set. Back from an archive lightbox still goes to plain `/shots` (L8).
- **No undo control:** the badge is its own undo (one tap back). Sharing is never automatic.
- **Motion:** knob slides 120 ms ease-out (`transform`); toast fades in 160 ms (`opacity`). The global
  reduced-motion rule removes both. No spinners.

## 5. Copy

All strings live in `SHARING_COPY` in `src/domains/shots/domain/sharing.ts`, except the archive and delete lines,
which join L8's `ARCHIVE_COPY` / `DELETE_COPY` in `archive.ts` (the implementer may import them from `sharing.ts`
instead; the strings are fixed). The key names are suggestions.

| Key | Where | String |
|---|---|---|
| `switchLabel` | sheet and lightbox switch label | Share to Everyone |
| `sheetSubtitle` | sheet switch subtitle (J1) | Friends with a Photo Academy account can see it. Location is always removed. |
| `lightboxHelp` | lightbox help text (J3) | Friends see the photo and its camera settings (aperture, shutter, ISO, focal length). Never your location. |
| `hiddenLine` | lightbox, hidden Shot | Hidden from Everyone while a report is reviewed. |
| `badgePrivate` | pill word | Private |
| `badgeShared` | pill word | Shared |
| `badgeHidden` | pill word | Hidden |
| `namePrivate` | badge button name | Private. Share to Everyone |
| `nameShared` | badge button name | Shared. Make private |
| `nameHidden` | hidden pill, visually hidden text after "Hidden" | Hidden from Everyone while a report is reviewed |
| `sharedAssignment` | toast after share, assignment wall and its lightbox (J2) | Shared. Friends see it on this assignment's Everyone tab. |
| `sharedOther` | toast after share, lesson wall, My shots and their lightbox | Shared. Friends see it on its assignment's Everyone tab. |
| `unshared` | toast after unshare, every context (J2, G9) | Removed from Everyone. Anyone who has it open right now may still see it for up to an hour. |
| `dismiss` | toast close button name | Dismiss |
| `notFound` | error | This shot couldn't be found. It may have been deleted. |
| `signedOut` | error | You're signed out. Sign in and try again. |
| `signIn` | link after `signedOut` | Sign in |
| `serverError` | error | Couldn't change sharing. Try again. |
| `offline` | error (same text as L8) | You're offline. Try again when you're back online. |
| `filterLabel` | My shots checkbox (J5) | Shared only |
| `noneShared` | My shots, Shared filter alone, 0 results | None of your shots are shared yet. Tap Private on a shot to share it to Everyone. |
| `deleteShared` | delete dialog, shared Shot, inserted after "It leaves My shots and every wall." | It will also leave Everyone. |

Shared-Shot delete body, in full: "It leaves My shots and every wall. It will also leave Everyone. Completed
assignments stay completed. This can't be undone."

No counts, no names, no error codes, no apology words.

## 6. Accessibility

- **Badge:** `<button type="submit">` whose accessible name is the full `name*` string (via `aria-label`); the visible
  word starts the name (WCAG 2.5.3). No `aria-pressed`: the name carries the state and the action. Icons
  `aria-hidden="true"`. The hidden pill is a plain `<span>` with visible "Hidden" plus `nameHidden` as visually
  hidden text.
- **Toast:** a `role="status"` (polite, `aria-atomic="true"`) element that exists in the DOM before it has text, so the
  change is announced. Errors use the same region (they are recoverable, not urgent). Dismiss is
  `aria-label="Dismiss"`.
- **Lightbox switch:** `role="switch"`, `aria-checked`, `aria-labelledby` the visible label, `aria-describedby` the help
  text (and the hidden line when shown). The result line is a `role="status"` region under it.
- **Sheet switch:** native checkbox with `role="switch"`, labelled by its `<label>`, `aria-describedby` the subtitle.
- **Archive checkbox:** native checkbox with `<label for>`.
- **Focus order:**
  - Assignment page: L6 order, with each filled slot's badge right after its slot link; extras the same.
  - Lesson wall and archive: each thumb link, then its badge, in grid order. The toast's Dismiss is last in the
    DOM of the page body; reach it with Tab after the grid, or it is ignorable.
  - Lightbox: Back → … → Self-check → share switch → result link (Sign in, when shown) → Also on → Delete shot.
  - Sheet: … → chips → share switch → Post.
  - Archive form: Course → Assignment → Device → Shared only → Apply filters → Clear filters.
- **Visible focus:** global 2 px `--accent` ring, 2 px offset. On the badge the ring is drawn on the pill as
  `box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--accent)`, so it reads on any photo.
- **Targets:** badge button, switches, Dismiss and the Shared only row are 44 × 44 px minimum at every width.
- **Not by colour alone:** badge has icon shape and word; the switch has knob position; pending has a dashed border
  and the unchanged name; errors are words with `AlertCircle`; disabled hidden switch has the hidden line in words.
- **Reduced motion:** §4.

Contrast (tokens from `src/app/tokens.css`):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (pill, labels, hidden line, result) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (help, subtitle, pending pill) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--fg` (toast) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--accent` track vs `--bg` (switch on) | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |
| `--bg` knob on `--accent` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |
| `--muted` track outline and knob (switch off) | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on its `--bg` gap | ≥ 5.1:1 | | | ≥ 6.6:1 | 3:1 |

The pill is opaque `--bg`, so its text contrast never depends on the photo.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75): `Lock`, `Globe`, `EyeOff`, `AlertCircle`, `X`.
- **New** (`src/domains/shots/`):
  - `domain/sharing.ts`: `SHARING_COPY`, the badge view (word, name, icon, next value) from `is_shared` / `is_hidden`,
    and the message for an action result and context (`assignment` or `other`).
  - `ui/ShareBadge.tsx` (client): the badge form, pending and toast.
  - `ui/ShareSwitch.tsx` (client): the lightbox row. The sheet uses the same visual switch class around its
    checkbox; one CSS rule, not a second component.
- **Changed:** `ThumbGrid` (optional `share` per item renders `ShareBadge` after the link), `learning/ui/FrameSlots`
  (filled slot accepts an optional `badge: ReactNode`; the route composes it, so learning never imports shots),
  `Lightbox` (renders `ShareSwitch`), `UploadSheet` (switch row), `ArchiveView` (checkbox, `noneShared` line),
  `DeleteShot` (body sentence for a shared Shot), `archive.ts` (`shared` in `ArchiveFilters`,
  `parseArchiveFilters`, `archiveFilterHref`).
- **Reused:** the `BookmarkButton` form and offline pattern, `.srOnly`, L8 field and checkbox sizing, the L5 sheet
  rhythm.

## 8. Bans respected

- Emoji icons: none; Lucide `Lock`, `Globe`, `EyeOff`, `AlertCircle`, `X`.
- Kicker or eyebrow labels: none; the pill is a state control on the image, not a label above a heading.
- Breadcrumbs: unchanged; no new wayfinding.
- Decorative monospace: none.
- Glass, backdrop blur, gradient text: none; the mockup's translucent pill is made opaque `--bg`.
- Craft floor: no modal added; no spinner; no coloured side border on the toast; no card around thumbs; errors name
  the problem and the recovery; the toast has no shadow.

## 9. Test hooks

Unit (`tests/unit/shots/sharing.test.ts`): the badge view for private, shared and hidden gives the §5 word and
name; the message for each result (`ok` shared or unshared in both contexts, `not_found`, `unauthenticated`,
`server_error`, offline) equals §5; `SHARING_COPY` holds every §5 string verbatim. `archive.test.ts`: `shared=1` kept,
other values dropped, `archiveFilterHref({ shared: true })` is `/shots?shared=1`.

| Hook | Query |
|---|---|
| Badge, private | `getByRole('button', { name: 'Private. Share to Everyone' })` |
| Badge, shared | `getByRole('button', { name: 'Shared. Make private' })` |
| Badge not in link | the badge button has no `link` ancestor (`closest('a') === null`) |
| Hidden pill | text "Hidden"; no button named `/^Hidden/` |
| Toast | `getByRole('status')` text equals a §5 toast or error string; `getByRole('button', { name: 'Dismiss' })` |
| Signed out | `getByRole('link', { name: 'Sign in' })` next to the `signedOut` text |
| Lightbox switch | `getByRole('switch', { name: 'Share to Everyone' })` with `aria-checked` `"false"` / `"true"`; its description contains "Never your location." |
| Lightbox hidden | the switch is disabled; text "Hidden from Everyone while a report is reviewed." |
| Sheet switch | `within(getByRole('dialog', { name: 'Post shots' })).getByRole('switch', { name: 'Share to Everyone' })` not checked on open; description contains "Location is always removed." |
| Shared filter | `within(getByRole('form', { name: 'Filter shots' })).getByRole('checkbox', { name: 'Shared only' })`; checked when the URL has `shared=1` |
| None shared | text "None of your shots are shared yet. Tap Private on a shot to share it to Everyone." |
| Delete, shared | `getByRole('dialog', { name: 'Delete this shot?' })` description contains "It will also leave Everyone." (absent for a private Shot) |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **What viewers see (J3).** The help text lists aperture, shutter, ISO and focal length, as the Blueprint words it.
   E3 will also show the lens, device type and date to viewers. Default: Blueprint copy. Alternative, more
   complete: "Friends see the photo, the date and its camera settings (aperture, shutter, ISO, focal length, lens).
   Never your location." Product intent: owner to confirm.
2. **Hidden Shot, owner unshare.** E1 disables the lightbox switch and makes the badge static for a hidden Shot, as
   asked. The server action still lets the owner set `is_shared = false` (RLS allows it). E3 should decide whether
   "keep it private" (J7) means the owner may unshare while hidden.
3. **Copy before E3.** Toasts name an Everyone tab that does not exist until E3. Accepted by the Blueprint; noted so
   the verifier does not flag it.
4. **Sheet reset.** After Post the switch resets to off. E2 changes the reset value to the profile default for
   assignment destinations.
5. **Lesson-wall and archive toast.** "on its assignment's Everyone tab" is singular; a Shot on two assignments
   shows on both tabs. Accepted as close enough for a toast.
