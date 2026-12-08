# S7 Offline deck pack and offline spins — design spec

## 1. Subtask and sources

- Blueprint: [261016d_spin.md, S7](../../planning/completed/261016d_spin.md), "Offline deck pack and offline spins";
  learner journey §3 rows 15 and 16; owner gate G3 = (A)
- S7 contract and the architect's "Rulings after the thinking check" (orchestrator notes, 2026-10-17). The rulings win
  over the draft: queued spins become upload-sheet destinations through `withQueuedSpins` (ruling 1); the cold
  `/offline` page has no upload sheet (ruling 2); `?post` opens offline (ruling 3); upload items linked to a queued
  spin are skipped, and fail with `spin_pending` after 3 answers (ruling 9); logging out clears the deck cache
  (ruling 7)
- Built from [S4-spin-wheel.md](S4-spin-wheel.md) (wheel, controls, copy, test hooks), not restyled. Also extended:
  [4.6-offline.md](4.6-offline.md) (offline page frame), [L5-upload-sheet.md](L5-upload-sheet.md) (sheet rows),
  [S5-spin-shots.md](S5-spin-shots.md) (spin destinations, `spin_pending`)
- Mockups: [03-spin-board.html](../mockups/03-spin-board.html) "Phone: Spin" and "Laptop: Spin" for the wheel. No
  mockup exists for the offline page; it follows 4.6 (the `/login` frame) and S4.
- [visual-direction.md](../visual-direction.md) "Spin"; [PRD 04](../../prd/04-spin.md); glossary: Spin, Deck, Prompt,
  Twist, Shot
- Current code read: `src/app/offline/page.tsx`, `challenges/ui/SpinView.tsx`, `challenges/domain/spin-model.ts`,
  `shots/ui/UploadSheet.tsx`, `shots/domain/upload-sheet-model.ts`, `src/app/(app)/me/page.tsx`
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- One spinner. `/offline` hosts `SpinView` in an **offline mode** (a prop, for example `mode="offline"`): no lesson
  link, no Recent spins, no active spin card, no golden hour. Everything else (reels, twist, deck picker, timer, Spin,
  Shoot this) is the S4 UI.
- "Offline" on a page means: `navigator.onLine` is false at Shoot this, or the `fetch` to `/api/spins` throws. Both
  now **queue** the spin. S4's offline alert ("You're offline, so this spin wasn't saved…") is retired.
- A 5xx, 429, 400, 401 or 403 answer on warm `/spin` keeps the S4 alerts. Only a missing connection queues.
- Queuing never navigates. `/spin/<id>` is not cached and would fail offline.
- The deck text on `/offline` is the plain `text` of each Prompt (no gear profile is read; `phoneText` is not used).

## 2. Layout

Mobile-first. Nothing changes on warm `/spin`, the upload sheet or `/me` except the strings and states in §3 and §5.

### `/offline`

DOM order = visual order = focus order:

1. `<header>`: wordmark "Photo Academy" (4.6, unchanged)
2. `<main>`:
   1. `h1` "You're offline" (4.6, unchanged)
   2. Lead "This page needs a connection. Check your signal, then try again." (4.6, unchanged)
   3. **Try again** (4.6, unchanged)
   4. **Spinner section** `<section aria-labelledby>`, rendered only after hydration (§3 "No script"):
      1. `h2` "Spin a *challenge*" ("challenge" in italic, as the S4 `h1`)
      2. Section lead (one of two strings, §5)
      3. `SpinView` in offline mode: prompt reel, twist reel when on, controls row (Add a twist, Change decks), deck
         picker when open, timer chips, action row, then one message slot (block reason, queued confirmation or alert)

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Page frame | 4.6 phone values | 4.6 tablet values | 4.6 laptop values |
| Column | full width | **max 640 px, centred** (was 26 rem; one axis for the message and the spinner) | same as tablet |
| `h1`, lead, Try again | 4.6 (Try again full width, 48 px) | 4.6 (Try again fits its label, min 10 rem) | same as tablet |
| Spinner section | 40 px below Try again | 56 px below | 56 px below |
| `h2` | Instrument Serif 28 px / 1.1, `--fg` | 32 px | 32 px |
| Section lead | 15 px / 1.6 `--muted`, 8 px under `h2` | 16 px | 16 px |
| Reels | S4 phone (stacked, 150 px and 110 px min height) | S4 tablet (side by side, 180 px) | S4 tablet values; the column is 640 px, not the laptop main area |
| Controls, picker, timer | S4 phone | S4 tablet (picker in 2 columns) | S4 tablet |
| Action row | S4 phone (icon-only Spin again 48 × 48, Shoot this fills) | S4 tablet | S4 laptop rule: timer and actions share a row and wrap to a second row when 640 px is not enough (S4 already allows the wrap) |
| Message slot | S4 alert / reason position, 12 px under the action row | same | same |

