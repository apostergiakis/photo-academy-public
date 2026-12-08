# N4 Notifications list, open route, unread dot, Board mute — design spec

## 1. Subtask and sources

- Blueprint: [261019b_notifications.md §4.5](../../planning/current/261019b_notifications.md), subtask N4; §3 learner
  journey steps 3, 6, 7 and 8
- [PRD 9](../../prd/09-notifications.md): user stories (in-app list, unread dot, mute one Board), events table
  (what each kind opens)
- Data: [data-model.md "Notifications tables"](../../engineering/data-model.md): `my_notifications()` returns `id`,
  `kind`, `actor_name`, `board_name`, `target_path`, `read_at`, `created_at`, newest first; `mark_notifications_read`;
  `notification_board_mutes` (insert only for a member)
- Copy source: `src/domains/identity/domain/notification-text.ts` (the push bodies; the list reuses the same sentences)
- No mockup shows this page. It follows the nearest approved patterns: [F2-friends-page.md](F2-friends-page.md)
  (page frame, list, `CountBadge`, nav entries), [U1-tappable-rows.md](U1-tappable-rows.md) (stretched-link rows,
  chevron), [B6-board-page.md](B6-board-page.md) §2.3 (Options panel), [E2-share-by-default.md](E2-share-by-default.md)
  (switch, live regions, offline), and the N3 spec (`docs/design/specs/N3-notifications-settings.md` on
  `feat/notifications-settings`, not yet on this branch; its "See your notifications" link points here)
- Code read: `src/app/(app)/_components/{nav,CountBadge}.tsx`, `shell.module.css`, `src/app/(app)/layout.tsx`,
  `friends/page.tsx`, `identity/ui/FriendsPage.tsx`, `boards/[id]/page.tsx`, `challenges/ui/{BoardHeader,BoardOptions}.tsx`
- Glossary: Notification, Board mute, Friend request, Board, Shot (on screen lower case "friend request", "shot")
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- **Unread is per row; the dot means "at least one unread row".** It clears after Mark all read or after opening the
  last unread row (Blueprint AC). Opening the list does not mark anything read; it only clears the device's app badge.
- **A dot, not a count.** Friends and Boards already show count pills; a third number in the nav would compete, and
  the list itself shows which rows are new.
- **Rows navigate through `/notifications/open/<id>`**, which marks the row read and redirects to the
  database's `target_path`. Rows are plain `<a>` elements, never `next/link`: a prefetch is a GET and would mark the
  row read before the tap.

## 2. Layout

### 2.1 `/notifications`

F2 frame: shell, `h1` sizes (36 px phone, 46 px from 768 px), one left-aligned column, **max 560 px** at every width.
DOM order = visual order = focus order:

1. `h1` "Notifications" (`tabIndex={-1}`, focus target after Mark all read)
2. Actions row: **Mark all read** (ghost, `CheckCheck` 18 px) when any row is unread
3. Page status and alert regions
4. List (or the empty state)
5. Footer link "Notification settings" → `/me#notifications`

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Actions row | 16 px under `h1`; Mark all read auto width, 44 px, left aligned | `h1` and Mark all read share one row (`h1` left, button right, baseline aligned) | same as tablet |
| Status / alert | 14 px, 8 px under the actions row; no height when empty | same | same |
| List | 24 px under the actions row; `<ul>`, 1 px `--line` top rule, rows divided by 1 px `--line` | same | same |
| Settings link | 24 px under the list, 14 px `--fg` underlined, `inline-flex`, min 44 px high | same | same |

Phone is the main case (journey step 3: tap the push, land here or on the target). The rows are thumb-height and the
one page action sits above the list, within reach without scrolling past it.

### 2.2 Row

U1 row shape: `position: relative` row, min 64 px, 12 px vertical padding, `margin-inline: -12px` with 12 px side
padding, grid `12px 20px 1fr auto`, column gap 12 px.

