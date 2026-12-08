# F2 Friends page, nav entry and request badge — design spec

## 1. Subtask and sources

- Blueprint: [261017c_friends.md, F2](../../planning/completed/261017c_friends.md), "Friends page, nav entry and request
  badge"; §1 Constraints; gates G1, G2, G4 (amended 2026-10-18: decline is undoable), G5, G8, G9; learner journey
  §3.2 steps A1–A5, §3.3 steps B1–B4, §3.6 step E2
- Data contract (F1): `my_friends()` returns `username`, `display_name`, `state` in `friend | incoming | requested |
  declined`, `since`; `display_name` is set for `friend` and `incoming` only. `send_friend_request` returns `sent`,
  `not_found`, `self`, `already_friends`, `already_requested`, `accepted`, or raises `53400`.
  `respond_friend_request`, `undo_decline`, `remove_friend` raise `P0001 friend_request_invalid` for anything that is
  not the caller's to change. `incoming_friend_request_count()` feeds the badge. **No user id reaches the client.**
- Mockups: [01-navigation.html](../mockups/01-navigation.html) (nav A: sidebar items, top bar, tab bar) and
  [05-learn-home-me.html](../mockups/05-learn-home-me.html) (Me section rhythm). No mockup shows Friends; the page
  follows the nearest approved patterns: B4's `/boards` list and field styles, B6's Members rows and inline confirm,
  N3's toggle states and "section only when it has rows" rule, E4's Me link
- Prior specs extended, not restyled: [4.3-app-shell.md](4.3-app-shell.md), [B4-board-create-join.md](B4-board-create-join.md),
  [B6-board-page.md](B6-board-page.md), [N3-bookmarks.md](N3-bookmarks.md), [L8-my-shots.md](L8-my-shots.md),
  [E4-admin-review.md](E4-admin-review.md), [4.6-offline.md](4.6-offline.md)
- [PRODUCT.md](../../../PRODUCT.md) principles 1–3; [glossary](../../engineering/glossary.md): Username, Display name
  (F1 widens it to "co-members and friends"), Invite code, Friend, Friend request (added by F1)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec (the Blueprint did not pin them):

- `/friends` is a **top-level page**: no breadcrumbs (like `/boards`), reached from the sidebar, the top bar and Me.
- **Each list section renders only when it has rows** (N3 rule). When all four are empty, the empty lead shows under
  the `h1`, before the form (B4 `/boards` precedent).
- **One page status region**, visible, directly under the Add a friend form. It carries every success line (send and
  row actions) and the "already changed" line. Errors render next to the control that caused them (`role="alert"`).
- **No optimistic updates** (N3, B6): a row changes when the server answers and the page refreshes.
- **Withdraw needs no confirm** (a request can be sent again); **Remove confirms inline** (B6 pattern).
- **Friends and Requested are sorted by username A–Z**; Requests and Declined newest `since` first. Requested cannot use
  `since`: a decline moves it, so a declined row would jump and show the requester the decline (G4). `since` is also
  never passed to client components.
- Status strings end with a full stop, like every other status line in the app (§5).

## 2. Layout

Mobile-first. Shell, `h1` sizes (36 px phone, 46 px from 768 px) and main padding come from 4.3. One column,
left-aligned, **max 560 px** at every width (B6 Members). Light and dark differ only by tokens.

### 2.1 `/friends`

DOM order = visual order = focus order:

1. `h1` "Friends" (`tabIndex={-1}`, focus target when a list empties)
2. Empty lead (only when there are no rows at all)
3. **Add a friend** section: `h2`, label, input, **Send request**, help line, form alert
4. Page status region
5. **Requests** section (`incoming` rows)
6. **Declined** section (`declined` rows), with its helper line
7. **Friends** section (`friend` rows)
8. **Requested** section (`requested` rows)

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Empty lead | `.lead` 15 px `--muted`, 16 px under `h1`, max 56ch | 16 px | 16 px |
| Add a friend | 24 px under `h1` (or the lead); `h2` Instrument Serif 24 px | `h2` 26 px | `h2` 26 px |
| Label | "Username", 13 px Inter 500 `--muted`, 8 px above the input (B4 field label) | same | same |
| Input + button | stacked: input full width 48 px; **Send request** full width 48 px, 8 px below | one row: input `flex: 1`, button auto width, both 44 px, 8 px gap | same as tablet |
| Help line | 13 px `--muted`, 8 px under the input row, max 56ch | same | same |
| Form alert | 13 px `--fg` with `AlertCircle` 16 px, 8 px under the help line; no height when empty | same | same |
| Status line | 14 px `--fg`, `Check` 16 px before success text; 16 px under the form; no height when empty | same | same |
| List section | 32 px above each section; `h2` 24 px, 12 px below it | `h2` 26 px | `h2` 26 px |
| List | `<ul>`, 1 px `--line` top rule, rows divided by 1 px `--line` | same | same |
| Row | see 2.2 | see 2.2 | see 2.2 |