- No sidebar, no tab bar, no breadcrumbs: `/offline` stays outside the `(app)` shell (4.6).
- Phone is not a squeezed laptop: on phone Try again and Spin are both full-width thumb buttons, Try again first
  because it is the page's message; the reel starts within the first screen at 390 × 844.
- No horizontal scroll at 320 px. The reels grow with their text (S4).

### Warm `/spin`

S4 layout, unchanged. The queued confirmation uses the S4 message slot under the action row (where alerts show).

### Upload sheet

L5 / S5 layout, unchanged. Only option text and row status strings change (§5).

### `/me`

No visible change (§4 Log out).

## 3. States

### `/offline` — page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Offline fallback | a navigation fails offline; the service worker serves the cached `/offline` | 4.6 message, then the spinner section | Spin (Try again for the page asked for) |
| Direct visit online | `GET /offline` with a network | same page; Shoot this still queues (the spin syncs the next time the app opens online) | Try again |
| No script | the page's scripts are not in the cache, or JS is off | the 4.6 page only; no spinner section and no broken buttons | Try again |
| Hydrating | first paint before hydration | the 4.6 page; the section appears once hydrated (scripts come from the cache, so this is near instant). No skeleton: a skeleton would never resolve in the No script case | Try again |
| Own decks cached | `readOwnDecks(store, lastOwner())` returns ≥ 1 deck | section lead "Spin a deck, then go shoot it."; own decks listed in the picker's "Prompt decks" after the built-ins, same row shape (title; summary when the deck has one) | Spin |
| No own decks | no last owner, or nothing cached for them | section lead "Spin a built-in deck, then go shoot it. Your own decks appear when you're online." | Spin |
| Unstyled | HTML cached, CSS not | 4.6 unstyled rule (no section without scripts) | Try again |

The page reads no session. The last owner and own decks come from IndexedDB on the device, after hydration. Until S6
lands the deck cache is always empty, so the "No own decks" state is the one learners see.

### Spinner — offline mode and warm `/spin` (`spin-model.ts`)

All S4 spinner states hold (idle, no decks, twist states, spinning, landed, nothing left, saving). Changes and
additions:

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Queued | Shoot this while offline (`navigator.onLine` false or `fetch` throws), `enqueueSpin` succeeded | the landed reels stay; Shoot this reads "Saved" with `Check` icon, `aria-disabled`; under the action row a status line with `Check` (`aria-hidden`): "Saved on this phone. Syncs when you're back online." No navigation | Spin again (or go shoot) |
| No owner (offline mode only) | Shoot this on `/offline` and `lastOwner()` is null | alert "Sign in once while online to save spins on this phone. You can still go shoot this one."; nothing queued; Shoot this `aria-disabled` until the next landing | Spin again |
| Store failed | `enqueueSpin` rejects (IndexedDB unavailable or full) | alert "Couldn't save this spin on this phone. Free up some space, then tap Shoot this again." | Shoot this (same id) |
| Invalid | the body fails `spinBodySchema` before queuing | S4 invalid alert | Spin again |
| Saving (warm, online) | Shoot this with a network | S4 saving | wait |
| Saved (warm, online) | 200 | S4: navigate to `/spin/<id>` | none |
| Other answers (warm) | 400, 401, 403, 429, 5xx | S4 alerts, unchanged | as S4 |

- Spin again after Queued: a new draw, new id; the confirmation clears; the queued spin stays queued.
- In offline mode the "Signed out" alert (401) cannot occur: nothing is sent from `/offline`.
- Queued is per draw. Queuing the same id twice keeps one item (contract), but the UI never offers it: Saved is
  `aria-disabled`.
- When the spin syncs while warm `/spin` is still open, the confirmation stays as written until the next Spin; the
  sheet's `router.refresh()` puts the spin in Recent spins. No pending row is added to Recent spins.