| Part | Spec |
|---|---|
| Unread marker | 8 px circle, `--accent`, vertically aligned to the sentence's first line; read rows keep the empty 12 px slot so text does not shift. `aria-hidden` (the words carry it, §6) |
| Kind icon | Lucide 20 px, stroke 1.75, `--muted`, `aria-hidden`: `UserPlus` (friend request), `UserCheck` (accepted), `Users` (Board invite), `Image` (Board shot) |
| Sentence | the stretched link (`::after { inset: 0 }`); 15 px / 1.4 `--fg`; **unread 600, read 400**; wraps with `overflow-wrap: anywhere`, never truncated; names render as text |
| Time | `<time dateTime="ISO">`, 13 px `--muted`, tabular numbers, 2 px under the sentence |
| Chevron | `ChevronRight` 20 px `--muted`, `aria-hidden` |
| Hover / pressed | U1 tint `color-mix(in srgb, var(--fg) 4%, var(--bg))` on the row |

Unread is shown three ways: the dot, the weight, and the hidden word "Unread" in the link's name. Never colour alone.

### 2.3 Nav

| Bar | Placement | Spec |
|---|---|---|
| Sidebar (≥ 1024 px) | new item **Notifications** directly after Friends: Learn · Spin · Boards · Friends · Notifications · My shots | `.item` geometry (44 px, `Bell` 18 px, 14 px label); the dot at the item's right end (`margin-left: auto`, the badge slot) |
| Top bar (< 1024 px) | a 44 × 44 icon link between Friends and Me: Friends · Bell · Me, 4 px gaps | `Bell` 20 px, `--muted`; the dot overlays the bell's top right (8 px, `--accent`, 2 px `--bg` ring via `box-shadow: 0 0 0 2px var(--bg)`). Active on `/notifications`: icon `--accent` plus a 2 px × 20 px `--accent` bar under it and `aria-current="page"` |
| Tab bar | unchanged | no sixth tab |

Why icon only in the top bar: Friends (about 120 px with label) + a labelled "Notifications" link (about 140 px) + Me
(44 px) does not fit 296 px of usable width at 320 px. The Me monogram is already an icon-only link there, so the
bell follows that precedent, with a visually hidden text name (§6). See Open question 1.

**`UnreadDot`** (new, next to `CountBadge`): renders nothing unless `unread === true` (false and null both hide it,
so a failed read hides it). Content: `<span class="dot" aria-hidden>` plus visually hidden ", unread".

### 2.4 Board page: Mute notifications

A row in the B6 **Options** panel, between the navigation rows (Invite link, Regenerate link, Members) and Close /
Leave, with a 1 px `--line` rule on each side. Shown to every member while the Board is open; hidden when the Board
is closed (no new shots can arrive).

- Row: min 56 px, 10 px side padding; `BellOff` 18 px, then a text block (label "Mute notifications" 15 px 500
  `--fg`; subtitle 13 px / 1.45 `--muted`, max 40ch), then the E2 switch (44 × 44 target, 40 × 24 track) at the
  right, centred on the label line
- Live messages (13 px) inside the row, under the text block, no height when empty
- Panel width stays B6's: full width on phone, max 360 px from 768 px

## 3. States

### 3.1 `/notifications` page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Loading | navigation pending | `notifications/loading.tsx`: `h1` bar 200 × 36 (46 from 768), five 64 px row bars (12 px dot slot, 20 px square, two text bars 70 % and 30 %); `--line` fill, static | none |
| Default | ≥ 1 row | `h1`, Mark all read (if any unread), list | open a row |
| All read | rows, none unread | no Mark all read; rows at weight 400, no dots | open a row |
| Empty | no rows | `h1`; empty heading line and lead (§5); links "Add a friend" (`/friends`) and "Notification settings" | Add a friend |
| Error | `my_notifications()` throws | `notifications/error.tsx`: `h1` "Couldn't load your notifications", line, **Try again** (`reset()`), as F2 | Try again |
| Marking all | Mark all read submitted | button `aria-disabled`, label "Marking…"; status "Marking…" | none |
| Marked all | action ok | page re-renders: no dots, weight 400, button gone; status "All notifications marked read."; nav dot gone (layout revalidated); focus to `h1` | n/a |
| Mark error | action returns error | rows unchanged; alert | Mark all read again |
| Offline | `navigator.onLine === false` at submit, or the request rejects | nothing sent; alert | try again when connected |
| Offline load | navigation fails | the service worker offline page (4.6) | Try again |
| Without JavaScript | Mark all read is a `<form>` POST | page re-renders with the result | n/a |