The input follows B4: 1 px `--muted` border, 10 px radius, 12 px side padding, 16 px text (stops iOS zoom), `--bg`
fill, `--fg` text. **Send request** is the primary button: `--accent` fill, `--bg` text, 15 px 600, 10 px radius,
`UserPlus` 18 px before the label.

### 2.2 Rows

Row: min 64 px, 12 px vertical padding. The **name** is one text run, 15 px, wrapping with `overflow-wrap: anywhere`
(never truncated): the username in Inter 500 `--fg`; when a display name is shown, then " · " and the display name in
Inter 400 `--muted`. Display names render as text, never HTML.

| Row kind | Name shown | Phone 390 px | Tablet 768 px and laptop 1440 px |
|---|---|---|---|
| Requests (`incoming`) | `username · Display name` (or `username`) | name, then 8 px below a row of **Accept** (primary) and **Decline** (ghost), each half width, 48 px | name left; Accept and Decline right, auto width, 44 px, 8 px gap |
| Declined (`declined`) | `username` | name left; **Undo** (ghost, `Undo2` 18 px) right, 44 px | same |
| Friends (`friend`) | `username · Display name` (or `username`) | name left; **Remove** (ghost, `UserMinus` 18 px) right, 44 px | same |
| Requested (`requested`) | `username` | name left; **Withdraw** (ghost, `X` 18 px) right, 44 px | same |

- Ghost button (B4/B6): 1 px `--muted` border, 10 px radius, `--fg` text 15 px 500, no fill, 0 14 px padding.
- A single-action row is `display: flex; align-items: center; gap: 12px`; the name takes `flex: 1; min-width: 0`.
- **Declined helper line**, between its `h2` and the list: 13 px `--muted`, max 56ch.
- **Inline remove confirm** (B6): replaces the Remove button and sits under the name, full row width: confirm text
  15 px `--fg` (max 48ch), then **Remove friend** (Ink primary: `--fg` fill, `--bg` text) and **Cancel** (ghost). Phone:
  half width each, 48 px; from 768 px: auto width, 44 px. DOM order: Remove friend, Cancel.
- **Row alert**: 13 px `--fg` with `AlertCircle` 16 px, 8 px under the row's buttons, inside the row.

`display_name` is ignored by the page model for `requested` and `declined` rows even if a value arrives (F1 contract),
so those rows always show the username alone. No user id, email or `since` date is rendered.

### 2.3 Nav (G8)

**Laptop (≥ 1024 px), sidebar.** One new item **Friends** directly after Boards: Learn · Spin · Boards · Friends ·
My shots. Same `.item` geometry (44 px, 18 px icon, 14 px label), icon `UserPlus`. When the incoming count is above
zero, a `CountBadge` sits at the right end of the item (`margin-left: auto`). The tab bar does **not** get this item
(no fifth tab): Friends is a sidebar-only entry, so it is not added to the shared `ITEMS` list that both bars map.

**Phone and tablet (< 1024 px), top bar.** The top bar's right side becomes: **Friends** link, then the Me monogram
link, 4 px gap. The Friends link is 44 px high, 0 10 px padding, `UserPlus` 20 px, then the visible label "Friends"
(14 px 500), then the `CountBadge` when the count is above zero. Inactive: `--muted` icon and label; active on
`/friends`: `--accent`, weight 600, `aria-current="page"` (4.3 active rule; the label weight and `aria-current` carry
it, not colour alone). The label is always visible (nav rule: icon plus label). At 320 px the link is about 120 px
wide and fits beside the 44 px Me link.

