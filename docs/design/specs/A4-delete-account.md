# A4 Delete account: row control and confirm dialog — design spec

## 1. Subtask and sources

- Blueprint: [261019a_admin-users.md, 4.4](../../planning/completed/261019a_admin-users.md), "Delete account"; §1
  Constraints; §3 journey steps 7 and 8
- [PRD 08](../../prd/08-admin.md): the Delete and Admin protection stories, Scope "Delete" ("The confirmation names
  what goes: N Shots, and N Boards they created")
- [ADR 0040](../../adr/0040-admin-account-management.md) (delete order: R2 first, then `deleteUser`; an R2 failure
  leaves the account) and [DL-0057](../../ai-methodology/decision-log.md) (route-level action, typed-username match)
- Built on 4.3: [A3-admin-users.md](A3-admin-users.md) reserved the Delete slot (§2.2 Button order), said a modal on
  this page always means "this cannot be undone" (§1), and fixed the admin note change for 4.4 (§10 decision 2).
  Code patterns: `identity/ui/AccountList.tsx`, `identity/domain/admin-accounts.ts`
- Dialog precedent: [L8-my-shots.md](L8-my-shots.md) Delete shot (`shots/ui/DeleteShot.tsx`): native `<dialog>` with
  `showModal()`, flat scrim, Ink confirm, no red
- No mockup. [visual-direction.md](../visual-direction.md): C1 Editorial, Ink default
- [glossary](../../engineering/glossary.md): Shot, Board, Admin, Username
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec:

- **The Boards count is fetched when the dialog opens**, not with the list. The existing per-user RPC
  `admin_boards_created(p_user_id)` (challenges, 4.1) answers it in one call. Putting it in the list would cost one
  RPC per account on every page load, or a new bulk RPC and a migration, for a number used only when the admin
  deletes, which is rare. Fetching on open also gives a fresh count at the moment it matters. The cost is a short
  "Counting" state in the dialog.
- **The Shots count comes from the row** (`shotCount`, already on the page). No second read.
- **The typed username must match exactly as the row shows it**, case-sensitive.
  A leading or trailing space does not match. The server repeats the
  check; the client check only saves a round trip.
- **Initial focus goes to the confirm input, not Cancel.** In L8 the confirm button is live as soon as the dialog
  opens, so Cancel is the safe default there. Here the Delete account button stays inactive until the username
  matches, so nothing irreversible can happen from the input. Typing is the only way forward, and the input is the
  safety gate. Screen readers still hear the title and the body first, through `aria-labelledby` and
  `aria-describedby` on the dialog.
- **No danger colour.** No `--danger` token exists (L8 open question 1 is still open). Delete uses the same Ink
  styling as L8. The title, the list of what goes, "This cannot be undone." and the typed confirmation carry the
  weight.
- **No optimistic removal, no undo.** The row leaves when the action returns `done` and the page revalidates.

## 2. Layout

Mobile-first. Light and dark differ only by tokens.

### 2.1 Row control (changes to A3 §2.2)

- **Non-admin rows** get a fourth action button, **Delete**: the A3 ghost button (1 px `--muted` border, 10 px radius,
  15 px 500 `--fg`, no fill), `Trash2` 18 px before the label, 48 px high on phone and 44 px from 768 px. It comes
  last, after Disable or Enable, with a 16 px gap before it (8 px between the others). Disabled accounts show it too:
  disabling first is not required.
- **Admin rows** get no Delete button. The note after Rename changes from "Admin accounts cannot be disabled." to
  "Admin accounts cannot be disabled or deleted." (13 px `--muted`, plain text).
- **Rows with a null username** get no Delete button: there is nothing to type. In its place, the note "Rename this
  account before deleting it." in 13 px `--muted` (§10 decision 2).
- **At 1024–1279 px** the four buttons wrap inside the actions column, as A3 says. At 1440 px they fit on one line
  (Reset password · Rename · Disable · Delete ≈ 520 px at 15 px Inter); if a row is wider than the column, the buttons
  wrap and nothing scrolls sideways.

### 2.2 Dialog

A native `<dialog>` opened with `showModal()`, centred at every width. Geometry follows L8:

| Part | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Box | `width: min(440px, 100% - 32px)` (358 px), `max-height: calc(100dvh - 32px)`, `overflow-y: auto`; 1 px `--line` border, 14 px radius, `--bg` | same width rule (440 px) | same (440 px) |
| Scrim | `::backdrop` flat `rgb(0 0 0 / 0.4)`, the L5/L8 literal, no blur | same | same |
| Padding | 24 px | same | same |
| Title | `h2`, Instrument Serif 24 px, line-height 1.15, 8 px below; `overflow-wrap: anywhere` | same | same |
| Body | 15 px `--fg`, line-height 1.5 | same | same |
| What goes | a `<ul>`, 8 px above and below, 20 px left indent, 6 px between items; plain disc bullets in `--fg` | same | same |
| Final line | "This cannot be undone." 15 px 600 `--fg` | same | same |
| Confirm field | 20 px above; A3 field styles (label 13 px 500 `--muted`, input 1 px `--muted` border, 10 px radius, 16 px text, full width, 48 px high) | input 44 px | same |
| Alert line | 12 px above; 14 px `--fg` with `AlertCircle` 16 px; takes no height when empty | same | same |
| Pending line | same place as the alert line; 14 px `--muted` | same | same |
| Buttons | stacked full width, 48 px, 8 px gap, 20 px above: Cancel, then Delete account | one row, right aligned, 44 px, auto width: Cancel, then Delete account | same as tablet |

Body order, top to bottom: title, intro sentence, the What goes list, the final line, the confirm field, the alert or
pending line, the buttons.

- **The 16 px input text** stops iOS Safari zooming the page on focus.
- **With the phone keyboard open**, `max-height` with `100dvh` keeps the box inside the visible area, and the box
  scrolls. The browser scrolls the focused input into view, and the buttons are reached by scrolling or Tab.
- **The Boards line while counting** shows a static `--line` bar, 180 × 14 px, in place of the text (§3.2).

## 3. States

### 3.1 Row

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default, non-admin | row renders | the Delete button last in the actions | Delete |
| Admin row | `isAdmin` true | no Delete; note "Admin accounts cannot be disabled or deleted." | — |
| No username | `username` null | no Delete; note "Rename this account before deleting it." | Rename |
| Another action pending | any A3 panel or Enable in flight | Delete `aria-disabled`, as every toggle | wait |
| Deleted | the action returns `done` | the dialog closes, the row is gone after revalidation, the page status line shows "Deleted *maria*." | — |

### 3.2 Dialog

*maria* stands for the row's username; *n* and *b* for the Shots and Boards counts.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Counting | dialog opens; the Boards count request is in flight | the title, intro, the Shots item, a skeleton bar for the Boards item, the final line, the field (focused), Cancel; Delete account inactive (`aria-disabled`) with the description "Counting their Boards…" | type the username |
| Ready, not matching | count loaded; field empty or different | the full body with both counts; Delete account inactive | type the username |
| Ready, matching | field value equals the username | Delete account active | Delete account |
| Count failed | the count request returns an error or rejects | the Boards item reads "Couldn't count their Boards."; a ghost **Count again** button (44 px) beside it; Delete account inactive | Count again |
| Mismatch (client) | Delete account or Enter pressed while the value does not match | field error "That doesn't match the username. Type it exactly as shown.", `aria-invalid`, focus on the field; nothing sent | fix the value |
| Pending | Delete account pressed with a match | button "Deleting…"; pending line (§5.3); Cancel and Delete account `aria-disabled`; input `readOnly`; dialog `aria-busy="true"`; Escape and backdrop click ignored | wait |
| Done | `{ status: 'done', action: 'deleted' }` | the dialog closes; §3.1 Deleted | — |
| Mismatch (server) | `mismatch` | the field error, as the client mismatch; buttons active again | fix the value |
| Form error | `not_admin`, `invalid`, `admin_target`, `not_found`, `r2_error`, `recent_upload`, `server_error` | the alert line with the §5.4 copy; the typed value is kept; buttons active again | Delete account again, or Cancel |
| Offline | `navigator.onLine` false at submit, or the action call rejects | the alert line with the offline copy; nothing sent or queued | Delete account again |
| Cancelled | Cancel, Escape or a backdrop click, not pending | the dialog closes; its field, errors and count clear; focus returns to the row's Delete button | — |

Notes:

- **The R2 failure is retry-safe.** The purge removes `full` and `thumb` for every grant and counts a 404 as removed,
  so a retry after a partial purge finishes the job. The account and its rows stay until every object is gone. The
  copy says the account is still there, not that nothing changed (§10 decision 1).
- **`not_found`** means the account was already deleted, for example in another tab. The action revalidates
  `/admin/users`, so after Cancel the row is gone.
- **Closing the tab during Pending** does not undo anything. Reopening the page shows the row if the account still
  exists, and deleting again finishes the purge.
- **Delete needs JavaScript**, as the A3 panels do. The server action still checks everything on its own.

Private vs shared: the dialog shows counts only, never a Shot or a thumbnail.

## 4. Interactions

- **Delete (row)** is `<button type="button" aria-haspopup="dialog">`. Pressing it closes any open A3 panel (one
  thing open at a time), clears the last row result, calls `showModal()`, starts the Boards count request and focuses
  the confirm input.
- **The count request** is a route-level server action, `boardsCreatedAction(userId)` in
  `src/app/(app)/admin/users/delete-action.ts`: `getUser()`, `isAdmin()`, Zod `uuid`, then challenges'
  `adminBoardsCreated(userId)` under the caller's session. It returns `{ status: 'loaded', count }` or
  `{ status: 'error' }`, never database text. A response for a dialog that has since closed or moved to another row
  is dropped. **Count again** repeats it and moves focus to the Boards item.
- **Typing** checks the match on every input event. Delete account becomes active as soon as the value matches; no
  announcement is made, because the button's own state changes and it is the next Tab stop.
- **Delete account** uses `aria-disabled`, not `disabled`, so it stays in the Tab order and can carry its reason in
  `aria-describedby`. Pressing it while inactive does nothing during Counting or Count failed. When the count has
  loaded and the value does not match, it shows the mismatch error.
- **Enter** in the input submits the form, under the same rule.
- **Submit** posts `deleteAccountAction` (`userId`, `username` = the typed value) with `useActionState`. While pending,
  the dialog's `cancel` event is prevented and a backdrop click is ignored.
- **Escape, Cancel and backdrop click** close the dialog when nothing is pending. The native dialog returns focus to
  the element that opened it, the row's Delete button.
- **Focus after each outcome:**

  | Outcome | Focus moves to |
  |---|---|
  | Dialog opens | the confirm input |
  | Cancel, Escape, backdrop | the row's Delete button (native return) |
  | Mismatch, client or server | the confirm input |
  | Form error or offline | the alert line (`tabIndex={-1}`) |
  | Count failed | stays where it is; the Boards item announces the failure |
  | Done | the Accounts `h2` (`admin-accounts-heading`, gains `tabIndex={-1}`) |

  On Done, the opener no longer exists and the next row would put focus on a different person's controls straight
  after an irreversible action. The Accounts heading always exists (the admin's own row stays), and the page status
  line just above it announces "Deleted *maria*." whatever has focus.
- **Focus trap:** `showModal()` makes the rest of the page inert, so Tab cycles inside the dialog. No custom trap.
- **Escape conflict:** none on `/admin/users` (no `EscapeTo`); A3's panel Escape handler sits on the panel form, which
  is closed by then.
- **Keyboard path in the dialog:** confirm input → [Count again] → Cancel → Delete account. The DOM order (Cancel
  first) matches L8.
- **Motion:** none. The dialog appears and leaves without a transition, the skeleton bar is static, and reduced motion
  needs nothing.

## 5. Copy

Strings live in `identity/domain/admin-accounts.ts`: new keys in `ADMIN_USERS_COPY` (key names are suggestions, the
strings are fixed), the new error codes in `ADMIN_ACCOUNT_COPY`, and `successLine` gains the `deleted` action.

### 5.1 Changed A3 strings

| Key | Old | New |
|---|---|---|
| `lead` | Create accounts, reset passwords, rename and disable accounts. A password you set is never shown again, so send it to the person privately. | Create accounts, reset passwords, rename, disable and delete accounts. A password you set is never shown again, so send it to the person privately. |
| `adminNote` | Admin accounts cannot be disabled. | Admin accounts cannot be disabled or deleted. |
| `ADMIN_ACCOUNT_COPY.admin_target` | Admin accounts cannot be disabled. | Admin accounts cannot be disabled or deleted. (Disable shows it too; A3 decision 2 keeps the note and the server string the same.) |

### 5.2 Row and dialog

| Key | Visible text | Accessible name or role |
|---|---|---|
| `delete` | Delete | button "Delete *maria*" |
| `noUsernameNote` | Rename this account before deleting it. | text |
| `deleteTitle` | Delete *maria*? | dialog name |
| `deleteIntro` | This removes the account and everything it owns: | — |
| `deleteShots` | *n* Shots, and every photo they uploaded · 1 Shot, and every photo they uploaded | list item |
| `deleteBoards` | *b* Boards they created. They disappear for every member; members keep their own Shots. · 1 Board they created. It disappears for every member; members keep their own Shots. · 0 Boards they created. | list item |
| `deleteFinal` | This cannot be undone. | — |
| `deleteField` | Type *maria* to confirm | input label |
| `deleteConfirm` / `deleting` | Delete account / Deleting… | button |
| `cancel` | Cancel | button |
| `counting` | Counting their Boards… | Boards item while counting (visually the skeleton bar, text visually hidden) and the inactive button's description |
| `countFailed` / `countAgain` | Couldn't count their Boards. · Count again | text · button |
| `typeToEnable` | Type the username to enable Delete account. | the inactive button's description once counted |

The zero-Boards item has no second sentence. Counts use Inter tabular figures and en-GB grouping ("2,000 Shots").

### 5.3 Pending and success

| Where | String |
|---|---|
| Pending line (dialog `role="status"`) | Deleting *maria*'s photos, then the account. A large account can take a minute; keep this page open. |
| Page status line, Done | Deleted *maria*. |

### 5.4 Errors

| Code | Field or line | String |
|---|---|---|
| `mismatch` (client and server) | confirm field | That doesn't match the username. Type it exactly as shown. |
| `admin_target` | alert line | Admin accounts cannot be disabled or deleted. |
| `not_found` | alert line | That account no longer exists. Reload the list. |
| `r2_error` (the purge's R2 failure, whatever the shots code is named) | alert line | Couldn't delete all the photos. The account is still here and is now disabled; try again. |
| `recent_upload` | alert line | This account is now disabled. It started an upload in the last 11 minutes, so try again in 11 minutes. |
| `not_admin` | alert line | Only an admin can do that. |
| `invalid` | alert line | Check the details and try again. |
| `server_error` | alert line | Something went wrong on our side. Try again in a minute. |
| `server_error_disabled` (a copy key, not a code) | alert line | Something went wrong. The account is still here and is now disabled; try again. Used for a server error after the disable step (the grant read, the purge or the Auth delete). |
| offline (client only) | alert line | You're offline. Connect to the internet, then try again. |

`adminErrorField` returns a new `'confirm'` value for `mismatch`; every other delete code goes to the alert line. The
UI shows `state.message` verbatim. No codes, user ids, R2 keys or Auth text appear.

## 6. Accessibility

- **Dialog:** native `<dialog>`, which carries the `dialog` role and `aria-modal`. `aria-labelledby` points at the
  `h2`; `aria-describedby` points at a wrapper around the intro, the list and the final line, so the counts and
  "This cannot be undone." are read on open.
- **Boards item:** while counting and on failure it sits in a `role="status"` element, so the loaded count or the
  failure is announced politely. The skeleton bar is `aria-hidden`; the "Counting their Boards…" text is visually
  hidden.
- **Confirm input:** `<label for>` "Type *maria* to confirm"; `autocomplete="off"`, `autocapitalize="none"`,
  `autocorrect="off"`, `spellcheck={false}`; `aria-invalid` and `aria-describedby` on the field error.
- **Delete account:** `aria-disabled="true"` while inactive, with `aria-describedby` pointing at a visually hidden
  reason (`counting`, `countFailed` or `typeToEnable`). Active, it has no description.
- **Live regions:** the alert line `role="alert"`, always in the DOM inside the dialog, `tabIndex={-1}`, no focus ring
  on programmatic focus (`:focus:not(:focus-visible)`). The pending line `role="status"`. The page status line is A3's
  `admin-users-status`.
- **Focus:** the global 2 px `--accent` ring with a 2 px offset, outside a 2 px `--bg` gap on the Ink confirm. Focus
  moves are in §4.
- **Targets:** Delete, Cancel, Delete account and Count again are at least 44 px high (48 px on phone); the input is 48
  / 44 px.
- **Not by colour alone:** Delete is a word with an icon; the inactive Delete account is described in words, not only
  by opacity; errors have `AlertCircle` and words.
- **Inactive styling:** opacity 0.6 on `[aria-disabled="true"]`, as L8's disabled buttons. Inactive controls are exempt
  from contrast (WCAG 1.4.3), and the description carries the state.
- **Reflow:** at 320 px and 200 % text the dialog scrolls inside its box, the title and username wrap anywhere, and
  nothing scrolls sideways.

Contrast (tokens from `src/app/tokens.css`; ratios as A3 §6 and L8 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (title, body, list, final line, alert) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (label, pending line, notes) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--fg` (Delete account, active) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` borders (input, ghost buttons) | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

The dialog sits on `--bg` over the scrim, so every pair above holds inside it. `--line` (box border, skeleton bar) is
never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new token; no
  hard-coded colour except the scrim literal L5 and L8 already use.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `Trash2` (row Delete), `AlertCircle`, `Check` (A3 status
  line). All already in the app.
- **New in identity `domain/admin-accounts.ts`** (pure, unit-tested): the §5 strings; `deleted` in `AdminAction`;
  `mismatch` and `r2_error` in the delete state's codes (a `DeleteAccountState` or an extended `AdminActionCode`, the
  implementer's call); `confirmMatches(typed, username)` (exact equality, no trim, used by both the dialog and the
  action); `deleteShotsLine(n)` and `deleteBoardsLine(b)` (singular, plural, zero); `successLine` for `deleted`.
- **New in identity `ui/`:** `DeleteAccountDialog.tsx` (client): the dialog, the count request, the confirm field and
  the form. `AccountList` renders the Delete button and one dialog instance for the chosen row, and keeps the result
  and focus target at list level, as A3 §4 does for the panels. Dialog styles go in `admin-users.module.css`, copied
  from the shots `.dialog*` rules (identity cannot import a shots stylesheet).
- **New route module:** `src/app/(app)/admin/users/delete-action.ts` exports `deleteAccountAction` (Blueprint 4.4) and
  `boardsCreatedAction`. The page passes both to `AccountList` as props, so identity never imports challenges or shots.
- **Changed:** A3 copy (§5.1); the Accounts `h2` gains `tabIndex={-1}`; challenges exports `adminBoardsCreated(userId)`
  (server, caller's client).
- **Reused:** the A3 ghost button, field styles, alert and status lines and the `useActionState` + offline pattern; the
  L8 dialog geometry, scrim and Ink confirm.

## 8. Bans respected

- Emoji icons: none. `Trash2` and `AlertCircle` are Lucide line icons next to text.
- Kicker or eyebrow labels: none. The dialog title is the question itself.
- Breadcrumbs: unchanged, "Me › Manage users".
- Decorative monospace: none. The typed username uses the normal input face.
- Glass, backdrop blur, gradient text: none. The scrim is flat.
- Craft floor:
  - The page's only modal is for the irreversible task, which needs both the interruption and protected focus.
  - No coloured side border on the alert.
  - A skeleton bar, not a spinner, for the Boards count.
  - Errors name the problem and the recovery; "Couldn't delete all the photos" says what is still true.
  - No hero metric: the counts are a sentence in a list.

## 9. Test hooks

### Unit, pure (`tests/unit/identity/admin-users-model.test.ts`, extended)

- `confirmMatches('maria', 'maria')` is true; `' maria '` is false; `'Maria'` is false; `'mari'` is false; `''` is
  false.
- `deleteShotsLine(0 | 1 | 2000)` and `deleteBoardsLine(0 | 1 | 3)` give the §5.2 strings, with "2,000".
- `successLine({ status: 'done', action: 'deleted' }, 'maria')` is "Deleted maria."
- `adminErrorField` gives `'confirm'` for `mismatch` and `null` for each other delete code.
- `ADMIN_USERS_COPY.adminNote` and `ADMIN_ACCOUNT_COPY.admin_target` both equal "Admin accounts cannot be disabled or
  deleted."

### Element ids

| Id | Element |
|---|---|
| `account-<userId>-delete` | row Delete button |
| `account-<userId>-delete-dialog` | the dialog |
| `account-<userId>-delete-confirm` | confirm input (focus target) |
| `account-<userId>-delete-alert` | dialog alert line |
| `admin-accounts-heading` | focus target after Done |

### Role and name queries

| Hook | Query |
|---|---|
| Row Delete | `within(getByRole('listitem', { name: 'maria' })).getByRole('button', { name: 'Delete maria' })`, last in the row's buttons |
| Admin row | `queryByRole('button', { name: /^Delete/ })` is null; text "Admin accounts cannot be disabled or deleted." |
| Dialog | `getByRole('dialog', { name: 'Delete maria?' })`; its description contains "This cannot be undone." |
| Counts | `within(dialog).getByText('3 Shots, and every photo they uploaded')`; after the count resolves, `getByText('2 Boards they created. They disappear for every member; members keep their own Shots.')` |
| Counting | `within(dialog).getByRole('status')` contains "Counting their Boards…"; the Delete account button has `aria-disabled="true"` |
| Count failed | text "Couldn't count their Boards."; `getByRole('button', { name: 'Count again' })` |
| Field | focused `getByRole('textbox', { name: 'Type maria to confirm' })` on open |
| Confirm | `within(dialog).getByRole('button', { name: 'Delete account' })`: `aria-disabled="true"` until the value is "maria", then not; "Maria" keeps it inactive |
| Mismatch | the field's accessible description "That doesn't match the username. Type it exactly as shown." and `aria-invalid="true"`; the delete action mock not called |
| Pending | `within(dialog).getByRole('button', { name: 'Deleting…' })` with `aria-disabled="true"`; the pending line text; Escape leaves the dialog open |
| Errors | `within(dialog).getByRole('alert')` equals the §5.4 string per code; the dialog stays open and the input keeps "maria" |
| Done | `getByRole('status')` (page) text "Deleted maria."; the dialog closed; focus on `getByRole('heading', { level: 2, name: 'Accounts' })` |
| Cancel | Cancel or Escape closes the dialog and focus is on "Delete maria" |
| Null username | no Delete in that row; text "Rename this account before deleting it." |
| Privacy | the dialog markup contains no user id, no `@users.invalid` and no R2 key |
| Targets | at 390 px the row Delete, Cancel, Delete account, Count again and the input are at least 44 × 44 px |

Manual verifier checks:

- 390, 768 and 1440 px: the dialog fits, the phone keyboard leaves the input visible, no horizontal scroll
- Light and dark with all three accents
- Keyboard only: open with Enter on Delete, type, Tab to Delete account, Enter; Escape returns to Delete; axe clean
  with the dialog open

## 10. Decisions

Settled by the owner for this spec.

1. **R2 failure copy:** "Couldn't delete all the photos. The account is still here and is now disabled; try again." (disabled first, [DL-0062](../../ai-methodology/decision-log.md))
2. **Rows with no username:** no Delete button; the note "Rename this account before deleting it."
3. **Danger colour:** none. Delete uses Ink styling, no red.
4. **Typed confirmation is an exact match, with no trim** (orchestrator call, now reflected in §1, §3.2 and `confirmMatches`). The server compares the typed value to the username in its own `admin_accounts()` row. A value with a leading or trailing space does not match.