### Upload sheet

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Queued spin listed | the owner has a spin in the local queue | in the Spins group, option "*prompt* · Twist: *twist* · Not synced yet" (twist part only with a twist). Position follows S5's `spinOptions` rules (it is usually the newest, so first). "Not synced yet" replaces the time or "Timer running" label | choose it, Post |
| Spin synced while open | the spin leaves the queue; `router.refresh()` | the server copy wins on the same slug: the option drops "Not synced yet" and shows S5's label; a selected option stays selected | Post |
| Queued spin dropped | the server rejected the spin (400 or 403 deletes it from the queue) | the option disappears; a selection of it falls back to the placeholder and the S5 helper "Choose where to post them." | choose again |
| Row, spin still queued, offline | a queued Shot linked to a queued spin, no network | L5 "Waiting for a connection" (offline wins) | none |
| Row, spin still queued, online | same, with a network (for example spin sync held after 429, or signed out) | "Posts after its spin syncs" | none |
| Row, posting | the spin synced; the Shot uploads | L5 "Uploading", then "Posted" | none |
| Row, `spin_pending` back-off | confirm answered 503 `spin_pending` (fewer than 3 times) | L5 "Trying again soon"; no banner (the run carries on) | none |
| Row failed, `spin_pending` | 3 `spin_pending` answers | `AlertCircle` + "Couldn't post this shot because its spin wasn't saved. Retry later, or discard it." with Retry and Discard (L5 buttons and names) | Retry or Discard |
| Another user on this phone | a different verified owner | that owner's queued spins are never listed; theirs only | — |

Private vs shared: spins are owner-only (S3 RLS) and queued spins are owner-tagged on the device. A Shot posted to a
queued spin keeps the sheet's share switch (S5: a spin destination starts private).

### `/me`

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Log out | Log out pressed | unchanged button, icon and label; the deck cache is cleared first (≤ about 1 s), then the form submits as today | Log out |

## 4. Interactions

- **Shoot this** (`onShoot`): build the body as S4. Then:
  - Offline mode: read `lastOwner()`. Null → `saveFailed(m, 'no_owner')`. Otherwise the body's owner is that id;
    `enqueueSpin` → `saveQueued(m)`; a rejection → `saveFailed(m, 'store_failed')`. Never fetches.
  - Warm `/spin`: `navigator.onLine` false → enqueue as above with the verified owner (no fetch). Online → S4 fetch; a
    thrown fetch → enqueue the same body (same id, so a later sync of a request that did reach the server stores one
    row).
  - Enqueue fires `pa-spin-queue-change` (`kind: 'enqueued'`); the layout component kicks a sync on warm pages.
- **Focus:** stays on the pressed button, now "Saved" (`aria-disabled`, still focusable, `aria-describedby` → the
  confirmation). The status line is announced politely. On an alert, focus stays on Shoot this (S4).
- **Posting to the queued spin (warm path, journey row 16):** the learner shoots, then taps the nav camera **Post
  shots**. The sheet opens with `history.pushState` for the link's `?post` href (ruling 3; since
  `fix/instant-sheet-open` online too, from `UploadSheet`'s click listener). In "Posting to" they choose the spin marked
  "Not synced yet". No preselection on `/spin` (the sheet preselects from `/spin/<id>` only, and the queued spin is
  at the top of Spins). Post queues the Shot as today (L5 "Posts when you're back online. Location is removed.").
- **Back online:** spins sync first, then uploads (ruling 4). The sheet's option loses "Not synced yet"; rows go
  "Posts after its spin syncs" → "Uploading" → "Posted". The spin shows once in Recent spins after the refresh.
- **Retry / Discard** on a `spin_pending` failed row: L5 behaviour (Retry resets the item and flushes; Discard
  removes it, focus moves per L5).
- **Try again** on `/offline`: 4.6 behaviour. If the router rewrote the URL to `/offline`, it becomes `href="/"`
  (ruling 6, implementer verifies). No `next/link` anywhere on `/offline`.
- **Log out:** the client form calls `preventDefault`, awaits `clearDecks()` and `forgetOwner()` (about 1 s cap), then
  `form.submit()`. A second press during the wait is ignored. No pending label: the wait is under the 1 s threshold
  where feedback is needed. Without JS the form posts as today.
- **Motion:** S4 reel motion and reduced-motion fade. The confirmation and alerts appear without animation.
- **Keyboard path, `/offline`, landed:** Try again → Add a twist (or Remove twist) → Change decks → [picker checkboxes
  → Done] → Timer radios (one stop) → Spin again → Shoot this / Saved.

## 5. Copy

New strings join `SPIN_COPY` (`challenges/domain/spin-model.ts`) and `UPLOAD_COPY`
(`shots/domain/upload-sheet-model.ts`). Key names are the implementer's call; the strings are not. All S4, 4.6, L5
and S5 strings not listed here are unchanged.

