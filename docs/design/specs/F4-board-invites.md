# F4 Invite friends from the Board and answer invites — design spec

## 1. Subtask and sources

- Blueprint: [261017c_friends.md, F4](../../planning/completed/261017c_friends.md), "Invite friends from the Board and
  answer invites"; gates G3 (keep the invite link), G6 (creator only), G7 (re-invite a removed member), G9 (in-app
  counts only); learner journey §3.4 steps C1–C4, §3.5 steps D1–D4, §3.6 step E1 (keyboard, modal sheet)
- Data contract (F3): `board_invitable_friends(p_board_id)` returns `username`, `display_name`, `state` in
  `invitable | invited` (owner of an open, not swap-started board only); `invite_to_board` and `cancel_board_invite`
  take a username; `my_board_invites()` returns `board_id`, `board_name`, `inviter_username`, `inviter_display_name`,
  `created_at` (open, not swap-started boards only); `accept_board_invite` returns the board id or raises
  `P0001 board_invite_invalid`; `decline_board_invite`; `pending_board_invite_count()`. `42501` for a non-owner.
  **No user id reaches the client**; the only ids in markup are board ids, which already appear in board URLs.
- Prior specs extended, not restyled: [B4-board-create-join.md](B4-board-create-join.md) (invite sheet geometry,
  Share / Copy / Regenerate, `/boards` list, join copy), [B6-board-page.md](B6-board-page.md) (`boardActions`, §3.3
  visibility table, `?invite=regenerate`), [F2-friends-page.md](F2-friends-page.md) (row geometry, name format,
  `CountBadge`, status and row-alert pattern, focus after a row leaves, copy tone),
  [4.3-app-shell.md](4.3-app-shell.md), [4.6-offline.md](4.6-offline.md)
- Mockups: [01-navigation.html](../mockups/01-navigation.html) (nav A, tab bar),
  [03-spin-board.html](../mockups/03-spin-board.html) (board header, **Invite** ghost). No mockup shows the invite
  section or Board invites; they follow F2's rows and B4's sheet
- [PRD 05](../../prd/05-boards.md) (second join path, updated by F4); spec §7 (Boards list, invite sheet);
  [glossary](../../engineering/glossary.md): Board, Board member, Board code (UI "invite link"), Friend, Display name,
  Username; "Board invite" (added by F3) is the in-app invite, never called "invite link"
- Code read: `challenges/ui/InviteSheet.tsx`, `BoardList.tsx`, `boards.module.css`, `app/(app)/boards/page.tsx`,
  `boards/[id]/page.tsx` (`canInvite`, `?invite`), `app/(app)/_components/{nav,CountBadge}.tsx`, `shell.module.css`
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec (the Blueprint did not pin them):

- **The sheet's `h2` becomes "Invite *friends*"** and names the dialog. It heads the friends section, so there is no
  second heading for it. The link block gets an `h3` "Or share the invite link". B4's dialog name "Invite link" is
  superseded (B4 gets a "superseded in part by F4" note, Blueprint docs list).
- **One list, A–Z by username, rows change in place.** An invited friend stays in their position and swaps
  **Invite** for "Invited" and **Cancel**; nothing jumps, so focus has a stable place to land.
- **No optimistic updates** (F2, N3, B6): a row changes when the server answers and `router.refresh()` re-reads
  `board_invitable_friends`. The sheet stays open across the refresh (same route, `?invite` kept).
- **The inviter on `/boards` is named by display name, else username** ("from Anna", "from ben"): one name reads
  better in a sentence than F2's "anna · Anna" pair (Open question 1).
- **One visible status line on `/boards`**, outside the Invites section, so a stale or declined row can leave (and the
  section can disappear) without taking its message with it (F2 pattern).
- **Boards list gets an `h2` "Your boards" only while the Invites section shows,** so the rows are not read as part
  of Invites in the heading outline. With no invites the page is exactly B4/B6.

## 2. Layout

Mobile-first; shell, `h1` sizes and padding from 4.3; sheet geometry from B4 (phone bottom sheet full width, tablet
560 px centred bottom sheet, laptop centred dialog 480 px). Light and dark differ only by tokens.