**Me (`/me`).** A **Friends** row directly under the `h1`, before the settings grid, max 560 px: a `next/link` to
`/friends`, 56 px high, 1 px `--line` border, 10 px radius, 0 14 px padding; `UserPlus` 18 px, label "Friends" 15 px
500 `--fg`, then the `CountBadge` (when > 0), then `ChevronRight` 18 px `--muted` at the right end. 24 px below the
`h1`. It sits on top so phone users find it without scrolling past the settings boxes.

### 2.4 `CountBadge`

Inline pill, never overlapping an icon: min-width 20 px, height 20 px, 0 6 px padding, radius 10 px, `--accent` fill,
`--bg` text, Inter 12 px 600, tabular figures, centred. 8 px left gap from the label. Shows the number as is (the group
is 4–5 people). Hidden entirely (not rendered) at zero and when the count could not be read.

## 3. States

### 3.1 Page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Empty | `my_friends()` returns no rows | `h1`, empty lead, Add a friend form; no list sections | Send request |
| Default | ≥ 1 row | `h1`, form, each non-empty section in order | per row, or Send request |
| Incoming only | only `incoming` rows | form, Requests | Accept |
| Loading | navigation pending | `friends/loading.tsx`: `h1` bar 140 × 36, label bar 80 × 13, input bar 100% × 48 (44 from 768), button bar 100% × 48 (phone) / 140 × 44, three 64 px row bars; `--line` fill, static | none |
| Error | `my_friends()` throws | `friends/error.tsx`: `h1` "Couldn't load your friends", line, **Try again** (`reset()`) | Try again |
| Offline navigation | no network | 4.6 offline page | as 4.6 |
| Signed out | no session | proxy redirects to `/login`; the page never renders | Sign in |

Private vs shared: nothing on this page is a Shot. The help line says what a friend sees (G2).

### 3.2 Add a friend form

The client normalises with `parseUsername` (trim, lower-case) before sending; the echo in every message is the
normalised username, never the raw input.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Idle | page load | empty input, Send request, help line | Send request |
| Empty submit | Send request with an empty field | form alert "Enter a username."; `aria-invalid`; focus on the input; nothing sent | type, then Send request |
| Invalid | `parseUsername` fails (e.g. `a`, 21 characters, `ann@x`, lookalike letters) | form alert "Use 3 to 20 letters, numbers or underscores."; `aria-invalid`; focus on the input; nothing sent | fix, then Send request |
| Submitting | valid submit | button "Sending…", `aria-disabled`; input `readOnly`; form `aria-busy="true"`; repeat presses ignored | wait |
| Sent | `sent` | status "Request sent to ben."; input cleared, focus stays in it; row appears under Requested | none |
| Accepted | `accepted` (they had already asked you, or you had declined them, DL-0052) | status "You and ben are friends."; input cleared; row under Friends | none |
| Already friends | `already_friends` | status "You and ben are already friends."; input cleared | none |
| Already requested | `already_requested` (also a repeat after a silent decline, G4) | status "You already sent ben a request."; input cleared | none |
| Not found | `not_found` | form alert "No member with that username. Check the spelling."; `aria-invalid`; input kept; focus on the input | fix, then Send request |
| Self | `self` | form alert "That's your own username. Enter a friend's username."; `aria-invalid`; input kept; focus on the input | fix |
| Rate limit | `53400` (30 lookups an hour, or 20 requests waiting) | form alert "You've sent too many requests for now. Try again in an hour, or withdraw one you no longer need."; input kept | wait |
| Error | `server_error`, `forbidden` | form alert "Couldn't send the request. Try again in a moment."; input kept | Send request |
| Signed out | `unauthenticated` | form alert "You're signed out. Sign in, then try again." with link **Sign in** (`/login?next=/friends` if allowlisted, else `/login`) | Sign in |
| Offline | `navigator.onLine` false at submit, or the action fetch rejects | form alert "You're offline, so the request wasn't sent. Try again when you're back online."; input kept; nothing queued (requests are online only, like B4 boards) | Send request |

Any new submit clears the previous alert and status first.

