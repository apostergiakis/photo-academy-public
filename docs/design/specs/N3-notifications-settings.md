# N3 Notifications in Me (device opt-in and install help) — design spec

## 1. Subtask and sources

- Blueprint: [261019b_notifications.md §4.4](../../planning/current/261019b_notifications.md), subtask N3 "Device
  opt-in: service worker and Me settings"; §3 learner journey steps 1–2 and 7
- [PRD 9](../../prd/09-notifications.md): platform table, user stories, Install help, UI bullet; gate G4 (all kinds on)
- Decisions: [DL-0060](../../ai-methodology/decision-log.md) (custom install help in Me; partly reverses the 4.6
  spec's "no custom install button" line, which stays as written), DL-0063 (takeover), DL-0065 (Apple host)
- Mockup: [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Me" and "Phone: Learn home and Me". It
  has no Notifications box; this one follows the nearest approved boxes on the same page
- Specs extended, not restyled: [E2-share-by-default.md](E2-share-by-default.md) (Me grid, switch visuals, live
  regions, offline), [4.4-gear-picker.md](4.4-gear-picker.md) (section box), [4.6-offline.md](4.6-offline.md)
  (manifest names: Home Screen label "Academy"), [F2-friends-page.md](F2-friends-page.md) (`.primary` / `.ghost`
  button values)
- Code read: `src/app/(app)/me/page.tsx`, `identity/ui/{ShareDefaultSwitch,AppearancePicker,DisplayNameField}.tsx`,
  `GearPicker.module.css`, `friends.module.css`, `src/app/_components/SwRegister.tsx`,
  `identity/domain/notification-text.ts`
- Glossary: Notification, Push subscription, Board mute, Friend request, Board, Shot (on screen lower case
  "friend request", "shots", as the Friends page and E2)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- Two independent things live in one section: **this device's push state** (per device, client-only) and the
  **kind switches** (per account, `notification_prefs`, server-rendered values). Copy says which is which.
- The permission prompt is only ever opened from the "Turn on notifications" click. Nothing on mount calls
  `Notification.requestPermission()` or `pushManager.subscribe()`.
- Install help sits in this section only (DL-0060), never as a global banner.

## 2. Layout

### 2.1 Placement in Me

DOM order equals visual order equals focus order. The section joins the right column of the E2 grid, after the
Sharing and Storage box and before Review reports (admins) and Log out:

1. `h1` username, Friends link (unchanged)
2. Left column: Name on boards, Gear, Appearance (unchanged)
3. Right column: Sharing and Storage (unchanged) → **Notifications** (new) → Review reports (admin) → Log out

| | Phone 390 px | Tablet 768 px | Laptop 1440 px (from 1024 px) |
|---|---|---|---|
| Position | one column, after Storage, before Log out | same as phone | right column, 16 px below the Sharing and Storage box |
| Box | `GearPicker.module.css` `.section`: max 560 px, 14 px padding, 1 px `--line`, 14 px radius, 24 px top margin | 18 px padding | fills the column (cap lifted inside the grid, as E2) |
| `h2` "Notifications" | Instrument Serif 20 px / 1.1, 8 px below | 24 px / 1.1, 12 px below | same as tablet |
| Action buttons | full box width, 48 px high | fit label, min 44 px high, left aligned | same as tablet |

The section has `id="notifications"` so other screens (the N4 list's empty state) can link to `/me#notifications`.
It is the one per-device box on Me, so it sits with Sharing (what others see and hear about you) rather than with
the account look settings on the left.

### 2.2 Inside the box, top to bottom

1. `h2` "Notifications"
2. **Device block** (one of the states in §3.1): a state line (14 px / 1.5 `--fg`, 500 when it names the state),
   a lead (13 px / 1.45 `--muted`, max 56ch), then the state's action
3. Device live regions (status, alert)
4. **Kinds block**, On state only: 1 px `--line` rule 12 px above; label line "Send notifications for" 14 px 500;
   three switch rows (E2 §2.2 row: label 14 px 500, subtitle 13 px `--muted`, switch right, 12 px vertical
   padding, hairline between rows); hint 13 px `--muted`; kinds live regions; then "Turn off on this device"
5. **Install help** (`promptable` only, not dismissed): 1 px `--line` rule 12 px above; text line; buttons "Install
   app" (ghost) and "Not now" (text button) side by side from 768 px, stacked full width on phone

On iOS not installed the device block *is* the install guide (§2.3) and there is no separate install help.

### 2.3 iOS Home Screen guide

- State line: "Add Photo Academy to your Home Screen to get notifications" (journey copy), lead under it
- `<ol>`, two steps, 12 px gap, each step a flex row: a 28 px circle (1 px `--line`, step number in Inter 13 px 600
  tabular, `--fg`) then the text, 14 px / 1.5. Step 1 draws Lucide `Share` inline at 16 px, stroke 1.75,
  `currentColor`, `aria-hidden`, right after the word "Share", so the learner can match it to Safari's toolbar
- Closing line under the list, `--muted` 13 px
- "Hide steps" text button (44 px high, underlined `--fg`) at the end. Hidden: the box shows the state line
  "Notifications on iPhone and iPad need the Home Screen app." and a "Show steps" text button

Phone is the main case: the guide reads in one thumb-scroll and points at the bar the thumb is near. At 768 px and
up (iPad) the same column, same order; the step text names the top bar.

## 3. States

### 3.1 Device block

Precedence (pure helper, §7): not hydrated → `checking`; platform `ios` → `ios`; push unsupported → `unsupported`;
`Notification.permission === 'denied'` → `blocked`; a `pushManager.getSubscription()` result → `on`; else `off`.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Checking | server render and first client render, until detection resolves | skeleton: `h2`, then two bars (14 px and 13 px high, 60 % and 90 % width, `--line` fill, 4 px radius) and a 48 px button-shaped `--line` outline; no spinner; `aria-busy="true"` on the section | none |
| Needs Home Screen | `installPlatform` returns `ios` (iPhone or iPad in a browser, not standalone) | §2.3 guide; no "Turn on" button (a browser tab cannot subscribe) | follow the steps |
| Needs Home Screen, hidden | same, dismissal stored | one line and "Show steps" | Show steps |
| Unsupported | no `serviceWorker`, `PushManager` or `Notification` (includes iOS below 16.4 opened from the Home Screen) | state line and lead; link "See your notifications" (`/notifications`) | See your notifications |
| Off | supported, permission `default` or `granted`, no subscription | state line "Off for this device.", lead, "Turn on notifications" (`.primary`) | Turn on notifications |
| Requesting | Turn on tapped; prompt open, then subscribe and save | button keeps its place, `aria-disabled="true"`, label "Turning on…"; status "Turning on…" | none |
| On | subscription exists on this device | state line "On for this device.", lead; kinds block; "Turn off on this device" (`.ghost`) | the switches |
| Turning off | Turn off tapped | that button `aria-disabled`, label "Turning off…"; status "Turning off…" | none |
| Prompt closed | `requestPermission()` resolves `default` | back to Off; status "Notifications weren't turned on." | Turn on notifications |
| Blocked | permission `denied` (at load, or the learner chose Don't Allow) | state line "Blocked on this device.", how to re-enable (two variants: Home Screen app on iOS, everything else); no button (the browser ignores further requests) | change it in settings, then come back |
| Push service not supported | save returns `unsupported` (`23514`: the endpoint host is not allowed) | stays Off (local subscription removed); alert `unsupportedService` §5 | use another browser. At the device cap the oldest device is replaced, so there is no too-many state |
| Offline | `navigator.onLine === false` at the tap, or the save rejects | nothing changes (a just-made subscription is removed); alert §5 | try again when connected |
| Error | `subscribe()` rejects, save returns error, VAPID public key missing, or delete fails | Turn on: stays Off (subscription removed); Turn off: stays On; alert §5 | tap again |

- Re-check on `visibilitychange` to visible, so a learner back from system settings sees Blocked turn into Off
  without reloading.
- On entering On at load, the client re-saves the existing subscription (idempotent upsert; same browser holds the
  same keys, DL-0063). This repairs a row the server dropped after a `410` or a takeover. Failure is always silent.
- Permission `granted` with no subscription is Off, and Turn on skips straight to `subscribe()` (no prompt shows).

### 3.2 Kinds block (On only)

Values come from `notification_prefs` on the server (G4: no row means all on). Each switch follows
`ShareDefaultSwitch` exactly.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| On (default) | kind true | switch on | turn off |
| Off | kind false | switch off | turn on |
| Saving | submitted | optimistic flip, `aria-disabled`, dashed track; status "Saving…" | none |
| Saved | `{ status: 'saved' }` | status "Saved. *Kind* notifications are on." / "… are off." | n/a |
| Save error | `{ status: 'error' }` | switch reverts; alert | tap again |
| Offline | offline at submit, or the request rejects | not sent or reverted; alert | tap again when online |
| Load error | prefs read failed | all three switches native `disabled`, shown off; alert | reload the page |

### 3.3 Install help (`promptable`)

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Promptable | a `beforeinstallprompt` was captured (`preventDefault()` on mount), not standalone, not dismissed | text line, "Install app", "Not now" | Install app |
| Prompt shown | Install app tapped | the browser's install dialog; the button hides at once (one use per event) | the system dialog |
| Accepted | `userChoice.outcome === 'accepted'` or `appinstalled` | help removed; status "Installing. Open Photo Academy from your home screen or app list." | n/a |
| Declined | outcome `dismissed` | help removed for this visit; status "Not installed. You can install it later from your browser's menu." | n/a |
| Dismissed | Not now tapped | help removed; stored per device | n/a |
| Installed / no event | standalone, or no event fired (Firefox, Safari on Mac) | nothing | n/a |

Dismissal: `localStorage` key `pa-install-help-dismissed` = `"1"`, read and written inside `try`/`catch`. Storage
blocked means help shows every visit and Not now hides it for the visit only. The iOS guide's Hide steps uses the
same key, so one choice covers the device.

## 4. Interactions

- **Turn on notifications** (click, Enter, Space): offline check → `Notification.requestPermission()` in the click
  handler with no `await` before it (iOS needs the gesture) → `navigator.serviceWorker.ready` →
  `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` → `savePushSubscription(sub.toJSON())`.
  Any failure after `subscribe()` calls `sub.unsubscribe()` so the device and the server agree. No optimistic On:
  the state flips only after the save succeeds, because the system prompt sits in between.
- **Turn off on this device:** `deletePushSubscription({ endpoint })` first, then `sub.unsubscribe()`. A failed
  delete keeps On and shows the error; a failed local unsubscribe after a good delete still shows Off (no row means
  no pushes). No confirm: turning on again is one tap.
- **Kind switches:** three `<form>`s posting the next value (`friends`, `board_invites` or `board_shots` field,
  `"true"` / `"false"`) to one `updateNotificationPref` action; `useActionState` + `useOptimistic`, revert on error
  or offline, focus stays (E2 §4). They only render after detection, so the no-JavaScript path is not reachable here;
  the form shape is kept for parity and testing.
- **Install app:** calls the saved event's `prompt()` from the click, then awaits `userChoice`; the saved event is
  cleared either way.
- **Focus moves:** after On, focus goes to the Friends switch; after Off, to "Turn on notifications"; after Not
  now, Install app or Hide steps / Show steps, to the button that replaces it ("Show steps" / "Hide steps"), or to
  the `h2` (`tabindex="-1"`) when nothing replaces it. Blocked after the prompt: focus to the `h2`. Errors leave
  focus on the button the learner pressed.
- **Motion:** switch knob 120 ms ease-out (E2); state changes swap content with no transition. The global reduced-
  motion rule covers the knob. No spinner anywhere.

## 5. Copy

Strings live in `NOTIFICATIONS_COPY` in `src/domains/identity/domain/notification-settings.ts` (key names are
suggestions; strings are fixed).

| Key | Where | String |
|---|---|---|
| `heading` | `h2` | Notifications |
| `offLine` | Off state line | Off for this device. |
| `offLead` | Off lead | Get a notification here when someone sends you a friend request, invites you to a Board or posts a shot to one of your Boards. |
| `turnOn` | Off button | Turn on notifications |
| `turningOn` | button and status | Turning on… |
| `promptClosed` | status | Notifications weren't turned on. |
| `onLine` | On state line | On for this device. |
| `onLead` | On lead | You'll get a notification here when someone else does something that involves you. Everything also shows in your notifications list. |
| `kindsLabel` | kinds group label | Send notifications for |
| `friends` / `friendsSub` | switch 1 | Friends · Friend requests, and when someone accepts yours. |
| `boardInvites` / `boardInvitesSub` | switch 2 | Board invites · When a Board's creator invites you. |
| `boardShots` / `boardShotsSub` | switch 3 | Board shots · When another member posts a shot to a Board you're in. At most one every 30 minutes per Board. |
| `kindsHint` | under the switches | These choices apply to every device where notifications are on. To quiet one Board, mute it on the Board's page. |
| `saving` | kinds status | Saving… |
| `savedOn(kind)` / `savedOff(kind)` | kinds status | Saved. Friends notifications are on. · Saved. Board invites notifications are off. (pattern "Saved. *Label* notifications are on/off.") |
| `kindSaveError` | kinds alert | Couldn't save that choice. Try again. |
| `kindOffline` | kinds alert | You're offline, so that choice wasn't saved. Try again when you're connected. |
| `kindLoadError` | kinds alert | Couldn't load your notification choices. Reload the page to try again. |
| `turnOff` | On button | Turn off on this device |
| `turningOff` | button and status | Turning off… |
| `turnedOn` | status | Notifications are on for this device. |
| `turnedOff` | status | Notifications are off for this device. |
| `blockedLine` | Blocked state line | Blocked on this device. |
| `blockedIos` | Blocked lead, iOS Home Screen app | To allow them, open the Settings app, tap Notifications, then Academy, and turn on Allow Notifications. Then come back here. |
| `blockedOther` | Blocked lead, everywhere else | To allow them, open the site settings in your browser (or the app's settings on your device), set Notifications to Allow, then come back here. |
| `unsupportedLine` | Unsupported state line | This browser can't show notifications. |
| `unsupportedLead` | Unsupported lead | Friend requests, Board invites and new shots still show in your notifications list. |
| `seeList` | Unsupported link | See your notifications |
| `iosLine` | guide state line | Add Photo Academy to your Home Screen to get notifications |
| `iosLead` | guide lead | On iPhone and iPad, notifications only work in the app you open from the Home Screen. |
| `iosStep1` | step 1 (icon after "Share") | Tap Share [Share icon] in Safari. It's in the bar at the bottom on iPhone and at the top on iPad. |
| `iosStep2` | step 2 | Scroll down, tap Add to Home Screen, then tap Add. |
| `iosAfter` | under the steps | Then open Academy from your Home Screen and turn on notifications here. |
| `hideSteps` / `showSteps` | guide toggle | Hide steps · Show steps |
| `iosHiddenLine` | guide hidden | Notifications on iPhone and iPad need the Home Screen app. |
| `installLine` | install help | Install Photo Academy to open it from your home screen like an app. |
| `installApp` | install button | Install app |
| `notNow` | install dismiss | Not now |
| `installing` | status | Installing. Open Photo Academy from your home screen or app list. |
| `installDeclined` | status | Not installed. You can install it later from your browser's menu. |
| `unsupportedService` | alert | This browser's push service isn't supported. |
| `offline` | alert | You're offline, so notifications weren't changed. Try again when you're connected. |
| `onError` | alert | Couldn't turn on notifications. Try again. |
| `offError` | alert | Couldn't turn off notifications on this device. Try again. |
| `notReady` | alert, VAPID key missing | Notifications aren't available yet. Try again later. |

"Academy" is the Home Screen label from 4.6, so the steps name the icon the learner will actually see.

### 5.1 Payload copy review (N2, `notification-text.ts`)

| Kind | Body | Verdict |
|---|---|---|
| `friend_request` | *actor* sent you a friend request | Keep. Matches the Friends page's lower-case "request" |
| `friend_accepted` | *actor* accepted your friend request | Keep |
| `board_invite` | *actor* invited you to *Board* | Keep |
| `board_shot` | *actor* posted a shot to *Board* | Keep. "shot" lower case, as on screen |

Title "Photo Academy": keep. iOS also prints the app label ("Academy") above it; the repeat is harmless and the
title is what Android and desktop show. No copy change recommended. The worker's `showNotification` uses
`/icons/icon-192.png` as `icon`; no `badge` image exists (a monochrome badge would be a new asset, out of scope).

## 6. Accessibility

- **Structure:** `<section id="notifications" aria-labelledby="notifications-heading">`, region "Notifications".
  Kinds: `<div role="group" aria-labelledby>` the "Send notifications for" line. iOS steps: a real `<ol>`.
- **Controls and names:** Turn on, Turn off, Install app, Not now, Hide steps, Show steps are `<button type="button">`
  named by their visible text. Busy buttons keep their element and focus, `aria-disabled="true"`, and their label
  changes to the "…ing" text. "See your notifications" is a link. The `Share` icon is `aria-hidden`; the word "Share"
  carries the meaning.
- **Switches:** `role="switch"`, `aria-checked`, `aria-labelledby` the visible label ("Friends", "Board invites",
  "Board shots"), `aria-describedby` the subtitle. Name equals visible label (2.5.3).
- **Live regions** (always in the DOM, empty when idle, only one of a pair holds text):
  - device pair after the device block: `<p role="status" aria-atomic="true">` (turning on/off, turned on/off, prompt
    closed, installing, install declined) and `<p role="alert" aria-atomic="true">` (offline, errors,
    not ready)
  - kinds pair inside the kinds block, as `ShareDefaultSwitch`
  - state changes found on load or on return from settings (Blocked → Off) are not announced; the state line is
    plain text
- **Focus order (section):** Turn on notifications · or Friends → Board invites → Board shots → Turn off on this
  device · or Hide steps / Show steps · or See your notifications · then Install app → Not now. Focus moves in §4.
- **Targets:** buttons 48 px phone, 44 px from 768 px; switches 44 × 44; text buttons and the link 44 px high.
- **Not by colour alone:** state lines name the state in words ("Off for this device.", "Blocked on this device.");
  switches carry state by knob position and the status text; errors are words plus 16 px `AlertCircle`.
- **Zoom:** at 320 CSS px buttons stack full width, step text wraps beside its number, no sideways scroll.

Contrast (tokens from `src/app/tokens.css`, values as E2 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (state lines, steps, labels, messages, ghost buttons) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (leads, subtitles, hint, closing line) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` text on `--accent` (Turn on notifications) | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 4.5:1 |
| `--muted` ghost button border on `--bg` | 5.3:1 | same | same | 6.7:1 | 3:1 |
| Switch tracks and knobs | as E2 §6 | | | | 3:1 |
| `--accent` focus ring on `--bg` | ≥ 5.1:1 | | | ≥ 6.6:1 | 3:1 |

The step-number circle uses a `--line` outline (decorative; the number inside is `--fg` text at 18.9:1). Skeleton
bars use `--line` and carry no information.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75): `Share` (iOS step 1), `AlertCircle` (alerts). Nothing else.
- **New, identity `domain/`** (pure, unit-tested):
  - `install-platform.ts`: `installPlatform({ userAgent, maxTouchPoints, standalone, hasInstallPrompt })` →
    `'installed' | 'promptable' | 'ios' | 'unsupported'` (Blueprint §4.4)
  - `notification-settings.ts`: `NOTIFICATIONS_COPY`; `pushDeviceState({ hydrated, platform, supported, permission,
    subscribed })` → `'checking' | 'ios' | 'unsupported' | 'blocked' | 'on' | 'off'` (§3.1 precedence);
    `blockedHelp({ ios })`; `parseNotificationPref(formData)`; message helpers mirroring `shareDefaultMessage`
- **New, identity `ui/`:** `NotificationsSection.tsx` (client) with `NotificationsSection.module.css`; the kind
  switch rows match `ShareDefaultSwitch.module.css` value for value; box, heading and messages reuse
  `GearPicker.module.css`; `.primary` / `.ghost` match `friends.module.css` values
- **New, identity `server/`:** `push-subscription-actions.ts`, `notification-prefs.ts` (Blueprint §4.4)
- **Changed:** `me/page.tsx` reads prefs in its `Promise.all` and mounts the section in the right column; `public/sw.js`
  (no UI beyond the system notification)
- **Reused:** E2 switch, live-region and offline pattern; 4.4 box; F2 button rules

## 8. Bans respected

- Emoji icons: none; Lucide `Share` and `AlertCircle` only.
- Kicker or eyebrow labels: none; "Send notifications for" is a group label in normal case, not a label above a heading.
- Breadcrumbs: none; Me is top level.
- Decorative monospace: none; step numbers are Inter tabular.
- Glass, backdrop blur, gradient text: none.
- Craft floor: no modal (the only dialogs are the browser's own), no global banner, no nested card (one box), no grey
  text under 4.5:1, no coloured side border, errors name the problem and the recovery, no invented counts (10 is the
  real database limit).

## 9. Test hooks

Scope `status` and `alert` queries to the region (Next's route announcer is also `role="alert"`); the kinds pair is
inside the kinds group. "…ing" texts are transient; do not assert on them in E2E.

| Hook | Query |
|---|---|
| Section | `getByRole('region', { name: 'Notifications' })` |
| Turn on | in region: `getByRole('button', { name: 'Turn on notifications' })` |
| Turn off | `getByRole('button', { name: 'Turn off on this device' })` |
| Kinds group | `getByRole('group', { name: 'Send notifications for' })` |
| Kind switches | in group: `getByRole('switch', { name: 'Friends' })`, `'Board invites'`, `'Board shots'`; `aria-checked="true"` with no prefs row |
| State lines | text "Off for this device.", "On for this device.", "Blocked on this device.", "This browser can't show notifications." |
| iOS guide | text "Add Photo Academy to your Home Screen to get notifications"; `getByRole('list')` with 2 `listitem`s; no Turn on button |
| Guide toggle | `getByRole('button', { name: 'Hide steps' })` → `'Show steps'` |
| Install | `getByRole('button', { name: 'Install app' })`, `getByRole('button', { name: 'Not now' })` |
| Unsupported link | `getByRole('link', { name: 'See your notifications' })` with `href="/notifications"` |
| Device messages | region `getByRole('status')` / `getByRole('alert')` text equal to §5 |
| Checking | region has `aria-busy="true"` before detection |

Unit (no DOM unless noted):

| File | Pins |
|---|---|
| `tests/unit/identity/install-platform.test.ts` | iPhone Safari → `ios`; iPad reporting Mac with `maxTouchPoints > 1` → `ios`; Mac with 0 touch points → `unsupported`; Android with prompt → `promptable`; desktop Chrome without prompt → `unsupported`; any standalone → `installed` |
| `tests/unit/identity/notification-settings.test.ts` | `pushDeviceState` precedence (§3.1) incl. `ios` beating `unsupported` and `denied` beating a subscription; every §5 string verbatim in `NOTIFICATIONS_COPY`; `blockedHelp` variants; pref parser accepts exactly the three fields with `"true"` / `"false"` |
| `tests/unit/identity/notifications-section.test.tsx` (DOM) | no `requestPermission` or `subscribe` call on mount; Turn on calls `requestPermission` once from the click; save failure calls `unsubscribe()`; Install app calls `prompt()` once and hides; Not now writes the key; a throwing `localStorage` does not break render |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Kinds only when this device is on.** Prefs are per account, so a learner whose phone cannot subscribe cannot
   change them from that phone. Default: show them only in On (journey step 2); the hint says they apply to every
   device. Alternative: show them in every supported state.
2. **Resolved: `23514` is an unsupported host.** (Was: not only the device limit.) The endpoint host CHECK (DL-0065) also raises `23514`, so mapping the
   code alone would tell a learner with a refused endpoint that they have too many devices. Implementer: distinguish
   by constraint name or message, and show `onError` for the host case. Needs confirming against the N1 migration.
   Orchestrator decision: the RPC evicts at the cap, so `23514` from it means only an unsupported host
   (`unsupportedService`).
3. **Resolved: eviction at the cap.** (Was: no way to free a device slot.) "Turn them off on a device you no longer use" fails for a lost phone; stale rows
   only leave on a `410`. Default: accept for v1 (10 is generous). Follow-up: a device list in this section, or
   replace the oldest row on the 11th. Orchestrator decision: `register_push_subscription` replaces the caller's oldest ([DL-0066](../../ai-methodology/decision-log.md)).
4. **iOS Share button location (verification required).** Step 1 assumes Safari's bottom bar on iPhone and top bar on
   iPad. Recent Safari layouts can move Share behind the "…" button. Check on the N5 real iPhone; a one-line copy
   change if it differs. Chrome and Edge on iOS also return `ios` and get the Safari wording; default: accept.
5. **`blockedIos` settings path (verification required).** Settings → Notifications → Academy is the expected iOS path
   for a Home Screen app; confirm in N5.
6. **Re-save on load.** §3.1 re-saves an existing subscription on every Me visit to repair a dropped row. Default:
   keep (one small call, only in On). Drop it if the owner prefers no background call.