### 2.1 Invite sheet (`?invite` on `/boards/[id]`, creator of an open board before the swap)

DOM order = visual order = focus order:

1. Visually hidden sheet `role="status"` (B4, unchanged position)
2. Header row: `h2` "Invite *friends*" (Instrument Serif 28 / 30 px, "friends" italic) and **Close** (`X`, 44 × 44)
3. Friends list `<ul>` (or the empty line, or the load-failed line)
4. Help line
5. 1 px `--line` rule, then `h3` "Or share the invite link"
6. B4 link block unchanged: URL box, **Share** / **Copy**, privacy line, **Regenerate link** and its inline confirm,
   regenerate alert

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Friends list | 16 px under the header; 1 px `--line` top rule, rows divided by 1 px `--line` | same | same |
| Row, invitable | min 64 px, 12 px vertical padding; name `flex: 1; min-width: 0` left, **Invite** right (auto width, 48 px) | **Invite** 44 px | same as tablet |
| Row, invited | name on its own line; 8 px below, "Invited" and **Cancel** side by side, half width each, 48 px | one line: name left, "Invited" then **Cancel** right, auto width, 44 px, 8 px gap | same as tablet |
| Row alert | 13 px `--fg` with `AlertCircle` 16 px, 8 px under the row's buttons, inside the row (F2) | same | same |
| Empty / failed line | 15 px `--fg`, 16 px under the header, max 48ch | same | same |
| Help line | 14 px `--muted` (B4 privacy line style), 12 px under the list or empty line | same | same |
| Link block heading | 24 px above: 1 px `--line` rule; `h3` 16 px below the rule, Inter 15 px 600 `--fg`, 12 px above the URL box | same | same |
| Link block | B4 §2 unchanged | B4 | B4 |

- **Name** (F2 §2.2): one text run, 15 px, `overflow-wrap: anywhere`, never truncated: username Inter 500 `--fg`,
  then " · " and the display name Inter 400 `--muted` when there is one.
- **Invite**: primary button (B4 `.btn.primary`: `--accent` fill, `--bg` text, 15 px 600, 10 px radius), `UserPlus`
  18 px before the label.
- **Invited**: a native `disabled` button, no border, no fill, `--muted` text 15 px 500, `Check` 18 px before the
  label. It is a state, not an action, so it leaves the tab order.
- **Cancel**: ghost button (1 px `--muted` border, `--fg` text 15 px 500, 0 14 px padding).
- The sheet body scrolls inside the dialog when the list is long (B4 zoom rule); the header row stays at the top of
  the scroll, it is not sticky.

The sheet never shows a user id, `since` date or member count. When the list grows past the viewport (more than about
five friends on a phone), the link block sits below the fold; that is intended (friends lead, G3 keeps the link as
fallback).

### 2.2 `/boards` with invites

DOM order = focus order: `h1` "Boards" (`tabIndex={-1}`) → [empty lead] → **New board** → page status line →
**Invites** section → [`h2` "Your boards"] → board list.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Header | B4 unchanged (`h1`, **New board** full width 48 px) | B4 (`h1` and **New board** on one row) | B4 |
| Status line | 14 px `--fg`, icon 16 px before the text (`Check` success, `AlertCircle` stale), 16 px under the header; no height when empty | same | same, max 720 px |
| Invites section | 24 px under the header (or the status line); `h2` "Invites" Instrument Serif 24 px, 12 px below it | `h2` 26 px; 32 px under the header | same as tablet, max 720 px |
| Invite list | `<ul>`, 1 px `--line` top rule, rows divided by 1 px `--line` | same | same |
| Invite row | min 64 px, 12 px vertical padding; text block, then 8 px below **Join** (primary) and **Decline** (ghost) half width each, 48 px | text left (`flex: 1; min-width: 0`), **Join** and **Decline** right, auto width, 44 px, 8 px gap | same as tablet |
| Row alert | inside the row, 8 px under the buttons (F2) | same | same |
| "Your boards" `h2` | 32 px above, Instrument Serif 24 px, 12 px below; only while Invites shows | 26 px | 26 px |
| Board list | B4/B6 unchanged | unchanged | unchanged |