### 3.3 Rows

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Request | `incoming` row | name, Accept, Decline | Accept |
| Declined | `declined` row | name, Undo | Undo |
| Friend | `friend` row | name, Remove | Remove |
| Requested | `requested` row (also a request the other person declined: silent, G4) | name, Withdraw | none |
| Pending | any row action in flight | the pressed button reads "Accepting…", "Declining…", "Undoing…", "Removing…" or "Withdrawing…"; every button in that row `aria-disabled`; other rows stay usable | wait |
| Accepted | Accept succeeds | refresh: row leaves Requests and appears under Friends; status "You and anna are friends."; badge count drops | none |
| Declined now | Decline succeeds | row leaves Requests and appears under Declined; status "You declined anna's request. Undo it under Declined."; badge count drops | Undo |
| Undone | Undo succeeds | row leaves Declined and appears under Requests; status "anna's request is back under Requests."; badge count rises | Accept |
| Confirm remove | Remove | inline confirm "Remove anna as a friend? You can send a new request later. Boards you share don't change." with Remove friend and Cancel; focus on Cancel | Remove friend |
| Removed | Remove friend succeeds | row gone; status "You and anna are no longer friends." | none |
| Withdrawn | Withdraw succeeds | row gone; status "Request to ben withdrawn." The same result and copy whether the other person left it pending or declined it (G4 silence) | none |
| Already changed | `friend_request_invalid` / `invalid` (they withdrew, it was answered on another device, a forged username) | refresh; the row shows its real state or is gone; status "This has already changed. The list is now up to date." | none |
| Row error | `server_error`, `forbidden` | row alert "Couldn't save that. Try again in a moment."; buttons re-enabled | same button |
| Row signed out | `unauthenticated` | row alert "You're signed out. Sign in, then try again." with link **Sign in** | Sign in |
| Row offline | `navigator.onLine` false, or the call rejects | row alert "You're offline. Try again when you're back online."; nothing queued | same button |

### 3.4 Nav and Me

| State | Trigger | What shows |
|---|---|---|
| No requests | count 0 | Friends item, top-bar link and Me row with no badge; name "Friends" |
| One request | count 1 | badge "1"; name "Friends, 1 request" |
| Several | count n ≥ 2 | badge "n"; name "Friends, n requests" |
| Count failed | `incomingFriendRequestCount()` throws | no badge, name "Friends"; the layout renders as normal (fail-soft, `openBoards()` pattern, DL-0054) |
| Active | pathname `/friends` | sidebar item and top-bar link active (`aria-current="page"`); the badge stays while requests remain |

## 4. Interactions

- **Send request** is a real `<form>` posting to `sendFriendRequestAction` via `useActionState` (DisplayNameField
  pattern: works before hydration, client check first, offline check in `onSubmit`, `unstable_rethrow` then
  `offline` on a rejected call). Enter in the input submits. Input attributes: `name="username"`, `type="text"`,
  `autocomplete="off"`, `autocapitalize="none"`, `autocorrect="off"`, `spellcheck={false}`, `enterkeyhint="send"`; no
  `maxLength` (the trailing-space case must reach `parseUsername`).
- **Row actions** are one small `<form>` each with a hidden `username` input (the only identifier on the page) and one
  submit button: Accept and Decline post `respondFriendRequestAction` with `accept` `true` / `false`; Undo posts
  `undoDeclineAction`; Remove friend and Withdraw post `removeFriendAction`. Each action revalidates `/friends` and the
  layout, so the badge updates on the same response.
- **Focus after a row leaves its list** (Accept, Decline, Undo, Remove friend, Withdraw, Already changed): before the
  call the client records the row's list and neighbours by username; after the refresh focus moves to the first
  button of the **next** row in the same list, else the **previous** row's, else the `h1`. It never follows the row
  into another section. The status line announces the result either way.
- **Remove confirm:** Remove swaps in the confirm block in place and focuses **Cancel** (safe choice). **Cancel** or
  Escape (while focus is inside the confirm) restores the Remove button and focuses it. Opening another row's confirm
  closes the first. While pending, Escape is ignored.
- **Errors** clear on the next press of the same control or a new submit.
- **Sign in** links in alerts go to `/login` (with `next=/friends` only if the login `next` allowlist accepts it;
  otherwise plain `/login`).
- **Without JavaScript:** every form posts natively and the page reloads in the new state; focus moves need JS.
- **Motion:** none. Rows appear and disappear without transition; nothing to reduce under `prefers-reduced-motion`.
- **Undo:** Decline has Undo (Declined section, G4). Remove has none: the confirm says how to come back (a new
  request). Withdraw has none: send the request again.
