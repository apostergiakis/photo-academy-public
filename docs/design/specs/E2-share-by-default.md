# E2 Share by default (Me setting) — design spec

## 1. Subtask and sources

- Blueprint: [261016e_community.md, E2](../../planning/completed/261016e_community.md), "Share by default (Me
  setting)"; §1 Constraints ("Private by default"); §2 gate G8 (assignment destinations only); §4.2 Part A steps 5–7;
  §4.3 gaps J4, J5
- Mockup: [05-learn-home-me.html](../mockups/05-learn-home-me.html), "Laptop: Me": the two-column grid, the right
  box (Sharing `h2`, the switch row "Share assignment shots by default" with "Off: new shots stay private until you
  share them.", the Location row, Storage, Log out). "Phone: Learn home and Me" for the one-column stack.
- Specs extended, not restyled: [4.4-gear-picker.md](4.4-gear-picker.md) (section box, live regions, optimistic save,
  deferred grid), [4.5-appearance.md](4.5-appearance.md) (save pattern, contrast), [E1-share-toggle.md](E1-share-toggle.md)
  (switch visuals §2.3, sheet switch §2.4 and §3.3, Shared filter `?shared=1` §2.5), [L5-upload-sheet.md](L5-upload-sheet.md)
  (sheet rhythm), [L8-my-shots.md](L8-my-shots.md) (Me "Privacy and Storage" box, its open question 4)
- [PRD 06](../../prd/06-community.md) user story 2, acceptance "New shot defaults to private unless profile default
  is on"; ADR 0009; glossary: Shot, Shared, Everyone (on screen in lower case, "shots", as the mockup)
- Code read: `src/app/(app)/me/page.tsx`, `src/app/(app)/layout.tsx`, `identity/ui/{GearPicker,AppearancePicker}.tsx`,
  `shots/ui/{UploadSheet,ShareSwitch,StorageSection}.tsx`, `shots/domain/{upload-sheet-model,archive}.ts`
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- The Me switch is a real `<form>` posting to `updateShareByDefault` with a hidden `share_by_default` field holding
  the **next** value (`"true"` or `"false"`). It works without JavaScript. With JavaScript it follows the Gear and
  Appearance pattern: `useActionState` plus `useOptimistic`, revert on error or offline.
- The setting never touches existing or queued Shots. It only decides what the upload sheet switch shows before the
  learner touches it. The sheet's switch value is copied into each queue item at Post (DL-0035), so a later setting
  change cannot reach it.
- The server never derives `is_shared` from the setting (Blueprint security note). Nothing in this spec reads the
  setting outside the sheet's initial switch value.

## 2. Layout

### 2.1 Me page

DOM order equals visual order equals focus order at every width:

1. `h1` username (unchanged)
2. Gear section (4.4, unchanged)
3. Appearance section (4.5, unchanged)
4. **Sharing and Storage box** (L8's "Privacy and Storage" box, changed): `h2` "Sharing" → share switch row →
   shared count line → Location row → `h2` "Storage" → count, meter, warning (L8, unchanged)
5. Log out form (unchanged)

| | Phone 390 px | Tablet 768 px | Laptop 1440 px (from 1024 px) |
|---|---|---|---|
| Body | one column; every box max 560 px | one column; every box max 560 px | two columns: `grid-template-columns: repeat(2, minmax(0, 1fr))`, 24 px column gap, grid max 1144 px, `align-items: start` |
| Left column | n/a | n/a | Gear, then Appearance (16 px apart, as today) |
| Right column | n/a | n/a | Sharing and Storage box, then Log out (32 px below the box) |
| Boxes in the grid | n/a | n/a | fill their column (the 560 px cap is lifted inside the grid); the first box in each column has no top margin, so both tops align 24 px under the `h1` |

- The grid is two wrapper `div`s (left, right) inside one grid container. Below 1024 px the wrappers are plain
  blocks, so phone and tablet render exactly today's stack plus the Sharing rows.
- At 1024 px each column is about 360 px. Gear options (2 + 1, 4.4), the mode control and swatches (4.5) fit; nothing
  scrolls sideways. Check at 1024 px as well as 1440 px.
- Nothing else is added to the grid: no new boxes, no avatar, no "member since" line (4.4 §1, ADR 0018).

### 2.2 Sharing rows (inside the box)

| Row | Phone 390 px | Tablet 768 px and up |
|---|---|---|
| `h2` "Sharing" | Instrument Serif 20 px / 1.1, 8 px below (L8 `.heading`) | 24 px / 1.1, 12 px below |
| Switch row | flex, space-between, 12 px gap, 12 px vertical padding. Left: label "Share assignment shots by default" 14 px 500 `--fg`; subtitle under it 13 px / 1.45 `--muted`, max 56ch. Right: the switch, vertically centred on the label line | same |
| Live messages | 14 px / 1.5 under the switch row; take no space when empty (4.4) | same |
| Shared count line | 14 px `--fg`, tabular numbers; text, then a `--muted` middle dot (`aria-hidden`), then the link. Link: `--fg`, underlined, `inline-flex`, min height 44 px. 4 px above, wraps as whole words | same |
| Location row | L8 row, unchanged copy and style; 1 px `--line` rule above it | same |
| `h2` "Storage" and below | L8, unchanged | L8 |

**Switch** (matches E1 §2.3 value for value; identity cannot import the shots CSS module, so the rule is matched,
not shared): 44 × 44 px button; visible track 40 × 24 px, 999 px radius; 18 px knob. Off: 1.5 px `--muted` outline
track on `--bg`, `--muted` knob left. On: `--accent` track, `--bg` knob right. Pending: track border dashed. Disabled
(load error): `--line` track outline, `--line` knob, left.

### 2.3 Upload sheet

No layout change. The E1 switch row stays where it is (after the chips, before the helper line), with the same label
and subtitle. Only its starting value changes (§3.3).

## 3. States

### 3.1 Me share switch

Action result: `{ status: 'saved', on: boolean }` or `{ status: 'error' }` (malformed value, missing field, RLS no-op
and database failure all return it). `offline` is client only.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Off (default) | `share_by_default = false` (every account) | switch off; subtitle "Off: …" (§5) | turn on |
| On | `share_by_default = true` | switch on; subtitle "On: …" | turn off |
| Hover (pointer) | `@media (hover: hover)` | track border `--fg` | n/a |
| Focus-visible | keyboard | global 2 px `--accent` ring, 2 px offset, on the 44 px button | n/a |
| Saving | submitted, action pending | optimistic: knob and `aria-checked` flip at once, subtitle follows; `aria-disabled="true"`, repeat taps ignored; status "Saving…" | none |
| Saved | `{ status: 'saved', on }` | switch and subtitle match `on`; status "Saved. Sharing by default is on." or "… is off." | n/a |
| Save error | `{ status: 'error' }` | switch and subtitle revert to the last saved value; alert with 16 px `AlertCircle` | tap again |
| Offline | `navigator.onLine === false` at submit, or the request rejects | not sent (or reverted); offline alert; nothing queued | tap again when online |
| Load error | reading `share_by_default` fails | switch rendered off and native `disabled` (the next value is unknown, so a toggle could do the opposite of what the learner sees); neutral subtitle; load-error alert | reload the page |
| Without JavaScript | form POST | page re-renders with the new value and the Saved or error message | n/a |

No loading skeleton (server-rendered, one small row read, as 4.4). No empty state: Off is the starting state and its
subtitle says what happens.

### 3.2 Shared count line

Count of the learner's own Shots with `is_shared = true` (hidden ones included), so it equals what My shots shows
with `?shared=1`.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| None | count 0 | "No shots shared yet." No link (the filter would be empty) | none; the switch row above and the share badges teach sharing |
| One | count 1 | "1 shot shared · Show it" | Show it → `/shots?shared=1` |
| Many | count *n* ≥ 2 | "*n* shots shared · Show them" (`en-US` grouping) | Show them → `/shots?shared=1` |
| Count failed | count query fails (`null`) | "Couldn't count your shared shots. · Show shared shots" | Show shared shots → `/shots?shared=1` |
| Offline, no JS | navigation fails | 4.6 service worker offline page | n/a |

The count is read on page render. The switch never changes it (it does not touch existing Shots), so no live
update is needed. Badge actions elsewhere revalidate their own paths; Me is fresh on the next visit.

### 3.3 Upload sheet switch (changes E1 §3.3)

The sheet holds the learner's **choice** (`boolean | null`). `null` means untouched; the switch then shows the
default for the destination. Pure model in §7.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Open, setting off | `shareByDefault` false, choice untouched | switch off (as E1) | Post |
| Open, setting on, assignment | `shareByDefault` true, destination is an assignment or not chosen yet (every option is an assignment, G8) | switch on | Post |
| Setting unknown | the layout's read of the setting failed | switch off (private, ADR 0009) | Post |
| Learner flips it | change event | switch shows the choice; it holds across close and reopen until a successful Post | Post |
| After a successful Post | every tile saved | choice resets to untouched, so the switch shows the learner's default again (not hard off) | — |
| After a failed save | IndexedDB save failed | choice kept, so the retry posts what the learner saw (E1, unchanged) | Post again |
| Setting changed elsewhere, sheet untouched | Me save revalidates the layout; new prop | the untouched switch follows the new default on the next render | — |
| Setting changed elsewhere, sheet touched | same | the learner's choice stays; it wins until Post | — |
| Items already queued | any setting change | nothing changes: each item carries the `isShared` it was posted with | — |
| Offline | `navigator.onLine` false | as E1: the choice travels with the queued item | Post |

Posting rows still do not show the share choice (L5, E1). Once posted, the thumbnail badge shows it.

## 4. Interactions

- **Me switch tap, Enter or Space:** `<button type="submit" role="switch" aria-checked>` submits the form with the
  next value. Focus stays on the switch throughout; no focus move. The result is announced through the section's
  status or alert region.
- **Without JavaScript:** the browser POSTs; the server re-renders `/me` with the new value. Focus returns to the page
  start (browser default, as 4.4).
- **Offline check:** before submit, if `navigator.onLine === false`, do not send; show the offline alert. A rejected
  request shows the same alert (4.4 pattern, `unstable_rethrow` first).
- **Server action:** `updateShareByDefault(prev, formData)`: `instanceof FormData`, Zod accepts exactly `"true"` or
  `"false"` for `share_by_default`; anything else or a missing field writes nothing and returns `error`. Extra keys
  (`is_admin` included) are ignored: the update is exactly `{ share_by_default }` on the caller's row (owner ruling). `getUser()`, update the caller's row only, then `revalidatePath('/', 'layout')` so both `/me`
  and the `(app)` layout's `shareByDefault` prop refresh.
- **Undo:** tap again. There is no confirm: the setting changes nothing that already exists.
- **Show them:** a plain link; Back returns to Me.
- **Upload sheet:** unchanged keyboard path (E1: … → chips → share switch → Post). The native checkbox's `onChange`
  sets the choice; Post copies the shown value into each queue input (`queueInputs`, unchanged).
- **Motion:** knob slides 120 ms ease-out (`transform`), as E1; the global reduced-motion rule removes it. No spinner.

## 5. Copy

Me strings live in `SHARE_DEFAULT_COPY` in `src/domains/identity/domain/share-default.ts`; the count line in
`SHARING_COPY` / `sharedCountLine` in `src/domains/shots/domain/sharing.ts`. Key names are suggestions; the strings
are fixed.

| Key | Where | String |
|---|---|---|
| `heading` | box `h2` (replaces "Privacy") | Sharing |
| `label` | switch label and accessible name | Share assignment shots by default |
| `subtitleOff` | subtitle, off (mockup, plus J4) | Off: new shots stay private until you share them. Shots you already posted stay as they are. |
| `subtitleOn` | subtitle, on (J4) | On: Share to Everyone starts on when you post to an assignment. Shots you already posted stay as they are. |
| `subtitleUnknown` | subtitle, load error | Applies to new shots only. Shots you already posted stay as they are. |
| `saving` | status | Saving… |
| `savedOn` | status | Saved. Sharing by default is on. |
| `savedOff` | status | Saved. Sharing by default is off. |
| `saveError` | alert | Couldn't save your sharing setting. Try again. |
| `offline` | alert | You're offline, so your sharing setting wasn't saved. Try again when you're connected. |
| `loadError` | alert | Couldn't load your sharing setting. Reload the page to try again. |
| `sharedNone` | count line, 0 | No shots shared yet. |
| `sharedCount(n)` | count line, n ≥ 1 | 1 shot shared · *n* shots shared |
| `showOne` | link, n = 1 | Show it |
| `showMany` | link, n ≥ 2 | Show them |
| `countFailed` | count line, null | Couldn't count your shared shots. |
| `showShared` | link, null | Show shared shots |

Unchanged: the Location row ("Location", "Always removed from every shot.", "Removed"), Storage (L8), the sheet's
"Share to Everyone" label and subtitle (E1). No counts are invented: *n* is the learner's own real count.

## 6. Accessibility

- **Structure:** `<section aria-labelledby="me-sharing">` with `<h2 id="me-sharing">Sharing</h2>`, a region named
  "Sharing" (replaces L8's "Privacy" region). Storage stays its own region.
- **Switch:** `role="switch"`, `aria-checked` (`true`/`false`, never `mixed`), `aria-labelledby` the visible label,
  `aria-describedby` the subtitle. Name equals visible label (2.5.3). While saving `aria-disabled="true"` (focus
  stays); on load error native `disabled`.
- **Live regions:** inside the Sharing section, always in the DOM, empty when idle, after the switch row:
  `<p role="status" aria-atomic="true">` (Saving, Saved) and `<p role="alert" aria-atomic="true">` (save error,
  offline, load error). Only one has text at a time. The count line is not live.
- **Link name:** "Show it" / "Show them" is read in its sentence ("1 shot shared"), which meets 2.4.4 at AA, the same
  reasoning as 4.4's "Show all". The middle dot is `aria-hidden`.
- **Focus order (Me):** shell → Gear options → System → Light → Dark → Ink → Vermilion → Cobalt → share switch →
  Show it/them (when present) → Go to My shots (Storage warning, when present) → Log out. Same at every width: the
  laptop grid keeps DOM order (left column first).
- **Targets:** switch 44 × 44 px; count link ≥ 44 px high; Log out 44 px.
- **Not by colour alone:** knob position carries on/off; the subtitle names the state in words ("Off:" / "On:");
  pending adds a dashed track; errors are words plus `AlertCircle`; disabled is explained by the alert text.
- **Reduced motion:** global rule (§4).
- **Zoom:** at 320 CSS px the label wraps beside the switch, the count line wraps as whole words, no sideways scroll.

Contrast (tokens from `src/app/tokens.css`; values as 4.5 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (label, count line, link, messages) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (subtitle, dot) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--accent` track on `--bg` (on) | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |
| `--bg` knob on `--accent` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |
| `--muted` track and knob (off) | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | ≥ 5.1:1 | | | ≥ 6.6:1 | 3:1 |

The disabled track uses `--line` (1.3:1); disabled controls are exempt (1.4.11), and the alert says why.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75): `AlertCircle`. `LogOut`, `Info` unchanged.
- **New, identity:**
  - `domain/share-default.ts` (pure): `SHARE_DEFAULT_COPY`; `parseShareDefaultChoice(value: unknown): boolean | null`
    (`"true"` → true, `"false"` → false, anything else → null); `type ShareDefaultState = { status: 'idle' } |
    { status: 'saved'; on: boolean } | { status: 'error' }`; `shareDefaultSubtitle(on: boolean | null): string`
    (null → `subtitleUnknown`); `shareDefaultMessage(state, { pending, offline, loadError }): { status: string | null;
    alert: string | null }` (precedence as GearPicker: pending → offline → error → saved → load error).
  - `server/update-share-by-default.ts`: `updateShareByDefault` (§4). `server/current-share-by-default.ts`:
    `currentShareByDefault(): Promise<{ status: 'loaded'; on: boolean } | { status: 'error' }>`, `cache()`-wrapped so
    the layout and Me share one read; signed out returns `{ status: 'error' }`, no redirect (owner ruling). Both exported from `@/domains/identity`.
  - `ui/ShareDefaultSwitch.tsx` (client): props `saved: boolean | null`, `loadError`, `action`; renders the switch
    row, subtitle and both live regions. Its own CSS module matching E1 §2.3.
- **New, shots:**
  - `domain/sharing.ts` adds `sharedCountLine(n: number | null): { text: string; link: { label: string; href:
    string } | null }`; `href` is `archiveFilterHref({ shared: true })` (`/shots?shared=1`).
  - `server/archive.ts` adds `sharedShotCount(): Promise<number | null>` (head count, `is_shared = true`, owner filter
    on top of RLS), exported from `@/domains/shots`.
- **Changed, shots:**
  - `ui/StorageSection.tsx`: the "Privacy" section becomes "Sharing" and takes a `shareSwitch: ReactNode` slot plus
    `sharedCount: number | null`. Order: `h2` → slot → count line → Location row. The route composes the slot, so
    shots never imports identity (the E1 `FrameSlots` `badge` precedent).
  - `domain/upload-sheet-model.ts`:
    - `sheetShareDefault(shareByDefault: boolean, dest: Destination | null): boolean`: `shareByDefault` when `dest`
      is null or its `kind` is an assignment kind (`drill`, `checkpoint`, `capstone`); false for anything else, so a
      PRD 4/5 destination kind starts private until those PRDs decide (G8).
    - `sheetShareValue(choice: boolean | null, shareByDefault: boolean, dest: Destination | null): boolean`:
      `choice ?? sheetShareDefault(shareByDefault, dest)`.
    - `shareAfterPost(choice: boolean | null, failed: boolean): boolean | null`: `failed ? choice : null` (was
      `SHEET_SHARE_DEFAULT`).
    - `SHEET_SHARE_DEFAULT` (false) stays as the value when the setting is unknown.
  - `ui/UploadSheet.tsx`: new prop `shareByDefault: boolean` (default `SHEET_SHARE_DEFAULT`); state becomes
    `choice: boolean | null` (initial null); the checkbox shows `sheetShareValue(…)`; Post passes that shown value to
    `queueInputs`.
- **Changed, routes:** `(app)/layout.tsx` reads `currentShareByDefault()` in its existing `Promise.all` and passes
  `shareByDefault={r.status === 'loaded' && r.on}`. `me/page.tsx` adds `currentShareByDefault()` and
  `sharedShotCount()` to its `Promise.all`, renders the two grid wrappers and passes `<ShareDefaultSwitch>` into
  `StorageSection`.
- **Reused:** 4.4 live-region and offline pattern, E1 switch visuals, L8 box and row styles.

## 8. Bans respected

- Emoji icons: none; Lucide `AlertCircle` only.
- Kicker or eyebrow labels: none; the box starts with its `h2`.
- Breadcrumbs: none; Me is top level.
- Decorative monospace: none; the count uses Inter tabular numbers.
- Glass, backdrop blur, gradient text: none.
- Craft floor: no new card (the switch joins the existing box, as the mockup), no nested cards, no modal, no
  confirm for a reversible setting, no grey text under 4.5:1, no coloured side border, errors name the problem and
  the recovery, no hero metric (the count is a sentence, not a big number).

## 9. Test hooks

Query by role and accessible name. Scope `status` and `alert` to the Sharing region (Next's route announcer is also a
`role="alert"`). "Saving…" is transient; do not assert on it.

Unit (Node, no DOM):

| File | Pins |
|---|---|
| `tests/unit/identity/share-default.test.ts` | `parseShareDefaultChoice`: `"true"` → true, `"false"` → false; `"on"`, `""`, `"1"`, `true`, null, a File → null. `shareDefaultSubtitle(false/true/null)` equal §5. `shareDefaultMessage` precedence and every §5 message. `SHARE_DEFAULT_COPY` holds every §5 Me string verbatim |
| `tests/unit/identity/update-share-by-default.test.ts` | Supabase stubbed: on and off round-trip; non-FormData, non-boolean, missing field → `error`, no update call; an extra `is_admin` key is ignored and never written; update keyed on the session user; `revalidatePath('/', 'layout')` called |
| `tests/unit/shots/sharing.test.ts` (extended) | `sharedCountLine(0)` → `{ text: 'No shots shared yet.', link: null }`; `(1)` → `'1 shot shared'`, link `Show it`; `(1200)` → `'1,200 shots shared'`, link `Show them`; `(null)` → `countFailed`, link `Show shared shots`; every href `/shots?shared=1` |
| `tests/unit/shots/upload-sheet-model.test.ts` (extended) | `sheetShareDefault(true, drill/checkpoint/capstone/null)` → true; `(false, …)` → false. `sheetShareValue(null, true, drill)` → true; `(false, true, drill)` → false; `(true, false, drill)` → true. `shareAfterPost(true, false)` → null; `(true, true)` → true; `(null, true)` → null. Queue contract: `queueInputs(tiles, { …, isShared: sheetShareValue(null, true, drill) })` gives `isShared: true` on every input, and a later change of `shareByDefault` does not alter inputs already built |

Component and E2E (E6):

| Hook | Query |
|---|---|
| Sharing region | `getByRole('region', { name: 'Sharing' })`; it contains "Always removed from every shot." (replaces L8's `region 'Privacy'` hook) |
| Switch | in the region: `getByRole('switch', { name: 'Share assignment shots by default' })`, `aria-checked` `"false"` by default |
| Subtitle | the switch `toHaveAccessibleDescription(/Shots you already posted stay as they are\./)` in both states; starts "Off: new shots stay private" when off, "On: Share to Everyone starts on" when on |
| No-JS value | the form has a hidden `share_by_default` input equal to the opposite of `aria-checked` |
| Saved | region `getByRole('status')` text "Saved. Sharing by default is on." / "… is off." |
| Persisted | after reload the switch keeps `aria-checked` (390 px and 1440 px) |
| Save error, offline, load error | region `getByRole('alert')` text equals §5; switch reverts (or is disabled on load error) |
| Count line | region text "No shots shared yet." with no link; or `getByRole('link', { name: /^Show (it\|them\|shared shots)$/ })` with `href="/shots?shared=1"` |
| Show them | clicking it lands on `/shots?shared=1` with `getByRole('checkbox', { name: 'Shared only' })` checked (E1) |
| Sheet preselect | with the setting on, `within(getByRole('dialog', { name: 'Post shots' })).getByRole('switch', { name: 'Share to Everyone' })` is checked on open on an assignment page; with it off, not checked |
| Sheet reset | after a successful Post with the setting on and the switch turned off, the switch is checked again |
| Queued unchanged | queue an item offline with the switch off, turn the setting on, go online: the posted Shot shows the badge `Private. Share to Everyone` |
| Grid | at 1440 px the Gear and Sharing regions share a top edge (± 1 px) and Sharing is right of Gear; at 390 px and 768 px Sharing is below Appearance; no horizontal scroll at 1024 px |
| Keyboard path | from Cobalt, Tab reaches the share switch → Show them (when present) → Log out; Space toggles and saves |
| Targets | switch and count link bounding boxes ≥ 44 px high at 390 px |
| axe | no violations on `/me` in light Ink, dark Vermilion, dark Cobalt |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Subtitle wording (J4).** The mockup's off-state line is kept and extended with "Shots you already posted stay
   as they are."; the on-state line is new. The §4.2 demo script quotes a different on-state line ("Applies to new
   shots. Shots you already posted stay as they are."). Default: this spec's §5 copy (mockup first, names the switch
   the learner will see); the demo script line should be updated to match.
2. **"Show it" for one Shot.** The demo script says "1 shot shared · Show them". Default: "Show it" for one, "Show
   them" for more (grammatical). One-word change if the owner prefers the script.
3. **Zero shared: no link.** Default: "No shots shared yet." with no link, since the filter would be empty.
4. **"Privacy" heading becomes "Sharing".** Resolves L8 open question 4 as the mockup shows. L8's region hook
   `region 'Privacy'` changes to `region 'Sharing'`; `test-writer` updates any test that queries it.
5. **No hint in the sheet that the default came from Me.** When the switch starts on, the sheet does not say why.
   Default: none (the switch is visible and labelled, the subtitle names the audience). A line such as "On because of
   your Me setting." is a small follow-up if the demo shows confusion.
6. **Count includes hidden Shots.** It matches the My shots Shared filter (`is_shared` only). After E3 a hidden one
   shows its Hidden pill there.