**Invite row text**, one `<p>` that wraps naturally: the board name in Instrument Serif 20 px `--fg` (same as a board
row title; renders as text, never HTML), then " — from *Anna*" in Inter 15 px `--muted`. Its text content is
"Saturday walk — from Anna". The row is not a link: the invitee is not a member yet and cannot open the board.

### 2.3 Boards badge (nav)

`CountBadge` from F2, `count={boardInvites}`, `one="invite"`, `other="invites"`. Hidden (not rendered) at zero, null
or a failed read.

| Where | Phone 390 px (tab bar) | Tablet 768 px (tab bar) | Laptop 1440 px (sidebar) |
|---|---|---|---|
| Placement | on the Boards tab, absolutely placed to the right of the icon: top aligned with the icon, left edge at `calc(50% + 12px)` (icon is 20 px, centred), `margin-left: 0`; it never overlaps the icon or the label | same | at the right end of the Boards item (`.item .badge`, `margin-left: auto`), as Friends |
| Size | F2 pill unchanged: 20 px high, min 20 px wide, 12 px 600 tabular | same | same |
| Fit | 390 / 5 columns = 78 px per tab: icon 29–49 px, pill 51–71 px; fits with 7 px to spare for "1"–"9" | wider cells | n/a |

The pill does not change the tab's 56 px target or the active underline (`.tab.active::before`). The top bar is
unchanged (Boards is not in it).

## 3. States

### 3.1 Invite sheet — section

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default | `board_invitable_friends` returns rows | `h2`, rows A–Z (Invite or Invited + Cancel), help line, link block | Invite |
| All invited | every row `invited` | rows with Invited + Cancel, help line, link block | Share or Copy |
| Empty | no rows (no accepted friends, or every friend is already a member) | line "*Add friends* to invite them here." ("Add friends" is a link to `/friends`), help line, link block | Share or Copy |
| Friends read failed | the route's `board_invitable_friends` read throws (caught, fail-soft) | line "Couldn't load your friends. Close this and open Invite again."; help line; link block works | Share or Copy |
| No section, no sheet | non-owner, closed board, swap started (B6 `boardActions().invite` false) | no sheet at all; `?invite` ignored (B4, unchanged) | none |
| Inviting | Invite pressed | that button reads "Inviting…", `aria-disabled`; other rows usable; Share / Copy unaffected | wait |
| Invited | `invite_to_board` succeeds | refresh: row shows "Invited" (disabled) and **Cancel**; status "*ben* invited." | none |
| Cancelling | Cancel pressed | "Cancelling…", `aria-disabled` | wait |
| Cancelled | `cancel_board_invite` succeeds | refresh: row shows **Invite** again; status "Invite to *ben* cancelled." | Invite |
| Already changed | `board_invite_invalid` (unfriended, joined by link, invite cap reached) | refresh; the row shows its real state or is gone; status "Couldn't invite *ben*. The list is now up to date." | none |
| Not the creator | `42501` / `forbidden` | refresh; the page decides again (the sheet closes if the viewer may no longer invite); if still open, row alert "Only the board's creator can invite friends." | none |
| Board closed or swap started meanwhile | any action after close / Start the swap | the refresh re-runs `boardActions`; the sheet unmounts; focus to the `h1` (Invite is gone) | none |
| Row error | `server_error` | row alert "Couldn't save that. Try again in a moment."; buttons re-enabled | same button |
| Row signed out | `unauthenticated` | row alert "You're signed out. Sign in, then try again." with link **Sign in** | Sign in |
| Row offline | `navigator.onLine` false at press, or the call rejects | row alert "You're offline. Try again when you're back online."; nothing queued (invites are online only, like boards) | same button |
| Loading | n/a | the list is read by the route before the sheet renders (`?invite` navigation); `boards/[id]/loading.tsx` covers it. No skeleton inside the sheet | none |

