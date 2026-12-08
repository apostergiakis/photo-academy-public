# A3 Manage users: `/admin/users` page and action UI — design spec

## 1. Subtask and sources

- Blueprint: [261019a_admin-users.md, 4.3](../../planning/completed/261019a_admin-users.md), "`/admin/users` page and
  action UI"; §1 Constraints; §3 journey steps 1–6, 8 and 9
- [PRD 08](../../prd/08-admin.md): user stories, Scope (Route, List, Create, Reset, Rename, Disable / Enable, Admin
  protection)
- Built contracts (4.2), not changed by this spec:
  - `identity/domain/admin-accounts.ts`: `AdminActionState`, `AdminActionCode`, `ADMIN_ACCOUNT_COPY`, `AdminAccount`,
    `AdminAccountList`
  - `identity/server/admin-accounts.ts`: `createAccount` (`username`, `password`), `resetPassword` (`userId`,
    `password`), `renameAccount` (`userId`, `username`), `disableAccount` and `enableAccount` (`userId`); each
    `(prev, formData)`, each revalidates `/admin/users`
  - `identity/server/admin-list.ts`: `listAccounts()`
  - shots `admin_shot_counts()` RPC (4.1); its server wrapper and export are added in this subtask
- No mockup. The page follows the nearest approved screens:
  - [E4-admin-review.md](E4-admin-review.md): the admin gate, breadcrumbs, lead, status line, `error.tsx` and
    `loading.tsx` shape, the Me Admin box
  - [F2-friends-page.md](F2-friends-page.md): rows with hairlines, ghost and primary buttons, the inline confirm, one
    page status region, focus rules
  - [4.2-login.md](4.2-login.md): username and password fields, Show / Hide, field errors
  - [05-learn-home-me.html](../mockups/05-learn-home-me.html): the Me section box