### 3.2 Open route `/notifications/open/<id>`

No screen of its own.

| Case | Result |
|---|---|
| Own row, valid uuid | `mark_notifications_read(id)`, then redirect to its `target_path` (`/friends`, `/boards`, `/boards/<id>`) |
| Already read | redirect to the target; first read time kept |
| Non-uuid, another member's id, or a row that no longer exists (invite cancelled, member left) | redirect to `/notifications`, nothing marked, no message (§10 Q3) |
| Any query string (`?next=…`) | ignored |
| Mark-read fails | still redirect to the target (reading is what matters; the row stays unread) |
| Signed out | proxy → `/login` (as every app route) |

### 3.3 Nav dot

| State | Trigger | What shows |
|---|---|---|
| Unread | ≥ 1 unread row | dot on the Sidebar item and the top-bar bell; names end ", unread" |
| None | 0 unread | no dot; name "Notifications" |
| Read failed | the layout's unread read fails (fail-soft, as the Friends badge) | no dot |

### 3.4 App badge

On `/notifications` mount, a small client effect calls `navigator.clearAppBadge?.()` inside `try`/`catch` (the N3
worker sets the badge on push). Not supported → nothing. It runs on every list visit, read or not: the learner has
seen what is new. It is not cleared by the open route (a server redirect cannot reach the device API).

### 3.5 Board mute switch

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Not muted (default) | no mute row | switch off; subtitle `muteOffSub` | mute |
| Muted | mute row exists | switch on; subtitle `muteOnSub` | unmute |
| Saving | submitted | optimistic flip, dashed track, `aria-disabled`; status "Saving…" | none |
| Saved | ok | status `muted` / `unmuted` | n/a |
| Save error | action error (incl. not a member any more) | switch reverts; alert | tap again |
| Offline | offline at submit, or the request rejects | not sent or reverted; alert | tap again when online |
| Load error | mute read fails | switch native `disabled`, shown off; neutral subtitle; alert | reload the page |
| Board closed | `closed` | row not rendered | n/a |

## 4. Interactions

- **Row tap, Enter:** full navigation to `/notifications/open/<id>` (plain `<a>`), then the redirect. Back from the
  target returns to the list, re-rendered with that row read.
- **Mark all read:** `<form>` posting to `markAllNotificationsReadAction` (`getUser()`, then
  `mark_notifications_read(null)`, then `revalidatePath('/', 'layout')`). Works without JavaScript. With JavaScript:
  `useActionState`, offline check before submit (E2), no optimistic change (F2: rows change when the server answers).
  On success focus moves to the `h1` because the button is gone.
- **Mute switch:** `<form>` with a hidden `muted` field holding the next value (`"true"` / `"false"`) and the Board
  id, posting to identity's `setBoardMuted` through a challenges action; `useActionState` + `useOptimistic`, revert on
  error or offline, focus stays on the switch, Options stays open. The switch lives in the Options disclosure, which
  needs JavaScript to open, so the no-JavaScript path is not reachable; the form shape is kept for parity with
  `ShareDefaultSwitch`. Server: Zod uuid and boolean, `getUser()`, insert or delete the caller's mute row (RLS checks
  membership), `revalidatePath` of the Board page.
- **Undo:** mute is a toggle, tap again; Mark all read has no undo (reading is not destructive and the rows stay).
- **Motion:** switch knob 120 ms (E2), removed by the global reduced-motion rule. No transition on rows or the dot.