B4's link-block states (Copied, Copy failed, Share failed, Confirm regenerate, Regenerating, Regenerated, Regenerate
error) are unchanged and share the sheet's status region.

### 3.2 `/boards` — Invites

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| No invites | `my_board_invites()` returns no rows | B4/B6 page unchanged: no Invites section, no "Your boards" `h2` | a row, or New board |
| Invites | ≥ 1 row | Invites section (newest `created_at` first), then `h2` "Your boards" and the list (or nothing more when there are no boards; the empty lead still shows under the `h1`) | Join |
| Joining | Join pressed | "Joining…", both buttons in that row `aria-disabled`; other rows usable | wait |
| Joined | `acceptBoardInviteAction` returns `{ ok, boardId }` | `router.push('/boards/<id>')`; the board page opens with the spin-mode target drawn (same as the link); route announcer reads the board title | none |
| Declining | Decline pressed | "Declining…", both buttons `aria-disabled` | wait |
| Declined | `decline_board_invite` succeeds | refresh: row gone; status "Invite to *Saturday walk* declined."; badge count drops | none |
| Stale | `board_invite_invalid` on Join (full, closed, swap started, friendship ended, creator changed) | refresh: row gone; status "This invite is no longer valid." with `AlertCircle`; badge count drops | none |
| Row error | `server_error`, `forbidden` | row alert "Couldn't join the board. Try again in a moment." (Join) or "Couldn't decline the invite. Try again in a moment." (Decline); buttons re-enabled | same button |
| Row signed out | `unauthenticated` | row alert "You're signed out. Sign in, then try again." with link **Sign in** | Sign in |
| Row offline | `navigator.onLine` false, or the call rejects | row alert "You're offline. Join the board when you're back online." (Join, B4 copy) or "You're offline. Try again when you're back online." (Decline); nothing queued | same button |
| Invites read failed | `my_board_invites()` throws (caught, fail-soft) | no Invites section; the board list renders as normal; no error page | none |
| Loading | navigation pending | `boards/loading.tsx` unchanged (invites are rare; no reserved skeleton block) | none |
| Offline navigation | no network | 4.6 offline page | as 4.6 |

Invites to closed or swap-started boards never reach the list (F3 filter). Private vs shared: nothing here is a Shot;
the sheet's help line and B4's join lead say who sees the board.

### 3.3 Boards badge

| State | Trigger | What shows |
|---|---|---|
| None | count 0 | no pill; name "Boards" |
| One | count 1 | pill "1"; name "Boards, 1 invite" |
| Several | count n ≥ 2 | pill "n"; name "Boards, n invites" |
| Count failed | `pendingBoardInviteCount()` throws | no pill, name "Boards"; layout renders as normal (fail-soft, DL-0054) |
| Active | pathname under `/boards` | B4 active style and `aria-current="page"`; the pill stays while invites remain |
| After Join / Decline | the action revalidates `/boards` and the layout (success only) | the count drops on the same response |
| After a stale Join | no server revalidation; the client's `router.refresh()` re-reads | the row leaves and the count drops after the refresh |

## 4. Interactions