| Where | String |
|---|---|
| `/offline` title, `h1`, lead, Try again | unchanged (4.6) |
| `/offline` section `h2` | Spin a *challenge* |
| Section lead, no own decks | Spin a built-in deck, then go shoot it. Your own decks appear when you're online. |
| Section lead, own decks cached | Spin a deck, then go shoot it. |
| Shoot this, after queuing | Saved |
| Queued confirmation | Saved on this phone. Syncs when you're back online. |
| Alert, no owner (`/offline`) | Sign in once while online to save spins on this phone. You can still go shoot this one. |
| Alert, store failed | Couldn't save this spin on this phone. Free up some space, then tap Shoot this again. |
| Retired | S4 `saveErrors.offline` ("You're offline, so this spin wasn't saved…") is removed |
| Sheet option, queued spin | *prompt* · Twist: *twist* · Not synced yet |
| Row status, spin still queued (online) | Posts after its spin syncs |
| Row status, failed `spin_pending` | Couldn't post this shot because its spin wasn't saved. Retry later, or discard it. |
| Row buttons | Retry · Discard (names "Retry shot *n*", "Discard shot *n*", L5) |
| `/me` | unchanged ("Log out") |

No counts, no error codes, no promise about when sync happens beyond "when you're back online".

## 6. Accessibility

- **Structure, `/offline`:** one `h1`. The spinner section is `<section aria-labelledby>` its `h2`, so it is a region
  named "Spin a challenge". S4 reel groups, picker fieldsets and timer radio group inside it.
- **Live regions:** S4's hidden `role="status"` keeps the landed announcement. The queued confirmation is a visible
  `<p role="status">` in the message slot (polite), present in the DOM before its text is set so it is announced.
  Alerts (no owner, store failed) are `role="alert"` with `AlertCircle` `aria-hidden`, as S4.
- **Disabled:** Saved and a blocked Shoot this use `aria-disabled="true"` and stay focusable; Saved is described by the
  confirmation.
- **Not by colour alone:** the queued state is the word "Saved", a `Check` icon and a sentence. Sheet rows say their
  state in words; the failed row also has `AlertCircle`. "Not synced yet" is text in the option.
- **Targets:** unchanged S4 sizes (48 px phone primary, 48 × 48 Spin again, 44 px chips); Try again 48 px; sheet row
  buttons per L5 (≥ 44 px).
- **Focus:** global 2 px `--accent` ring, 2 px offset. Focus never moves on queue or sync.
- **Reduced motion:** S4 fade only. No new motion.
- **Zoom and reflow:** 320 px and 200% text: section lead and confirmation wrap; no sideways scroll.

Contrast. `/offline` renders the default theme (Ink, scheme `system`), but every pair holds in every accent and scheme
(ratios from S4 and 4.6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (`h2`, landed prompt, confirmation text) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (section lead, captions, row status) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Try again, Spin, Shoot this) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

The Saved button keeps `aria-disabled` but is drawn opaque in the neutral ghost style (`--fg` on `--bg`, 18.88:1 in all six themes), not faded like S4's disabled Shoot this, whose 0.5 opacity fails the 4.5:1 label contrast. The word and the confirmation
carry its meaning. The verifier checks its label against 4.5:1 in all six themes.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75): S4 set; `Check` (Saved, queued confirmation); `AlertCircle` (alerts, failed
  rows). No icon on the 4.6 message (unchanged).
- **Reused:** `SpinView`, `Wheel`, `spin.module.css` (offline mode hides the lesson link and takes no children);
  4.6 frame (`login/page.module.css`); `UploadSheet` rows and buttons; `PostShotsLink`.
- **Changed:** `offline/page.module.css` gains the 640 px column from 768 px and the section spacing; `spinOptions`
  takes an optional queued flag on `SpinDestination`; `rowStatus` takes `spinQueued` and reads `error ===
  'spin_pending'`; the `/me` log-out form becomes `me/_components/SignOutForm.tsx` with the same look and label.
- **New:** `challenges/ui` offline mode of `SpinView` (prop), `OwnDeckCache` and the layout owner component (no UI);
  `withQueuedSpins` (pure, `upload-sheet-model.ts`).

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. The spinner section starts with its `h2`; "Saved" is a button label, not a label
  above a heading.
- Breadcrumbs: none on `/offline` (public page outside the shell, 4.6).
- Decorative monospace: none.
- Glass and backdrop blur: none.
- Gradient text: none.
- Craft floor: no modal; no new card; no coloured side border on the confirmation or alerts; no new motion; no skeleton
  that can never resolve; errors name the problem and the recovery.

## 9. Test hooks

### Pure models

`tests/unit/challenges/spin-model.test.ts` (additions; each positive has its negative):

- `saveQueued(m)` → `spinView` gives `saveLabel` 'Saved', `canShoot` false and `queuedMessage` "Saved on this phone.
  Syncs when you're back online."; `errorMessage` null. A model not queued → `queuedMessage` null.