## 5. Copy

List strings in `NOTIFICATION_LIST_COPY` (`src/domains/identity/domain/notification-list.ts`); mute strings in
`BOARD_MUTE_COPY` (identity, exported; the challenges row renders them). Keys are suggestions; strings are fixed.

**Row sentences** come from the same function the push uses. Move the body map in `notification-text.ts` into an
exported `notificationBody(kind, actorName, boardName)` that `notificationPayload` calls, so the lock screen and the
list can never drift:

| Kind | Sentence |
|---|---|
| `friend_request` | *actor* sent you a friend request |
| `friend_accepted` | *actor* accepted your friend request |
| `board_invite` | *actor* invited you to *Board* |
| `board_shot` | *actor* posted a shot to *Board* |

*actor* is `actor_name` as returned (Display name, Username, or "A member"). No trailing full stop, as the push.

**Time** (`relativeTime(createdAt, now)`, pure, no time zone needed):

| Age | String |
|---|---|
| under 1 minute | Just now |
| 1–59 minutes | 1 min ago · *n* min ago |
| 1–23 hours | 1 hour ago · *n* hours ago |
| 1–6 days | 1 day ago · *n* days ago |
| 1–4 weeks (7–34 days) | 1 week ago · *n* weeks ago |
| 35 days to 11 months | 1 month ago · *n* months ago (30-day months) |
| 12 months and more | 1 year ago · *n* years ago |

| Key | Where | String |
|---|---|---|
| `title` | `<title>` | Notifications · Photo Academy |
| `heading` | `h1` | Notifications |
| `markAll` | button | Mark all read |
| `marking` | button and status | Marking… |
| `markedAll` | status | All notifications marked read. |
| `markError` | alert | Couldn't mark your notifications read. Try again. |
| `markOffline` | alert | You're offline, so nothing was marked read. Try again when you're connected. |
| `unread` | visually hidden, start of an unread row's link | Unread: |
| `emptyLine` | empty state, 15 px 500 `--fg` | Nothing here yet. |
| `emptyLead` | empty state lead | When someone sends you a friend request, invites you to a Board or posts a shot to one of your Boards, it shows up here. |
| `addFriend` | empty link | Add a friend |
| `settings` | footer and empty link | Notification settings |
| `errorHeading` | error page `h1` | Couldn't load your notifications |
| `errorLine` | error page | Check your connection, then try again. |
| `retry` | error page button | Try again |
| `navLabel` | nav item and bell name | Notifications |
| `navUnread` | visually hidden suffix | , unread |
| `muteLabel` | Board switch | Mute notifications |
| `muteOffSub` | subtitle, not muted | You get a notification when another member posts a shot here. |
| `muteOnSub` | subtitle, muted | Muted. New shots here still show in your notifications list. |
| `muteUnknownSub` | subtitle, load error | Stops notifications for new shots on this Board. |
| `saving` | status | Saving… |
| `muted` | status | Saved. This Board is muted. |
| `unmuted` | status | Saved. You'll get notifications for this Board. |
| `muteError` | alert | Couldn't save your mute setting. Try again. |
| `muteOffline` | alert | You're offline, so your mute setting wasn't saved. Try again when you're connected. |
| `muteLoadError` | alert | Couldn't load your mute setting. Reload the page to try again. |

No counts are invented; nothing on the page shows a number other than the real ages.

## 6. Accessibility

- **Page:** one `h1`; the list is a `<ul aria-labelledby>` the `h1`. Each `<li>` holds the link and the `<time>`.
- **Row link name:** "Unread: apo sent you a friend request" (unread) or "apo sent you a friend request" (read). The
  time is read after it as plain text in the same list item. Icons, dot and chevron are `aria-hidden`.
- **Nav names:** Sidebar item and top-bar bell are named by their text content: "Notifications" or "Notifications,
  unread" (the bell's "Notifications" is visually hidden text, not `aria-label`, so it matches the Sidebar). Active
  page: `aria-current="page"`.