- **Invite / Cancel** are one small `<form>` each with a hidden `username` input (no user id) and one submit button;
  the board id is bound server-side from the route props, as the sheet's `regenerate` action already is. Actions:
  `inviteFriendAction`, `cancelBoardInviteAction` (names are the implementer's call). Each authenticates, Zod-validates
  and revalidates the board path after a success only; the client calls `router.refresh()` after a success, a changed row or a forbidden.
- **Focus in the sheet** (modal, page inert; B4):
  - Open: **Invite** of the first invitable row when there is one; otherwise **Share** (or **Copy**) as B4;
    `?invite=regenerate` still focuses the confirm's **Cancel** (B6).
  - After Invite succeeds: that row's **Cancel** (the Invite button no longer exists and Invited is not focusable).
  - After Cancel succeeds: that row's **Invite**.
  - Already changed and the row is gone: next row's first button, else previous row's, else **Share** (or **Copy**).
  - Error: focus stays on the pressed button; the row alert is announced.
  - Close, Escape, backdrop: B4 unchanged (`router.replace(pathname)`, focus to **Invite** `#board-invite`).
- **Add friends** link (empty state): `next/link` to `/friends`; navigating away closes the sheet with the page.
- **Join** posts `acceptBoardInviteAction` (mirrors `joinBoardAction`: accept, then `drawSpinTargetForCaller`), with a
  hidden `board_id`. On `{ ok }`: `router.push('/boards/<id>')`. No optimistic removal.
- **Decline** posts `declineBoardInviteAction`; refresh.
- **Focus on `/boards` after a row leaves** (Decline, Stale): the client records the row's neighbours by board id
  before the call; after the refresh focus moves to **Join** of the next invite row, else the previous row's, else the
  `h1` "Boards" (`tabIndex={-1}`, no ring on programmatic focus). The status line announces the result either way.
- **Errors** clear on the next press of the same control.
- **No undo** for Decline: the creator can invite again (the friend shows as invitable once more, F3). No undo for
  Cancel: press Invite again.
- **Motion:** none. Rows change and leave without transition; nothing to reduce. The sheet keeps B4's 160 ms rise
  (off under `prefers-reduced-motion`).
- **Keyboard paths**
  - Sheet: Close → each row: Invite, or Cancel → [Add friends] → Share → Copy → Regenerate link → [Regenerate →
    Cancel]. Tab wraps inside the dialog.
  - `/boards`, laptop: Skip → sidebar (Learn → Spin → Boards → Friends → My shots …) → New board → each invite row:
    Join → Decline → [Sign in] → board rows.
  - `/boards`, phone: Skip → Friends → Me → New board → invite rows → board rows → tab bar (Boards tab carries the
    name with the count).

## 5. Copy

Constants live in `src/domains/challenges/domain/board-invite-model.ts` as `BOARD_INVITE_COPY` (key names are the
implementer's call; the strings are not). *ben* = the row's username; *Anna* = the inviter's display name, else
username; *Saturday walk* = the board name. Plurals: "1 invite" / "*n* invites". Status lines end with a full stop
(F2 rule); the journey's "ben invited" gains one. The test-writer asserts these verbatim.

| Where | String |
|---|---|
| Sheet `h2` / dialog name | Invite *friends* / Invite friends |
| Row name | *ben* · *Ben* (U+00B7, a space each side); *ben* alone without a display name |
| Invite button / pending | Invite / Inviting… |
| Invited (disabled) | Invited |
| Cancel button / pending | Cancel / Cancelling… |
| Empty line | Add friends to invite them here. ("Add friends" is the link) |
| Friends read failed | Couldn't load your friends. Close this and open Invite again. |
| Help line | Friends you invite see the board name until they accept. Only members see the board. |
| Link block `h3` | Or share the invite link |
| Status: invited | *ben* invited. |
| Status: cancelled | Invite to *ben* cancelled. |
| Status: already changed | Couldn't invite *ben*. The list is now up to date. |
| Row alert: forbidden | Only the board's creator can invite friends. |
| Row alert: server error | Couldn't save that. Try again in a moment. |
| Row alert: signed out | You're signed out. Sign in, then try again. · link "Sign in" |
| Row alert: offline | You're offline. Try again when you're back online. |
| Link block (B4, unchanged) | Share · Copy · Copied · Anyone with this link can join. Only members see the board. · Regenerate link … |
| `/boards` Invites `h2` | Invites |
| `/boards` list `h2` (only with invites) | Your boards |
| Invite row text | *Saturday walk* — from *Anna* (U+2014, a space each side) |
| Join / pending | Join / Joining… |
| Decline / pending | Decline / Declining… |
| Status: declined | Invite to *Saturday walk* declined. |
| Status: stale | This invite is no longer valid. |
| Row alert: join error | Couldn't join the board. Try again in a moment. |
| Row alert: decline error | Couldn't decline the invite. Try again in a moment. |
| Row alert: join offline | You're offline. Join the board when you're back online. |
| Row alert: decline offline | You're offline. Try again when you're back online. |
| Nav name, 0 or failed | Boards |
| Nav name, 1 | Boards, 1 invite |
| Nav name, n | Boards, *n* invites |

Accessible names of row buttons (visible text first, WCAG 2.5.3):

| Button | Accessible name |
|---|---|
| Invite | Invite *ben* |
| Invited (disabled) | Invited *ben* |
| Cancel | Cancel invite for *ben* |
| Join | Join *Saturday walk* |
| Decline | Decline invite to *Saturday walk* |

No user ids, emails, `created_at` dates, member counts, error codes or apology words on screen. Board names and display
names render as text. No username or board name is written to logs; the status lines are the only echo.

## 6. Accessibility

- **Dialog.** `<dialog aria-labelledby="invite-title">`, name "Invite friends"; modal via `showModal()`, page inert,
  focus stays inside (B4). The friends list is `<ul aria-labelledby="invite-title">`. The help line has
  `id="invite-friends-help"`; every **Invite** button references it with `aria-describedby`, so a screen-reader user
  hears what the friend will see before inviting. The link block is a `<section aria-labelledby="invite-link-heading">`.
- **`/boards`.** `h1` gets `tabIndex={-1}`. Invites is `<section aria-labelledby="board-invites-heading">` with
  `<ul aria-labelledby>` the same `h2`. "Your boards" `h2` has `id="boards-list-heading"` and labels the board `<ul>`
  while shown; otherwise the list keeps B4's labelling.
- **Live regions.** Sheet: B4's one visually hidden `role="status" aria-atomic="true"` carries invited, cancelled and
  already-changed lines (the row change itself is visible). `/boards`: one visible
  `<p role="status" aria-atomic="true" id="boards-status">`, always in the DOM, empty at rest; it holds declined and
  stale lines. Row errors: a `role="alert"` paragraph inside the row, rendered on error. Icons `aria-hidden`.
- **Names.** Row buttons per §5. Nav links: visible "Boards" plus `CountBadge`'s visually hidden ", *n* invite(s)";
  the pill digit is `aria-hidden`, so the name always starts with the visible label.
- **Disabled.** Pending buttons use `aria-disabled="true"` (focus stays, F2). "Invited" uses native `disabled` (not a
  pending state; out of the tab order on purpose; still read in browse mode).
- **Focus.** Global 2 px `--accent` ring, 2 px offset; tab focus ring `outline-offset: -2px` (4.3). Moves in §4.
- **Targets.** Every button 48 px high on phone, 44 px from 768 px, ≥ 44 px wide; **Add friends** and **Sign in**
  links padded to 44 px; Boards tab 56 px; sidebar item 44 px. The pill is not a separate target.
- **Not by colour alone.** Invited has the word and a `Check`; stale and errors carry `AlertCircle` and words; success
  carries `Check` and words; the badge has a number and the name has words.
- **Reduced motion.** Nothing new animates.
- **Zoom and reflow.** At 320 px and 200 % text: sheet rows stack their buttons, names and board names wrap anywhere,
  the sheet scrolls inside, the tab pill may sit closer to the cell edge but stays inside it; no horizontal scroll.

Contrast (tokens from `src/app/tokens.css`; ratios as B4 §6 and F2 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (usernames, board names, status, alerts, empty line) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (display name, " — from Anna", help line, Invited) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Invite, Join, `CountBadge` digits) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--muted` ghost borders (Cancel, Decline) | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

`--line` (list rules, the rule above the link block) is never the only cue: rows hold text and the link block has its
own heading.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens, no
  hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `UserPlus` (Invite, Join), `Check` (Invited, success
  status), `AlertCircle` (alerts, stale status), plus B4's `X`, `Share`, `Copy`, `RefreshCw`. Nothing new to the app.
- **Reused:** `CountBadge` (F2, unchanged API); B4 `.btn`, `.primary`, `.ghost`, `.alert`, `.lead`, `.list`,
  `.row`, sheet classes in `boards.module.css`; F2 row name format and focus-after-leave rule (re-implemented in the
  challenges model, not imported across contexts); `useActionState` + offline pattern (DisplayNameField, F2).
- **Changed:**
  - `challenges/ui/InviteSheet.tsx`: new props `friends` (rows `{ username, displayName, state }` or `null` when the
    read failed) and the invite / cancel actions; `h2` text; link block wrapped in a section with its `h3`.
  - `challenges/ui/BoardList.tsx`: renders the status line, the Invites section and the conditional "Your boards"
    `h2`; `h1` `tabIndex={-1}`.
  - `app/(app)/boards/[id]/page.tsx`: when the sheet opens, also reads `board_invitable_friends` (fail-soft to `null`).
  - `app/(app)/boards/page.tsx`: reads `my_board_invites()` (fail-soft to `[]`).
  - `app/(app)/_components/nav.tsx`: `Sidebar` and `TabBar` take `boardInvites: number | null` and render
    `CountBadge` on the `/boards` item only; `layout.tsx` reads `pendingBoardInviteCount()` with the fail-soft catch.
  - `shell.module.css`: `.tab .badge` placement rule (§2.3); no new colour.
- **New, `challenges/domain/board-invite-model.ts`:** pure: sort friends A–Z, `inviteRowName(row)`,
  `inviterName(invite)`, `inviteRowText(invite)`, `inviteResultMessage(action, result, username | boardName)`,
  `boardInviteCountName(n)`, `BOARD_INVITE_COPY`. No DOM, React, `next` or Supabase imports.
- **New, `challenges/ui/`:** `BoardInvites.tsx` (client: rows, Join / Decline forms, focus moves, row alerts),
  `InviteFriends.tsx` (client: the sheet's list section, if the implementer splits it out of `InviteSheet`).

## 8. Bans respected

- Emoji icons: none; Lucide line icons only.
- Kicker or eyebrow labels: none. "Invites" and "Your boards" are headings followed by content; the link block's
  `h3` is a heading, not a label above one.
- Breadcrumbs: `/boards` is top level; the board page keeps its breadcrumbs; the sheet adds none.
- Decorative monospace: none; usernames and the URL stay Inter, counts tabular.
- Glass and backdrop blur: none; B4's flat backdrop.
- Gradient text: none; emphasis is serif and italics.
- Craft floor: no new modal (the friends section lives in B4's existing sheet, which protects focus around a
  secret-bearing link); no cards as structure (hairline rows); no coloured side borders on alerts; no hero metric (the
  count is a small pill); skeletons, not spinners; errors name the problem and the recovery.

## 9. Test hooks

### Pure model — `tests/unit/challenges/board-invite-model.test.ts`

- Sort: friends A–Z by username regardless of state; invites newest `created_at` first.
- `inviteRowName`: `{ username: 'ben', display_name: 'Ben' }` → "ben · Ben"; `display_name: null` → "ben".
- `inviterName`: display name when set ("Anna"), else username ("anna"); `inviteRowText` → "Saturday walk — from
  Anna".
- `inviteResultMessage` for invite, cancel, join, decline × (`ok`, `invalid`, `forbidden`, `server_error`,
  `unauthenticated`, `offline`) → the §5 string and its kind (`status` or `alert`).
- `boardInviteCountName(0)` "Boards", `(1)` "Boards, 1 invite", `(2)` "Boards, 2 invites", `(null)` "Boards".
- The row type is the exported generated `board_invitable_friends` row (contract pin); no output string matches a
  uuid pattern or contains `@users.invalid`.

### Element ids

| Id | Element |
|---|---|
| `invite-title` | sheet `h2` "Invite friends" (kept from B4) |
| `invite-friends-help` | sheet help line |
| `invite-link-heading` | sheet `h3` "Or share the invite link" |
| `invite-url` | URL box (B4, unchanged) |
| `board-invite` | board page **Invite** (B4/B6, focus return) |
| `boards-status` | `/boards` visible `role="status"` |
| `board-invites-heading` | `/boards` `h2` "Invites" |
| `boards-list-heading` | `/boards` `h2` "Your boards" |

### Role and name queries

| Hook | Query |
|---|---|
| Sheet | `getByRole('dialog', { name: 'Invite friends' })`; `getByRole('heading', { level: 3, name: 'Or share the invite link' })`; B4 Share / Copy / Regenerate queries unchanged inside it |
| Friend rows | `within(getByRole('list', { name: 'Invite friends' })).getAllByRole('listitem')` A–Z; text "ben · Ben" or "ben" |
| Invite | `getByRole('button', { name: 'Invite ben' })`, accessible description = the help line; pending `'Inviting…'` with `aria-disabled="true"` |
| Invited | `getByRole('button', { name: 'Invited ben' })` is `disabled`; `getByRole('button', { name: 'Cancel invite for ben' })` focused after inviting |
| Sheet status | `getByRole('status')` "ben invited.", "Invite to ben cancelled.", "Couldn't invite ben. The list is now up to date." |
| Help line | text "Friends you invite see the board name until they accept. Only members see the board." |
| Empty | text "Add friends to invite them here."; `getByRole('link', { name: 'Add friends' })` href `/friends`; Share or Copy still works |
| Read failed | text "Couldn't load your friends. Close this and open Invite again." |
| No section | as a member, on a closed board, after Start the swap: `queryByRole('link', { name: 'Invite' })` null and `?invite` renders no dialog (B6 `boardActions` unchanged) |
| Row alert | `within(row).getByRole('alert')` per §5 |
| Invites section | `getByRole('region', { name: 'Invites' })`; `getByRole('list', { name: 'Invites' })`; row text "Saturday walk — from Anna"; `getByRole('heading', { level: 2, name: 'Your boards' })` present only with invites |
| Join / Decline | `getByRole('button', { name: 'Join Saturday walk' })` → URL `/boards/<id>`, `getByRole('heading', { level: 1, name: 'Saturday walk' })`; `getByRole('button', { name: 'Decline invite to Saturday walk' })` → status "Invite to Saturday walk declined." |
| Stale | after Join on a filled or closed board: `getByRole('status')` "This invite is no longer valid."; no listitem with that board name |
| No invites | `queryByRole('region', { name: 'Invites' })` null; `queryByRole('heading', { name: 'Your boards' })` null |
| Badge, laptop | inside `getByRole('navigation', { name: 'Primary' })`: `getByRole('link', { name: 'Boards, 1 invite' })` href `/boards`; count 0 or failed: name exactly "Boards", no pill |
| Badge, phone | tab bar `getByRole('link', { name: 'Boards, 1 invite' })`; visible "1"; the pill's box does not intersect the icon's box |
| Privacy | sheet and `/boards` markup contain no user uuid and no `@users.invalid`; forms carry only a hidden `username` (sheet) or `board_id` (`/boards`) |
| Targets | at 390 px every new button and link has a bounding box ≥ 44 × 44 px |

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; keyboard only through §4's
paths, including Tab wrapping inside the sheet, focus to Cancel after Invite and back to Invite after Cancel, Escape
returning to **Invite**, and focus after Decline (next row, previous row, then `h1`).

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Inviter name.** Default: display name, else username ("from Anna" / "from ben"), matching the journey copy.
   Alternative: F2's pair "from anna · Anna", which always shows the username a friend knows from Friends.
2. **Invite as a primary button.** Default: primary per row (friends lead the sheet, as F2's Accept is primary), with
   **Share** still primary below. With many friends the sheet has several accent fills; the alternative is ghost
   Invite buttons, which makes Share look like the main action again.
3. **Dialog name change.** "Invite link" becomes "Invite friends". B4/B6 tests and E2E queries that use
   `{ name: 'Invite link' }` for the dialog must change; the Options row "Invite link" (B6) keeps its name because it
   still opens the same sheet. Alternative: Options row renamed "Invite" (not changed here).
4. **Invite cap error.** F3 caps pending invites at 11 per board but does not name a distinct error; this spec maps it
   to the generic "Couldn't invite *ben*. The list is now up to date." If F3 raises a separate code, add "This board
   has the most invites waiting. Cancel one first."
5. **Lead on `/boards` with invites but no boards.** Default: B4's empty lead still shows under the `h1`. Alternative:
   hide it while invites exist, so Join is the first thing read.