- `spin` after queued → save idle, `queuedMessage` null, new `id`.
- `saveFailed(m, 'no_owner')` → `errorMessage` "Sign in once while online to save spins on this phone. You can still go
  shoot this one." and `canShoot` false until the next landing. `saveFailed(m, 'store_failed')` → its string and
  `canShoot` true.
- `SPIN_COPY.saveErrors` has no `offline` key (retired).
- `offlineLead(ownDeckCount)`: 0 → "Spin a built-in deck, then go shoot it. Your own decks appear when you're
  online."; ≥ 1 → "Spin a deck, then go shoot it."

`tests/unit/shots/upload-sheet-model.test.ts` (additions):

- `withQueuedSpins(dests, queued)` adds queued spins as `spin:<uuid>` destinations; a server destination with the same
  slug wins (no duplicate, no queued flag).
- `spinOptions` with a queued spin → text ends " · Not synced yet" (and "Something red · Twist: Shoot from ground
  level · Not synced yet" with a twist); a synced spin never has it.
- `rowStatus(item, 'idle', { online: true, spinQueued: true })` → "Posts after its spin syncs";
  `{ online: false, spinQueued: true }` → "Waiting for a connection"; `spinQueued: false` → L5 strings.
- `rowStatus({ state: 'failed', error: 'spin_pending' }, …)` → the `spin_pending` failed string; any other failed item
  → "Couldn't post this shot."

### Accessible handles (verifier by hand; S10 Playwright)

| Hook | Query |
|---|---|
| Offline page | `getByRole('heading', { level: 1, name: "You're offline" })`; `getByRole('link', { name: 'Try again' })` (4.6) |
| Spinner section | `getByRole('region', { name: 'Spin a challenge' })` containing `getByRole('heading', { level: 2, name: 'Spin a challenge' })` |
| Section lead | text "Spin a built-in deck, then go shoot it. Your own decks appear when you're online." (no own decks) or "Spin a deck, then go shoot it." |
| Offline reels and controls | inside the region: S4 hooks (`group` "Prompt reel", `button` "Spin", "Spin again", "Shoot this", "Change decks", `checkbox` "Subjects") |
| No lesson link offline | inside the region, `getByRole('link', { name: 'Open the lesson' })` has count 0 (with Find the Lesson in the Wild chosen and landed) |
| No past spins offline | `getByRole('region', { name: 'Recent spins' })` and `getByRole('region', { name: 'Active spin' })` have count 0 |
| Queued | `getByRole('button', { name: 'Saved' })` with `aria-disabled="true"`; `getByRole('status').filter({ hasText: "Saved on this phone. Syncs when you're back online." })` visible; URL unchanged |
| No owner | `getByRole('alert')` text "Sign in once while online to save spins on this phone. You can still go shoot this one."; the spin queue is empty |
| Store failed | `getByRole('alert')` text "Couldn't save this spin on this phone. Free up some space, then tap Shoot this again." |
| Sheet option | `getByRole('dialog', { name: 'Post shots' })` → `getByRole('combobox', { name: 'Posting to' })` → `getByRole('option', { name: /· Not synced yet$/ })` |
| Row, spin queued | inside the Posting section, text "Posts after its spin syncs" |
| Row failed | text "Couldn't post this shot because its spin wasn't saved. Retry later, or discard it."; `getByRole('button', { name: 'Retry shot 1' })`, `getByRole('button', { name: 'Discard shot 1' })` |
| Log out | `getByRole('button', { name: 'Log out' })` unchanged |

Manual verifier checks: 390, 768 and 1440 px on `/offline`; light and dark in all three accents; cold open in
aeroplane mode (installed app) shows the section; JS-less load shows the 4.6 page only; keyboard path in §4; Reduce
Motion on.

## 10. Open questions

None need the owner. Defaults chosen here, overridable at PR review:

1. **Row wording while the spin is queued.** Ruling 9 says "Waiting to upload"; this spec uses "Posts after its spin
   syncs" online, because a 10-minute spin hold would otherwise read as a stuck upload. Offline the L5 "Waiting for a
   connection" still wins.
2. **No preselection of the queued spin** in the sheet from `/spin`: it is first in Spins and marked. Preselection
   would need a new `?post` parameter.
3. **Confirmation after sync on an open `/spin`** stays as written until the next Spin; Recent spins shows the synced
   spin after the refresh. A live "synced" update would need the spinner to listen to queue events.
4. **No-owner warning on press, not up front.** The section lead stays short; the alert explains on Shoot this, and
   the learner can still go shoot the prompt.