- **Live regions:** page `<p role="status" aria-atomic="true">` and `<p role="alert" aria-atomic="true">` after the
  actions row, always in the DOM, empty when idle. Mute row: its own pair inside the row (E2). The nav dot appearing
  or clearing is not announced; the page status says "All notifications marked read."
- **Switch:** `role="switch"`, `aria-checked` = muted, `aria-labelledby` the label, `aria-describedby` the subtitle;
  `aria-disabled` while saving, native `disabled` on load error.
- **Focus order:** `/notifications`: shell → `h1` (programmatic only) → Mark all read → rows top to bottom → Notification
  settings. Top bar: Friends → Notifications → Me. Sidebar: … Friends → Notifications → My shots …. Board Options
  panel: Invite link → Regenerate link → Members → Mute notifications → Close board / Leave board.
- **Targets:** rows ≥ 64 px full width; Mark all read 44 px; bell 44 × 44; switch 44 × 44; settings link 44 px high.
- **Not by colour alone:** unread = dot shape + weight 600 + "Unread:" in the name; nav unread = dot shape + ", unread";
  active bell = accent bar + `aria-current`; switch = knob position + subtitle words.
- **Zoom:** at 320 CSS px sentences wrap, the chevron stays right, the top bar fits (Friends 120 + bell 44 + Me 44).