- **Keyboard paths**
  - Laptop: Skip → Learn → Spin → Boards → Friends → My shots → Post shots → Up next → Me → page.
  - Phone and tablet: Skip → Friends → Me → page → tab bar.
  - Page: Username → Send request → [Sign in] → each Requests row: Accept → Decline → each Declined row: Undo → each
    Friends row: Remove → [Remove friend → Cancel] → each Requested row: Withdraw.
  - Me: Friends row is the first stop in `main`.

## 5. Copy

Constants live in `src/domains/identity/domain/friends-page-model.ts` as `FRIENDS_PAGE_COPY` (status outcome strings
may live in F1's `FRIENDS_COPY` in `domain/friends.ts`; either way they equal this table). *ben* and *anna* stand for
the row's or the normalised input's username. Plurals: "1 request" / "*n* requests". The test-writer asserts these
verbatim.

| Key (suggested) | Where | String |
|---|---|---|
| `title` | `<title>` | Friends · Photo Academy |
| `heading` | `h1` | Friends |
| `empty` | empty lead | No friends yet. Add a friend by their username. They need a Photo Academy account first; ask the owner for the invite code. |
| `addHeading` | form `h2` | Add a friend |
| `usernameLabel` | input label | Username |
| `send` | button | Send request |
| `sending` | button, pending | Sending… |
| `help` | help line | Friends see your username and name on boards, nothing else. You can remove a friend at any time. |
| `sent` | status | Request sent to *ben*. |
| `accepted` | status (send `accepted`, and Accept) | You and *ben* are friends. |
| `alreadyFriends` | status | You and *ben* are already friends. |
| `alreadyRequested` | status | You already sent *ben* a request. |
| `empty input` | form alert | Enter a username. |
| `invalid` | form alert | Use 3 to 20 letters, numbers or underscores. |
| `notFound` | form alert | No member with that username. Check the spelling. |
| `self` | form alert | That's your own username. Enter a friend's username. |
| `rateLimited` | form alert | You've sent too many requests for now. Try again in an hour, or withdraw one you no longer need. |
| `sendError` | form alert | Couldn't send the request. Try again in a moment. |
| `signedOut` | form and row alert | You're signed out. Sign in, then try again. |
| `signIn` | link in alert | Sign in |
| `sendOffline` | form alert | You're offline, so the request wasn't sent. Try again when you're back online. |
| `requestsHeading` | `h2` | Requests |
| `declinedHeading` | `h2` | Declined |
| `declinedHelp` | Declined helper line | They aren't told you declined. Undo puts a request back under Requests. |
| `friendsHeading` | `h2` | Friends |
| `requestedHeading` | `h2` | Requested |
| `nameSeparator` | row name | *username* · *Display name* (U+00B7 with a space each side); *username* alone when there is no display name |
| `accept` / `accepting` | button | Accept / Accepting… |
| `decline` / `declining` | button | Decline / Declining… |
| `undo` / `undoing` | button | Undo / Undoing… |
| `remove` / `removing` | button | Remove / Removing… |
| `withdraw` / `withdrawing` | button | Withdraw / Withdrawing… |
| `removeConfirm` | inline confirm text | Remove *anna* as a friend? You can send a new request later. Boards you share don't change. |
| `removeFriend` | confirm button | Remove friend |
| `cancel` | confirm button | Cancel |
| `acceptedStatus` | status after Accept | You and *anna* are friends. |
| `declinedStatus` | status after Decline | You declined *anna*'s request. Undo it under Declined. |
| `undoneStatus` | status after Undo | *anna*'s request is back under Requests. |
| `removedStatus` | status after Remove friend | You and *anna* are no longer friends. |
| `withdrawnStatus` | status after Withdraw | Request to *ben* withdrawn. |
| `changed` | status, stale or forged row action | This has already changed. The list is now up to date. |
| `rowError` | row alert | Couldn't save that. Try again in a moment. |
| `rowOffline` | row alert | You're offline. Try again when you're back online. |
| `errorHeading` | error page `h1` | Couldn't load your friends |
| `errorLine` | error page line | Something went wrong loading Friends. Try again. |
| `retry` | error page button | Try again |
| `navLabel` | sidebar, top bar, Me row visible label | Friends |
| `navName(0)` | link accessible name, count 0 or failed | Friends |
| `navName(1)` | link accessible name | Friends, 1 request |
| `navName(n)` | link accessible name | Friends, *n* requests |

Accessible names of row buttons (visible text first, WCAG 2.5.3):

| Button | Accessible name |
|---|---|
| Accept | Accept *anna* |
| Decline | Decline *anna* |
| Undo | Undo decline for *anna* |
| Remove | Remove *anna* |
| Remove friend (confirm) | Remove friend *anna* |
| Cancel (confirm) | Cancel |
| Withdraw | Withdraw request to *ben* |

No user ids, emails, `since` dates, counts beyond the badge, error codes or apology words on screen. No username is
written to logs; the status line is the only echo.

## 6. Accessibility

- **Structure.** One `h1`. Each block is `<section aria-labelledby>` its `h2`: regions "Add a friend", "Requests",
  "Declined", "Friends", "Requested". Each list is `<ul aria-labelledby>` the same `h2`. The `h1` has `tabIndex={-1}`
  for the empty-list focus move (no ring on programmatic focus: `:focus:not(:focus-visible)`).
- **Form.** `<form aria-labelledby="friends-add-heading">`. Input `<label for>` "Username"; `aria-describedby` = help
  line id, plus the alert id when an alert shows; `aria-invalid="true"` for empty, invalid, not found and self.
  Pending uses `aria-disabled` (focus stays) and `aria-busy` on the form.
- **Live regions.** One page `<p role="status" aria-atomic="true" id="friends-status">`, always in the DOM, empty at
  rest; it holds every success and the "already changed" line. Form errors: `<p role="alert" id="friends-form-alert">`,
  always in the DOM. Row errors: a `role="alert"` paragraph inside the row, rendered on error. Icons `aria-hidden`.
- **Names.** Row buttons per §5 table (`aria-label` that starts with the visible text). The inline confirm text has an
  id that **Remove friend** references with `aria-describedby`. Nav links: visible "Friends" plus, when the count is
  above zero, a visually hidden ", *n* request(s)"; the digit in the pill is `aria-hidden`. So the accessible name is
  "Friends" or "Friends, 2 requests" and always starts with the visible label. Top-bar and sidebar icons
  `aria-hidden`.
- **Current page.** `aria-current="page"` on the sidebar item and the top-bar link on `/friends` (only one is
  displayed per width; 4.3 rule). The Me row never carries it.
- **Focus.** Global 2 px `--accent` ring, 2 px offset; top-bar link `outline-offset: -2px` (4.3). Focus moves: §4.
- **Targets.** Input and every button 48 px on phone, 44 px from 768 px; top-bar Friends link 44 px high and ≥ 44 px
  wide; sidebar item 44 px; Me row 56 px; Sign in link padded to 44 px. The badge is not a separate target.
- **Not by colour alone.** Section headings name each state; the badge has a number and the name has words; active
  nav adds weight 600 and `aria-current`; errors carry an icon and words; success carries `Check` and words.
- **Reduced motion.** Nothing animates.
- **Zoom and reflow.** At 320 px and 200 % text: the form stacks, Accept and Decline stack if they no longer fit side
  by side, names wrap anywhere, the top bar keeps both links on one row; no horizontal scroll.

Contrast (tokens from `src/app/tokens.css`; ratios as B4 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (names, status, alerts, input text, confirm) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (display name, label, help, Declined helper, inactive nav) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Send request, Accept, `CountBadge` digits) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--accent` on `--bg` (active Friends label and icon) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--bg` on `--fg` (Remove friend) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` input and ghost borders | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

`--line` (list rules, Me row border) is never the only cue: rows hold text, the Me row holds a label and chevron.
In Ink dark the badge is a white pill with `#111` digits; in Ink light a black pill with white digits.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens, no
  hard-coded colours. Row hover tint reuses U1's `color-mix(in srgb, var(--fg) 4%, var(--bg))` on ghost buttons only.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `UserPlus` (nav item, top-bar link, Me row, Send request),
  `UserMinus` (Remove), `Undo2` (Undo), `X` (Withdraw), `ChevronRight` (Me row), `Check` (status), `AlertCircle`
  (alerts). All already in the approved set; `Undo2` is new to the app, same library and stroke.
- **New, `src/app/(app)/_components/`:** `CountBadge` (server-safe, props `count: number | null`, `one`, `other`
  nouns; renders the pill and the visually hidden ", *n* *noun*" or nothing). F4 reuses it on Boards ("Boards, 1
  invite").
- **Changed, shell:** `Sidebar` gains the Friends item after Boards with the badge (not via the shared `ITEMS` list);
  `TopBar` gains the Friends link before the Me link; both take `friendRequests: number | null` from `layout.tsx`.
  `/me` page renders the Friends row (`FriendsLink`, identity `ui/`, taking the badge as a slot so identity does not
  import the shell).
- **New, `src/domains/identity/domain/friends-page-model.ts`:** pure grouping (rows → ordered sections, A–Z for
  friends and requested, newest first for requests and declined, display name dropped for `requested` and `declined`), `rowName(row)`,
  `sendOutcomeMessage(outcome, username)`, `rowResultMessage(action, result, username)`, `requestCountName(n)`,
  `FRIENDS_PAGE_COPY`. No DOM, React, `next` or Supabase imports.
- **New, `src/domains/identity/ui/`:** `FriendsPage.tsx` (server, composes), `AddFriendForm.tsx` (client),
  `FriendRows.tsx` (client: row forms, inline confirm, focus moves), `friends.module.css`.
- **New routes:** `src/app/(app)/friends/{page,loading,error}.tsx`.
- **Reused:** B4 field label, input and ghost/primary button styles (copied into `friends.module.css`, not imported
  across contexts); B6 inline confirm geometry; `page.module.css` `.lead`, `.button`; DisplayNameField's
  `useActionState` + offline pattern; 4.3 `ActiveLink`.

## 8. Bans respected

- Emoji icons: none; Lucide line icons only, every nav icon with a visible "Friends" label.
- Kicker or eyebrow labels: none. "Username" is a form label above an input; sections start with their `h2`.
- Breadcrumbs: not needed; `/friends` is top level.
- Decorative monospace: none; usernames are Inter, the badge uses tabular figures.
- Glass and backdrop blur: none; no sheet or modal on this page.
- Gradient text: none; emphasis is weight and serif size.
- Craft floor: no cards as structure (rows with hairlines), no nested cards, no modal (remove confirms inline), no
  coloured side borders, no hero metric (the count is a small pill), skeletons not spinners, errors name the problem
  and the recovery, browser surfaces themed by the global tokens.

## 9. Test hooks

### Pure model — `tests/unit/identity/friends-page-model.test.ts`

- Grouping: mixed rows → sections in order Requests, Declined, Friends, Requested; empty sections omitted; no rows →
  `empty: true`.
- Order: Friends and Requested A–Z by username; Requests and Declined newest `since` first. Client row props carry no
  `since`.
- `rowName`: `{ username: 'anna', display_name: 'Anna', state: 'incoming' }` → "anna · Anna"; same with `friend`;
  `display_name: null` → "anna"; `state: 'requested'` or `'declined'` with a display name → "anna".
- `sendOutcomeMessage` for every outcome in §3.2 (including `53400` → `rateLimited`, `offline`, `unauthenticated`,
  `server_error`) returns the §5 string with the normalised username, and its kind (`status` or `alert`).
- `rowResultMessage` for each action × (`ok`, `invalid`, `server_error`, `unauthenticated`, `offline`).
- `requestCountName(0)` "Friends", `(1)` "Friends, 1 request", `(2)` "Friends, 2 requests", `(null)` "Friends".
- No output string matches a uuid pattern or contains `@users.invalid`.

### IDs for tests (component tests with `renderToStaticMarkup`, verifier by hand, F5 Playwright)

Element ids (stable, asserted in static markup):

| Id | Element |
|---|---|
| `friends-add-heading` | `h2` "Add a friend" |
| `friends-username` | the Username input |
| `friends-username-help` | help line |
| `friends-form-alert` | form `role="alert"` |
| `friends-status` | page `role="status"` |
| `friends-requests-heading` | `h2` "Requests" |
| `friends-declined-heading` | `h2` "Declined" |
| `friends-declined-help` | Declined helper line |
| `friends-list-heading` | `h2` "Friends" |
| `friends-requested-heading` | `h2` "Requested" |

Role and name queries:

| Hook | Query |
|---|---|
| Page heading | `getByRole('heading', { level: 1, name: 'Friends' })`; document title "Friends · Photo Academy" |
| Empty | text "No friends yet. Add a friend by their username. They need a Photo Academy account first; ask the owner for the invite code."; no `region` named Requests, Declined, Friends or Requested |
| Form | `getByRole('region', { name: 'Add a friend' })`; `getByRole('textbox', { name: 'Username' })` with accessible description containing the help line; `getByRole('button', { name: 'Send request' })`; pending `'Sending…'` with `aria-disabled="true"` |
| Help line | text "Friends see your username and name on boards, nothing else. You can remove a friend at any time." |
| Send results | `getByRole('status')` text equals the §5 string (e.g. "Request sent to ben."); errors `getByRole('alert')` (e.g. "No member with that username. Check the spelling.") and the input has `aria-invalid="true"` |
| Sections | `getByRole('region', { name: 'Requests' })`, `'Declined'`, `'Friends'`, `'Requested'`; lists `getByRole('list', { name: <same> })`; headings `getByRole('heading', { level: 2, name: <same> })` |
| Rows | `within(list).getByRole('listitem')` whose text is "anna · Anna" (incoming, friend) or "ben" (requested, declined) |
| Row buttons | `getByRole('button', { name: 'Accept anna' })`, `'Decline anna'`, `'Undo decline for anna'`, `'Remove anna'`, `'Withdraw request to ben'` |
| Remove confirm | after Remove: text "Remove anna as a friend? You can send a new request later. Boards you share don't change."; focused `getByRole('button', { name: 'Cancel' })`; `getByRole('button', { name: 'Remove friend anna' })`; `queryByRole('button', { name: 'Remove anna' })` null while open |
| Row error | `within(row).getByRole('alert')` text per §5 |
| Error page | `getByRole('heading', { level: 1, name: "Couldn't load your friends" })`; `getByRole('button', { name: 'Try again' })` |
| Sidebar (1440 px) | inside `getByRole('navigation', { name: 'Primary' })`: links in order Learn, Spin, Boards, `/^Friends/`, My shots; `getByRole('link', { name: 'Friends, 2 requests' })` href `/friends` |
| Top bar (390, 768 px) | inside `getByRole('banner')`: `getByRole('link', { name: /^Friends/ })` before `getByRole('link', { name: 'Me, <username>' })`; visible text "Friends"; Primary tab bar still has exactly Learn, Spin, Boards, My shots and the camera |
| Badge | count 0 or failed read: link name exactly "Friends" and no badge element; count 1: "Friends, 1 request" and visible "1" |
| Me row | `within(getByRole('main')).getByRole('link', { name: /^Friends/ })` href `/friends`, first link in `main` |
| Active | on `/friends`, the visible Friends link has `aria-current="page"` |
| Privacy | page markup contains no uuid (`/[0-9a-f]{8}-[0-9a-f]{4}-/`) and no `@users.invalid`; forms carry only a hidden `username` |
| Targets | at 390 px every button, the input and the top-bar Friends link have a bounding box ≥ 44 × 44 px |

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; the keyboard paths in §4,
including focus after Accept, Decline, Undo, Remove friend and Withdraw (next row, previous row, then `h1`).

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Withdraw on a silently declined request (needs F1's answer).** The requester sees a declined row as Requested and
   can press Withdraw. To keep the decline silent (G4), Withdraw must succeed with the same copy either way. But if
   `remove_friend` then deletes the declined row, the requester can send again and the decliner sees a fresh request,
   which undercuts "repeats are ignored". Default for this spec: same UI either way; F1 decides whether the row is
   deleted (simplest, re-spam bounded by the 30 lookups an hour) or kept and hidden from the requester's list.
2. **One copy for both `53400` causes.** The lookup limit and the 20-pending cap share an error code, so the alert
   covers both ("Try again in an hour, or withdraw one you no longer need."). If F1 raises distinct messages, split it.
3. **Icon `UserPlus`.** G8 offered `UserPlus` or `Users2`; `Users2` reads like Boards' `Users`, so this spec uses
   `UserPlus`, already used by Join board.
4. **Me row position.** Default: directly under the Me `h1`, above the settings, so phone users find it at once.
   Alternative: a box in the right column next to Admin (quieter, but last on phone).
5. **Full stops on status lines.** The Blueprint journey writes "Request sent to ben" and "You and anna are friends"
   without a full stop; this spec adds one to match every other status line. F1's `FRIENDS_COPY` must use the §5
   strings.
6. **Spec §7 and visual-direction.** The laptop nav list becomes Learn · Spin · Boards · Friends · My shots; F2's
   technical-writer step updates `visual-direction.md` and spec §7 (Blueprint F2 docs list).