- [PRODUCT.md](../../../PRODUCT.md) principles 1 and 2; [glossary](../../engineering/glossary.md): Admin, Shot, Board,
  Username (this subtask's docs step adds Disabled and user management to "Admin")
- [visual-direction.md](../visual-direction.md): C1 Editorial, Ink default, nav A
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec:

- **Row actions are inline disclosures, not dialogs.** Reset password and Rename are one-field forms; Disable is a
  reversible change. F2 and B6 confirm a reversible removal inline, and the craft floor refuses a modal for a task that
  needs neither interruption nor protected focus. A dialog stays reserved for Delete (4.4: irreversible, typed
  confirmation), so a modal on this page always means "this cannot be undone".
- **One panel open at a time** on the page. Opening one closes any other. This also keeps the reused
  `PasswordField` ids unique.
- **Enable has no confirm.** It restores access and can be reversed with Disable (F2 Withdraw rule).
- **The Create account form is always visible**, after the list. It works before hydration (DisplayNameField
  pattern). The list comes first because reading the accounts is the common task.
- **No optimistic updates.** A row changes when the action returns and the page revalidates (E4, F2).
- **One DOM at every width.** The rows are a `<ul>` with a `<dl>` per row. From 1024 px a CSS grid lines the rows up
  as a table under a header row that is hidden from assistive technology. There is no second markup per breakpoint, so
  forms, ids and test hooks exist once.

## 2. Layout

Mobile-first. The shell, `h1` sizes and `Breadcrumbs` come from 4.3 and L2. Max width 1040 px at every width. Light and
dark differ only by tokens.

### 2.1 Page (`/admin/users`)

DOM order = visual order = focus order:

1. Breadcrumbs "Me › Manage users"
2. `h1` "Manage users"
3. Lead
4. Page status line (row results; empty at rest)
5. **Accounts** section: `h2`, the header row (laptop only), the list
6. **Create account** section: `h2`, Username, Password, the submit button, its status and alert lines
7. *(4.4: nothing at page level; Delete lives in each row.)*

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Lead | `.lead` 15 px `--muted`, max 56ch, 8 px under the `h1` | 16 px | same |
| Status line | E4 `.status`: 14 px `--fg`, `Check` 16 px, 16 px above the Accounts section; takes no height when empty | same | same |
| Section `h2` | Instrument Serif 24 px, 32 px above, 12 px below | 26 px | 26 px |
| Header row | none | none | 13 px Inter 500 `--muted`, 8 px bottom padding, 1 px `--line` bottom rule; columns as §2.2 |
| List | `<ul>`, 1 px `--line` top rule, rows divided by 1 px `--line`; no cards | same | same, no top rule (the header row's rule is above it) |
| Create account | `h2`, then the fields stacked, max 400 px; submit full width 48 px | fields max 400 px; submit auto width 44 px | same as tablet |

### 2.2 Account row

| Part | Phone 390 px | Tablet 768 px | Laptop ≥ 1024 px (checked at 1440) |
|---|---|---|---|
| Row | stacked block, 16 px vertical padding | same | one grid line, min 56 px, 12 px vertical padding, `align-items: center` |
| Username | `h3`, Inter 16 px 600 `--fg`, `overflow-wrap: anywhere`; the Admin badge follows it, 8 px gap | same | column 1, `minmax(160px, 1fr)` |
| Status | line 2, first item: "Active" 14 px `--muted`, or "Disabled" 14 px 600 `--fg` with `Ban` 16 px before it | same | column 2, 110 px |
| Shots | line 2, after " · ": "Shots *n*", 14 px `--muted`, tabular | same | column 5, 64 px, right-aligned, tabular |
| Joined | line 3: "Joined *date*", 13 px `--muted` | on line 2 after Shots, " · " separated | column 3, 150 px, 14 px `--fg` |
| Last sign-in | line 3, after " · ": "Last sign-in *date*" or "Last sign-in Never" | on line 2 | column 4, 150 px, 14 px `--fg`; "Never" in `--muted` |
| Actions | 12 px under line 3; `flex-wrap`, 8 px gap; ghost buttons, auto width, 48 px | 44 px | column 6, `auto`, right-aligned, `flex-wrap`, 8 px gap, 44 px |
| Panel (open) | under the actions, full row width, 12 px top margin | same | its own full-width line under the grid line (`grid-column: 1 / -1`) |

- **The header row** (laptop) reads Username · Status · Joined · Last sign-in · Shots, with an empty actions column. It
  is `aria-hidden="true"`. Each row's `<dt>` terms carry the same words, visually hidden from 1024 px and visible below.
- **Below 1024 px, the visible terms** are "Shots", "Joined" and "Last sign-in". The Status term is visually hidden at
  every width, because "Active" and "Disabled" speak for themselves.
- **Admin badge:** an inline pill with the text "Admin". 12 px Inter 600 `--fg`, 1 px `--muted` border, 10 px radius,
  height 20 px, padding 0 8 px, no fill. It is a word, not a colour.
- **Ghost button** (F2): 1 px `--muted` border, 10 px radius, 15 px 500 `--fg`, no fill, padding 0 14 px, icon 18 px
  before the label.
- **Button order:** Reset password (`KeyRound`) · Rename (`PenLine`) · Disable (`Ban`) or Enable (`CircleCheck`).
  4.4 adds Delete last, after a 16 px gap. A3 leaves that slot empty and renders nothing for it.
- **Admin rows** keep Reset password and Rename, including the admin's own row (DL-0061). They have no Disable, Enable
  or Delete button. In their place, after Rename, is the note "Admin accounts cannot be disabled." in 13 px `--muted`.
  It matches the server's `admin_target` string. 4.4 changes the note to "Admin accounts cannot be disabled or
  deleted." The note is plain text, not a control.
- **At 1024–1279 px** the actions wrap inside their column. The row gets taller, and nothing scrolls sideways. At
  1440 px the three buttons fit on one line.

### 2.3 Panels (inline disclosures)

Every panel is a `<form>` inside the row. From top to bottom:

1. A title line: 15 px 600 `--fg`
2. The field, for Reset and Rename (4.2 field styles: label 13 px 500 `--muted`, input 1 px `--muted` border, 10 px
   radius, 16 px text, max 400 px; hint 13 px `--muted`; field error 13 px `--fg` with `AlertCircle` 16 px)
3. Or the confirm text, for Disable: 15 px `--fg`, max 56ch
4. The form alert line
5. The buttons: the confirm button is the Ink primary (`--fg` fill, `--bg` text, 10 px radius, 15 px 600), then a ghost
   Cancel. Phone: half width each, 48 px. From 768 px: auto width, 44 px. DOM order: confirm, then Cancel (F2).

The panel has no border and no fill; whitespace and the row rules hold it. The Create account section uses the same
field styles, and its submit is the `--accent` primary (F2 Send request), with `UserPlus` 18 px.

### 2.4 Me (`/me`), admin only

The E4 Admin box gets a second row, directly under the Review reports row. It uses the same `.meRow` / `.meLink`
geometry (44 px min height, 15 px 500 `--fg`, underlined): `UserCog` 18 px, then "Manage users", linking to
`/admin/users`. Non-admins get nothing (the box is not rendered at all, as now).

## 3. States

### 3.1 Page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Not admin | `isAdmin()` false or failed, or signed out | the app's normal 404 (`notFound()`); the proxy handles signed out first | — |
| Default | ≥ 1 account (always: the admin exists) | lead, Accounts list sorted by username, Create account form | a row action or Create account |
| Empty (defined, unreachable) | `accounts` is `[]` | under the Accounts `h2`: "No accounts yet." and "Create the first one below."; no list; Create account form | Create account |
| Loading | first load | `admin/users/loading.tsx`, static, `--line` fill: crumb bar 160 × 14, `h1` bar 200 × 32, lead bar 100 % (max 420) × 14, `h2` bar 120 × 24, five row bars 100 % × 88 (phone) / 56 (from 1024), a form block of two 48 px field bars (max 400 px) | none |
| List error | `listAccounts()` returns `{ status: 'error' }`, or the shot counts read fails | the page throws, and `admin/users/error.tsx` shows `h1` "Couldn't load accounts", one line, **Try again** (`reset()`), link **Back to Me**. Never an empty or partial list, and never zero counts standing in for unknown ones | Try again |
| Offline navigation | no network | 4.6 offline page | as 4.6 |

Data rules:

- **Status:** "Disabled" when `bannedUntil` is set and later than now (the server render time), otherwise "Active".
- **Shots:** from `admin_shot_counts()`; 0 when the account has no row there.
- **Dates:** "17 October 2026" (en-GB, day month year, UTC, as L6 `dateLabel`).
- **Last sign-in:** "Never" when `lastSignInAt` is null.
- **Sort:** by username A–Z. A row with a null username sorts last and shows "Unknown username" in `--muted`. Its
  actions still work by `userId`.
- **Not shown:** user ids, emails, `@users.invalid` or ban timestamps.

### 3.2 Row panels and buttons

*maria*, *nikos* and *maria_k* stand for the row's or the new username.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Closed | default | the row and its buttons; each toggle `aria-expanded="false"` | a row action |
| Reset open | Reset password | title "Reset password for *maria*", a **New password** field with Show, the hint "At least 10 characters.", **Set password**, Cancel; focus on the field | Set password |
| Rename open | Rename | title "Rename *maria*", a **New username** field prefilled with the current username and selected, the hint "3 to 20 letters, numbers or underscores. They sign in with the new username.", **Save username**, Cancel; focus on the field | Save username |
| Disable open | Disable (non-admin rows only) | title "Disable *nikos*?", the §5 confirm text, **Disable account**, Cancel; focus on Cancel | Disable account |
| Client check | submit with a problem `parseUsername` or `passwordProblem` finds, or a rename to the same username | the field error with the §5 copy, `aria-invalid`, focus on the field; nothing sent | fix, then submit |
| Pending | submit sent (Enable: its button pressed) | the confirm reads "Setting…", "Saving…", "Disabling…" or "Enabling…"; every button in the panel and every row toggle on the page `aria-disabled`; the inputs `readOnly`; the form `aria-busy="true"`; Escape ignored | wait |
| Done | `{ status: 'done' }` | the panel closes; the page status line shows the §5 success line; the row shows its new state (renamed rows move to their sorted place) | — |
| Field error | `invalid` carrying a username string, `taken`, or `weak_password` | the error under its field (§5 mapping), `aria-invalid`, focus on the field; the input is kept (a password input is kept too, never echoed by the server) | fix, then submit |
| Form error | `invalid` (generic), `not_admin`, `not_found`, `admin_target`, `rate_limited`, `server_error` | the panel's alert line with the §5 copy; buttons enabled again | submit again, or Cancel |
| Enable error | an Enable call fails | the row alert line, under the row's buttons | Enable again |
| Offline | `navigator.onLine` false at submit, or the action call rejects | the alert "You're offline. Connect to the internet, then try again."; nothing sent or queued | submit again |
| Cancelled | Cancel, or Escape with focus inside the panel | the panel closes, its messages clear, focus returns to its toggle | — |

Admin rows (`isAdmin` true) never render Disable or Enable, whatever their status. A forged call still gets
`admin_target` from the server, and if one somehow reaches the UI it shows in the alert line.

### 3.3 Create account

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Idle | page load | Username (hint "3 to 20 letters, numbers or underscores. Capitals don't matter."), Password with Show (hint "At least 10 characters."), **Create account** | Create account |
| Client check | an empty or invalid field at submit | the field error with the §5 copy, `aria-invalid`, focus on the first invalid field; nothing sent | fix |
| Pending | submit | button "Creating…", `aria-disabled`; inputs `readOnly`; form `aria-busy="true"` | wait |
| Done | `{ status: 'done', action: 'created', username }` | both fields cleared and the password hidden again; the section status line shows "Account created for *maria*. …"; the new row appears in the list; focus on Username | — |
| Field error | `taken`, username `invalid`, `weak_password` | the error under its field, `aria-invalid`, focus there; Username keeps its value and Password is cleared | fix |
| Form error | `not_admin`, generic `invalid`, `rate_limited`, `server_error` | the section alert line | Create account |
| Offline | as §3.2 | the section alert line with the offline copy; fields kept | Create account |

Without JavaScript, Create account posts natively and the page reloads with the result. The row panels need
JavaScript to open (as E4's dialogs).

Private vs shared: nothing on this page shows a Shot. The page shows only a count of each account's Shots.

## 4. Interactions

- **Toggles** (Reset password, Rename, Disable) are `<button type="button" aria-expanded aria-controls>`. Pressing an
  open panel's toggle closes it. Opening one panel closes any other and clears its messages.
- **Panel forms** post with `useActionState`. Each carries a hidden `userId` and only the fields from §1. The state
  that must survive a revalidation (which panel is open, the last result, the pending focus target) lives in the
  list-level client component `AccountList`, keyed by `userId`. It does not live in a per-row component: a renamed row
  moves in the list, and the result must follow it (E4 note).
- **Enable** is a one-button `<form>` in the row. It posts `enableAccount` straight away.
- **The client checks first**, with `parseUsername` and `passwordProblem` and the same copy as the server, so that the
  common mistakes cost no round trip. The server check is the rule.
- **Show / Hide** (4.2 `PasswordField`) switches the input type and keeps focus on the toggle. Every password input is
  `type="password"` by default, with `autocomplete="new-password"`, `autocapitalize="none"` and `spellcheck={false}`.
  New username and Username use `autocomplete="off"`, `autocapitalize="none"`, `autocorrect="off"` and
  `spellcheck={false}`.
- **Enter** in a field submits its form.
- **Escape**, with focus inside an open panel and nothing pending, does what Cancel does.
- **Focus after each outcome:**

  | Outcome | Focus moves to |
  |---|---|
  | Panel opens | the field (Reset, Rename) or Cancel (Disable) |
  | Cancel or Escape | the panel's toggle |
  | Reset done | that row's Reset password button |
  | Rename done | that row's Rename button, at its new sorted place |
  | Disable done | that row's Enable button (the Disable button no longer exists) |
  | Enable done | that row's Disable button |
  | Create done | the Username input |
  | Client, field or form error | the invalid field, else the alert line (`tabIndex={-1}`) |

  The page status line announces the result whatever has focus. Focus targets are found by stable ids (§9) after the
  revalidated list renders.
- **Keyboard path:** shell → breadcrumb "Me" → for each row: Reset password → Rename → Disable or Enable → [the open
  panel's field → Show → confirm → Cancel] → Create account: Username → Password → Show → Create account.
- **Motion:** none. Panels open and close without a transition, so reduced motion needs nothing.
- **Undo:** Disable is undone by Enable, and Rename by renaming back. A password reset cannot be undone; the success
  line tells the admin to send the new password.
- **Nothing secret in URLs:** every form is a POST, and no field value goes into a query string or the history.

## 5. Copy

The strings live in `src/domains/identity/domain/admin-accounts.ts`. Error codes keep `ADMIN_ACCOUNT_COPY` and the
`LOGIN_COPY` / `PASSWORD_ERRORS` strings the actions already return. New UI strings go in an `ADMIN_USERS_COPY`
constant (the key names are suggestions; the strings are fixed). Status lines end with a full stop.

### 5.1 Page and list

| Key | Where | String |
|---|---|---|
| Page title | `<title>` | Manage users · Photo Academy |
| Crumbs | breadcrumbs | Me › Manage users |
| `title` | `h1` | Manage users |
| `lead` | under `h1` | Create accounts, reset passwords, rename and disable accounts. A password you set is never shown again, so send it to the person privately. |
| `accountsHeading` | `h2`, list `aria-labelledby` | Accounts |
| `columns` | laptop header row and `<dt>` terms | Username · Status · Joined · Last sign-in · Shots |
| `adminBadge` | badge | Admin |
| `active` / `disabled` | status | Active / Disabled |
| `joined` | row | Joined *date* |
| `lastSignIn` | row | Last sign-in *date* · Last sign-in Never |
| `shots` | row (below 1024 px) | Shots *n* |
| `unknownUsername` | row with a null username | Unknown username |
| `adminNote` | admin row, instead of Disable | Admin accounts cannot be disabled. (4.4: Admin accounts cannot be disabled or deleted.) |
| `empty` / `emptyNext` | empty block | No accounts yet. · Create the first one below. |
| Error page | `error.tsx` | Couldn't load accounts · Something went wrong loading the accounts. Try again, or go back to Me. · Try again · Back to Me |
| `meLink` | Me Admin box | Manage users |

### 5.2 Buttons and panels

| Key | Visible text | Accessible name |
|---|---|---|
| `reset` | Reset password | Reset password for *maria* |
| `rename` | Rename | Rename *maria* |
| `disable` | Disable | Disable *maria* |
| `enable` / `enabling` | Enable / Enabling… | Enable *nikos* / Enabling… |
| `resetTitle` | Reset password for *maria* | — |
| `newPassword` | New password (label) | — |
| `setPassword` / `setting` | Set password / Setting… | same |
| `renameTitle` | Rename *maria* | — |
| `newUsername` | New username (label) | — |
| `renameHint` | 3 to 20 letters, numbers or underscores. They sign in with the new username. | — |
| `saveUsername` / `saving` | Save username / Saving… | same |
| `disableTitle` | Disable *nikos*? | — |
| `disableBody` | They can't sign in until you enable the account again, and an open session ends within the hour. Their Shots and Boards stay. | — |
| `disableConfirm` / `disabling` | Disable account / Disabling… | same |
| `cancel` | Cancel | Cancel |
| `createHeading` | Create account (`h2`) | — |
| Username label and hint | Username · 3 to 20 letters, numbers or underscores. Capitals don't matter. | — |
| Password label and hint | Password · At least 10 characters. | — |
| `show` / `hide` | Show / Hide | Show password / Hide password |
| `create` / `creating` | Create account / Creating… | same |
| `sameUsername` | That's already their username. (client only, field error) | — |

With a null username the accessible names read "Reset password for this account", "Rename this account" and so on.

### 5.3 Success lines (page or section status)

Never echo the password.

| `action` | String |
|---|---|
| `created` | Account created for *maria*. Send the username and password to them privately; the password isn't shown again. |
| `reset` | New password set for *maria*. Send it to them privately; their old password no longer works. |
| `renamed` | *maria* is now *maria_k*. Tell them their new username; they sign in with it from now on. |
| `disabled` | *nikos* is disabled. They can't sign in, and an open session ends within the hour. |
| `enabled` | *nikos* is enabled. They can sign in again. |

*maria* is the row's username before the action. *maria_k* is `state.username`.

### 5.4 Errors (exact strings the actions return)

| Code | Field or line | String |
|---|---|---|
| `invalid`, username empty | username field | Enter your username. |
| `invalid`, username malformed | username field | Use 3 to 20 letters, numbers or underscores. |
| `invalid`, anything else | alert line | Check the details and try again. |
| `weak_password`, empty | password field | Enter your password. |
| `weak_password`, short | password field | Use at least 10 characters. |
| `weak_password`, long | password field | Use 72 characters or fewer. |
| `taken` | username field | That username is unavailable. Try another. |
| `admin_target` | alert line | Admin accounts cannot be disabled. |
| `not_found` | alert line | That account no longer exists. Reload the list. |
| `not_admin` | alert line | Only an admin can do that. |
| `rate_limited` | alert line | Too many attempts. Wait a few minutes, then try again. |
| `server_error` | alert line | Something went wrong on our side. Try again in a minute. |
| offline (client only) | alert line | You're offline. Connect to the internet, then try again. |

**Field mapping.** A new pure helper, `adminErrorField(state)`, returns the field:

- `'username'` for `taken`, and for `invalid` whose message is `LOGIN_COPY.usernameEmpty` or `usernameInvalid`
- `'password'` for `weak_password`
- `null` for everything else, which goes to the alert line

The UI shows `state.message` verbatim and never invents copy for a code.

The page shows no error codes, no Auth error text, no user ids and no apology words.

## 6. Accessibility

- **Structure:**
  - One `h1`, and the breadcrumbs as `<nav aria-label="Breadcrumb">`.
  - Accounts and Create account are each a `<section aria-labelledby>` pointing at their `h2`.
  - The list is a `<ul aria-labelledby>` pointing at the Accounts `h2`. Each row is an `<li aria-labelledby>` pointing
    at its username `h3`.
  - Each row's data is a `<dl>`: Status, Joined, Last sign-in and Shots as `<dt>` / `<dd>` pairs. The Admin badge sits
    inside the `h3`, as text plus a visually hidden ", admin", so the row is announced as "maria" or "apo, admin".
- **Toggles and panels:**
  - Each toggle has `aria-expanded` and `aria-controls` pointing at its panel id. Its `aria-label` starts with the
    visible text (WCAG 2.5.3).
  - The panel is a `<form aria-labelledby>` pointing at its title line.
  - The Disable confirm button has `aria-describedby` pointing at the confirm text.
- **Fields:** every input has a `<label for>`. `aria-describedby` points at the hint, or at the error when one shows
  (the error replaces the hint, as `PasswordField` does). `aria-invalid="true"` marks a field error. Pending uses
  `aria-disabled`, so focus stays on the control.
- **Live regions:**
  - The page status: `<p role="status" aria-atomic="true">`, always in the DOM and empty at rest. It carries the row
    results.
  - The Create account section has its own `role="status"` line under the submit button, so that the result is read
    next to where focus stays.
  - Alert lines: `role="alert"`, always in the DOM inside each open panel and in the Create section, `tabIndex={-1}`.
  - The Enable row alert is rendered only on error.
  - Every icon is `aria-hidden`.
- **Focus:** the global 2 px `--accent` ring with a 2 px offset, outside a 2 px `--bg` gap on the Ink primary. Focus
  moves are in §4. No ring on programmatic focus of the alert line (`:focus:not(:focus-visible)`).
- **Targets:** every button, input, Show toggle and link is at least 44 px high (48 px on phone). The breadcrumb and
  Back to Me links are padded to 44 px. The Admin badge and the admin note are not targets.
- **Not by colour alone:** Disabled has a word, a weight and an icon; Admin is a word; errors have an icon and words;
  success has `Check` and words.
- **Reduced motion:** nothing animates, and the skeleton is static.
- **Reflow:** at 320 px and 200 % text the rows stay stacked, usernames wrap anywhere, the action buttons wrap, and
  nothing scrolls sideways.

Contrast (tokens from `src/app/tokens.css`; ratios as E4 §6 and F2 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (usernames, Disabled, dates, alerts, status) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (lead, Active, terms, hints, Never, admin note, header row) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--fg` (Set password, Save username, Disable account) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--bg` on `--accent` (Create account) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--muted` borders (inputs, ghost buttons, Admin badge) | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

`--line` (row rules, header rule, skeleton) is never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title` and `--font-body`. No new tokens, and no
  hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `KeyRound`, `PenLine`, `Ban`, `CircleCheck`, `UserPlus`,
  `UserCog`, `Check` and `AlertCircle`. `KeyRound`, `PenLine`, `Ban`, `CircleCheck` and `UserCog` are new to the app
  but come from the approved library, with the same stroke.
- **New in identity `domain/admin-accounts.ts`** (pure, unit-tested): `ADMIN_USERS_COPY`, `accountStatus(account,
  now)`, `sortAccounts(accounts)` (A–Z, null last), `adminErrorField(state)`, `successLine(state, rowUsername)` and
  `accountDateLabel(iso)` (the L6 format; identity cannot import shots' `dateLabel`).
- **New in identity `ui/`:**
  - `AccountList.tsx` (client): rows, panels, the page status line, the focus moves
  - `CreateAccountForm.tsx` (client)
  - `ResetPasswordForm.tsx`, `RenameForm.tsx` and `DisableToggle.tsx` (Disable confirm plus Enable), rendered by
    `AccountList`
  - `ManageUsersLink.tsx` (server)
  - `admin-users.module.css`
- **Changed:**
  - `PasswordField` gains an optional `label` prop (default "Password") for "New password". Its ids stay as they
    are, which is safe because only one panel is open at a time.
  - Shots' `ReviewReportsLink` gains an optional `children` slot, rendered after its row. `/me` passes
    `<ManageUsersLink />`, so shots never imports identity.
  - Shots exports `adminShotCounts()` (server, caller's client, it throws on error).
- **New routes:** `src/app/(app)/admin/users/{page,loading,error}.tsx`.
  - The page is thin. It checks `isAdmin()` → `notFound()`, then reads `listAccounts()` and `adminShotCounts()` in
    parallel. It throws on either failure, and passes the five actions to `AccountList` and `CreateAccountForm`.
  - `error.tsx` keeps its strings inline (E4 note: a client boundary cannot import the context index).
- **Reused:** `Breadcrumbs`; `page.module.css` `.lead`, `.button` and `.link`; the E4 `.status`, `.meRow` and
  `.meLink`; the `LoginForm.module.css` field styles; F2's ghost and primary buttons and inline confirm geometry; the
  DisplayNameField `useActionState` + offline pattern; the `PasswordField` Show / Hide.

## 8. Bans respected

- Emoji icons: none. Only Lucide line icons, each next to a text label.
- Kicker or eyebrow labels: none. Breadcrumbs carry wayfinding, and "Admin" is a badge after the username, not a label
  above a heading.
- Breadcrumbs: "Me › Manage users".
- Decorative monospace: none. Counts and dates use Inter tabular figures.
- Glass, backdrop blur, gradient text: none. The page has no overlay.
- Craft floor:
  - Rows with hairlines, not cards.
  - No modal for reversible tasks; the modal is saved for 4.4's Delete.
  - No hero metric: the page has no totals.
  - No coloured side borders on alerts.
  - A skeleton, not a spinner.
  - Errors name the problem and the recovery.
  - Browser surfaces (focus ring, selection, tabular numerals) are themed by the tokens.

## 9. Test hooks

### Unit, pure (`tests/unit/identity/admin-users-model.test.ts`)

- `accountStatus`: `bannedUntil` null gives Active; a past date gives Active; a future date gives Disabled.
- `sortAccounts`: A–Z by username, null last.
- `adminErrorField`: one case per §5.4 row.
- `successLine`: each `action` gives the §5.3 string, and no output contains the submitted password.
- `accountDateLabel('2026-10-17T23:30:00Z')` gives "17 October 2026".
- Last sign-in null gives "Never".
- Every §5 string matches verbatim.

### Route (`tests/unit/identity/admin-users-route.test.ts`, mirrors `admin-review-route.test.ts`)

- A non-admin or signed-out caller gets `notFound()`.
- `listAccounts` returning `{ status: 'error' }` makes the page throw. So does a failing `adminShotCounts`.
- An account missing from the counts shows "Shots 0".

### Element ids

| Id | Element |
|---|---|
| `admin-users-status` | page `role="status"` |
| `admin-accounts-heading` | `h2` "Accounts" |
| `account-<userId>-name` | row `h3` |
| `account-<userId>-reset` / `-rename` / `-disable` / `-enable` | row buttons (focus targets) |
| `account-<userId>-panel` | the open panel form |
| `admin-create-heading` | `h2` "Create account" |
| `admin-create-status` / `admin-create-alert` | Create section live lines |

### Role and name queries

| Hook | Query |
|---|---|
| Page | `getByRole('heading', { level: 1, name: 'Manage users' })`; title "Manage users · Photo Academy"; `within(getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Me' })` |
| List | `getByRole('list', { name: 'Accounts' })`; rows `getAllByRole('listitem')` in username order |
| Row | `getByRole('listitem', { name: 'maria' })`; the admin row `{ name: 'apo, admin' }` |
| Row data | `within(row).getByText('Active')` or `'Disabled'`; `getByText('Joined 17 October 2026')` (phone) or the `dd` text; `getByText('Never')`; the Shots `dd` "0" |
| Row buttons | `getByRole('button', { name: 'Reset password for maria' })`, `'Rename maria'`, `'Disable maria'`, `'Enable nikos'`; toggles have `aria-expanded` |
| Admin row | `within(adminRow).getByRole('button', { name: 'Reset password for apo' })` and `{ name: 'Rename apo' }` present; `queryByRole('button', { name: /^Disable/ })` is null, and the same for `/^Enable/` and `/^Delete/`; text "Admin accounts cannot be disabled." |
| Reset panel | `getByRole('form', { name: 'Reset password for maria' })`; field `getByLabelText('New password')` with `type="password"`, `autocomplete="new-password"`; `getByRole('button', { name: 'Show password' })`; `getByRole('button', { name: 'Set password' })` |
| Rename panel | `getByRole('form', { name: 'Rename maria' })`; `getByRole('textbox', { name: 'New username' })` with value "maria"; `getByRole('button', { name: 'Save username' })` |
| Disable panel | `getByRole('form', { name: 'Disable nikos?' })`; focused `getByRole('button', { name: 'Cancel' })`; `getByRole('button', { name: 'Disable account' })` with the description containing "Their Shots and Boards stay." |
| Pending | `getByRole('button', { name: 'Setting…' })`, `'Saving…'`, `'Disabling…'`, `'Enabling…'` or `'Creating…'`, `aria-disabled="true"` |
| Results | `getByRole('status')` text equals §5.3; for rename: "maria is now maria_k. Tell them their new username; they sign in with it from now on." |
| Errors | field errors via the input's accessible description and `aria-invalid="true"`; form errors `within(panel).getByRole('alert')` with the §5.4 text |
| Create | `getByRole('region', { name: 'Create account' })`; `getByRole('textbox', { name: 'Username' })`; `getByLabelText('Password')` with `autocomplete="new-password"`; `getByRole('button', { name: 'Create account' })` |
| Me link | admin: `within(getByRole('region', { name: 'Admin' })).getByRole('link', { name: 'Manage users' })` with `href` `/admin/users`, after the Review reports link; non-admin: `queryByRole('link', { name: 'Manage users' })` is null |
| Error page | `getByRole('heading', { level: 1, name: "Couldn't load accounts" })`; `getByRole('button', { name: 'Try again' })`; `getByRole('link', { name: 'Back to Me' })` |
| Privacy | after any action the page markup contains no submitted password and no `@users.invalid` |
| Targets | at 390 px every button, input and link in `main` has a bounding box of at least 44 × 44 px |

Manual verifier checks:

- 390, 768, 1024 and 1440 px, with no horizontal scroll
- Light and dark, with all three accents
- The §4 keyboard path, and the focus after each outcome

## 10. Decisions

Orchestrator decisions, 2026-10-19:

1. **Empty-field copy stays shared with sign-up.** "Enter your username." and "Enter your password." are used as they
   are. 4.2 does not change.
2. **"cannot" everywhere.** The admin row note is "Admin accounts cannot be disabled." (4.4: "Admin accounts cannot be
   disabled or deleted."), the same wording as the server's `admin_target` string.
3. **Admins can reset and rename their own account** (owner confirmed, DL-0061). Admin rows have no Disable or Delete,
   and that is all they lack.
4. **A failed Shot count read renders `error.tsx` for the whole page.** The page never shows 0 for an unknown count.