Contrast (tokens from `src/app/tokens.css`, values as E2 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (sentences, labels, links) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (time, subtitles, icons, chevron) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--accent` dot on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |
| `--accent` active bell and bar on `--bg` | as the dot | | | | 3:1 |
| Switch tracks and knobs | as E2 §6 | | | | 3:1 |
| `--accent` focus ring on `--bg` | ≥ 5.1:1 | | | ≥ 6.6:1 | 3:1 |

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75): `Bell`, `BellOff`, `CheckCheck`, `UserPlus`, `UserCheck`, `Users`, `Image`,
  `ChevronRight`, `AlertCircle`.
- **New, identity:** `domain/notification-list.ts` (`NOTIFICATION_LIST_COPY`, `relativeTime`, row model mapping
  `my_notifications()` rows to `{ id, kind, sentence, href, unread, createdAt }` with `href` =
  `/notifications/open/<id>`); `notificationBody` in `notification-text.ts`; `server/` list read, unread check
  (`hasUnreadNotifications(): Promise<boolean>`, wrapped fail-soft in the layout), `markAllNotificationsReadAction`,
  `setBoardMuted`, `boardMuted(boardId)`; `ui/NotificationList.tsx`, `ui/BoardMuteSwitch.tsx` (client, switch CSS
  matching E2) and `BOARD_MUTE_COPY`, all exported from `identity/index.ts`
- **New, routes:** `notifications/{page,loading,error}.tsx`, `notifications/open/[id]/route.ts`
- **New, shell:** `_components/UnreadDot.tsx`; `nav.tsx` gains the Sidebar item and the top-bar bell; `layout.tsx`
  reads the unread flag in its `Promise.all`
- **Changed, challenges:** `BoardOptions` takes a `mute` slot (`ReactNode`) rendered between its two lists; the Board
  page composes `<BoardMuteSwitch>` into it, so challenges `ui/` never imports identity `ui/` files directly (the E2
  `shareSwitch` slot precedent)
- **Reused:** F2 page frame, list rules, ghost button, error page; U1 stretched-link row; B6 Options panel; E2 switch

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none; no day-group labels above the list.
- Breadcrumbs: none on `/notifications` (top-level nav destination, as `/friends`); the Board page keeps its own.
- Decorative monospace: none; times use Inter tabular numbers.
- Glass, backdrop blur, gradient text: none. The dot's `--bg` ring is a separation, not a glow.
- Craft floor: rows, not cards; no hero metric (a dot, not a big unread number); no modal; no coloured side border
  for unread; errors name the problem and the recovery; no grey text under 4.5:1.

## 9. Test hooks

Scope `status` / `alert` queries to the page `main` or the mute row (Next's route announcer is also `role="alert"`).
Transient "Marking…" / "Saving…" are not asserted in E2E.

| Hook | Query |
|---|---|
| Page heading | `getByRole('heading', { level: 1, name: 'Notifications' })`; title `Notifications · Photo Academy` |
| List | `getByRole('list', { name: 'Notifications' })` |
| Row | `getByRole('link', { name: 'Unread: apo sent you a friend request' })`, `href` `/notifications/open/<uuid>`; read rows without the prefix |
| Mark all read | `getByRole('button', { name: 'Mark all read' })`; absent when nothing is unread |
| Marked | status "All notifications marked read."; no link name starts "Unread:" |
| Empty | text "Nothing here yet."; `getByRole('link', { name: 'Add a friend' })` → `/friends` |
| Settings link | `getByRole('link', { name: 'Notification settings' })` → `/me#notifications` |
| Nav, laptop | in `getByRole('navigation', { name: 'Primary' })`: `getByRole('link', { name: 'Notifications, unread' })` or `'Notifications'` |
| Nav, phone | in `getByRole('banner')`: same names; after Mark all read the name is exactly `Notifications` |
| Open route | GET own id → 307 to `target_path` and row read; another member's id or `not-a-uuid` → `/notifications`, row unchanged; `?next=https://evil.example` ignored |
| Mute | in `getByRole('group', { name: 'Board options' })`: `getByRole('switch', { name: 'Mute notifications' })`, `aria-checked` `"false"` by default; status "Saved. This Board is muted." |
| Error page | `getByRole('heading', { name: "Couldn't load your notifications" })`, `getByRole('button', { name: 'Try again' })` |

Unit:

| File | Pins |
|---|---|
| `tests/unit/identity/notification-text.test.ts` (extended) | `notificationBody` equals each §5 sentence; `notificationPayload(...).body` equals `notificationBody(...)` |
| `tests/unit/identity/notification-list.test.ts` | `relativeTime` at 0 s, 59 s, 1 min, 59 min, 1 h, 23 h, 1 d, 6 d, 7 d, 34 d, 35 d, 364 d, 365 d, 730 d; row model: `href` built from `id` only (never `target_path`), `unread` = `read_at === null`, no other user id in the output; every §5 string verbatim |
| `tests/unit/identity/notification-list-ui.test.tsx` (DOM) | rows are `<a>` not prefetching links; `clearAppBadge` called once on mount and a missing API does not throw |
| `tests/unit/app/unread-dot.test.tsx` | `true` renders ", unread"; `false` and `null` render nothing |

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Icon-only bell in the phone top bar.** The nav rule says icon plus label; a labelled link does not fit at 320 px
   beside Friends and Me. Default: icon-only with visually hidden text (the Me monogram precedent). Alternative: move
   the bell onto Me as a row, or drop the visible "Friends" label too.
2. **Journey step 6 wording.** It says the dot shows "until she opens the list"; the AC says it clears after Mark all
   read. Default: the AC (dot = unread rows exist); opening the list clears only the app badge. Marking everything read
   on list open would make "unread" styling pointless.
3. **Gone targets are silent.** A tap on a push for a cancelled invite lands on `/notifications` with no message.
   Default: accept (the row is gone from the list too). Follow-up: `?gone=1` with "That notification is no longer
   available."
4. **No pagination.** `my_notifications()` has no limit, so the page renders every row. Default: accept for a 4–5
   person group; add a limit (for example the newest 100) if the list grows.
5. **Mute needs JavaScript.** It sits in the Options disclosure, which needs JavaScript to open. Default: accept, as
   every other Options row. Alternative: a standalone row under the wall.
6. **Mute while Board shots are off in Me.** The switch still shows and saves; it is just redundant. Default: no extra
   copy.
