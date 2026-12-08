# PRD 9 — Notifications: Web Push for social events

Depends on: PRD 1 (4.6 PWA, `public/sw.js`), PRD 5 (Boards), Friends ([ADR 0038](../adr/0038-friends-and-direct-board-invites.md))
· Estimate: ~1-1.5 weeks

## Goal

Tell a member when another person did something that waits on them: a Friend request, a Board invite, or a new
Shot on a Board they are in. The app has no email ([ADR 0018](../adr/0018-username-password-invite.md)), so today
the only way to find out is to open it.

This reverses "push notifications" in the design spec's Rejected list (§ Rejected). That entry was about
reminders and guilt mechanics; this PRD keeps those rejected. A **new ADR** records the reversal and its limit:
push is for actions by other people only, never for reminders, streaks or "you haven't shot in a while".

## Is it possible on a PWA?

Yes, with the standard Push API + Notifications API and VAPID keys. No native app, no Apple developer account and
no Firebase project are needed. Support differs by platform (verification required against current Apple, Google
and MDN docs before G1 closes):

| Platform | Works? | Condition |
|---|---|---|
| Android (Chrome, Edge, Firefox, Samsung Internet) | Yes | In the browser tab or the installed PWA |
| iPhone / iPad, iOS 16.4+ | Yes | **Only after "Add to Home Screen"**, opened from the Home Screen icon. A Safari tab cannot subscribe |
| iPhone / iPad, below iOS 16.4 | No | Falls back to the in-app list |
| macOS Safari 16+, desktop Chrome / Edge / Firefox | Yes | Browser must be running for delivery |

Constraints that shape the design:

- **Permission needs a tap.** Browsers, and iOS strictly, only show the permission prompt from a user gesture.
  The app asks from a button, never on page load.
- **Every push must show a notification** (`userVisibleOnly: true`). Silent pushes are not allowed; iOS revokes
  the subscription after repeated ones.
- **Delivery is best effort.** Pushes can be delayed or dropped; subscriptions expire (the push service answers
  `404` or `410`). So an in-app list is the source of truth and push is only the nudge.
- **Payloads are end-to-end encrypted** (RFC 8291) through the browser vendor's push service (Apple, Google,
  Mozilla). The vendor sees the endpoint and timing, not the text.

## Users

Every signed-in member, on each device they turn notifications on.

## User stories

- As a member, I tap "Turn on notifications" in Me and allow it, and this device starts receiving them.
- As a member on Android or desktop Chrome / Edge who has not installed the app, I tap "Install app" and confirm
  the system prompt.
- As a member on an iPhone in Safari, I see why push needs the Home Screen and a two-step guide pointing at the
  Share button, then "Add to Home Screen".
- As a member, I get a notification when someone sends me a Friend request, or accepts mine.
- As a member, I get a notification when a Board's creator invites me to it.
- As a Board member, I get a notification when another member posts a Shot to that Board.
- As a member, tapping a notification opens the screen it is about (`/friends`, the Board).
- As a member, I see the same events in an in-app list, with an unread dot on the nav item, whether or not push
  is on.
- As a member, I choose which kinds I get (Friends, Board invites, Board Shots) and can turn this device off.
- As a member, I can mute one Board.

## Scope

- **Context:** identity owns subscriptions and preferences (`src/domains/identity/`); each event is raised by the
  context that owns it (identity for Friends, challenges for Boards). The sending module lives in identity
  `server/` and is exposed through `identity/index.ts`.
- **Tables (one migration, RLS tests for each):**
  - `push_subscriptions`: `user_id`, `endpoint` (unique), `p256dh`, `auth`, `user_agent`, `created_at`. Owner can
    select, insert and delete their own rows; nobody else can read them.
  - `notifications`: `user_id` (recipient), `kind`, `actor_id`, `friendship_id` or `board_id`, `push_due`,
    `pushed_at`, `read_at`, `created_at`. No direct select, insert or delete for clients. The recipient reads
    through `my_notifications()`, which returns names and never `actor_id`, and marks read through
    `mark_notifications_read`. Rows are written only by triggers on the event tables, through one helper, in the
    same transaction.
  - `notification_prefs`: per user, one boolean per kind; Board mutes as `(user_id, board_id)` rows.
- **Events (v1):**

  | Kind | Recipient | Trigger | Opens |
  |---|---|---|---|
  | `friend_request` | Addressee | Friend request created | `/friends` |
  | `friend_accepted` | Requester | Request accepted | `/friends` |
  | `board_invite` | Invited friend | Board invite created | `/boards` (invites list) |
  | `board_shot` | Every other Board member | Shot linked to a Board | The Board |

  **Never sent:** a decline (declines are silent, ADR 0038), a withdraw, a removal from a Board, anything about
  the recipient's own actions.
- **Writing rows:** AFTER triggers on `friendships`, `board_invites` and `shot_links` call one identity-owned
  security definer helper, so every write path (RPC or direct insert under RLS) gets its row in the same
  transaction. AFTER DELETE triggers remove rows that no longer apply (member left, invite cancelled, friend
  removed).
- **Sending:** the server action that raised the event schedules the identity dispatcher with `after()` from
  `next/server`, passing the caller's id from `getUser()`. The dispatcher atomically claims that actor's unsent
  rows (`pushed_at`), reads the recipients' subscriptions and prefs, and sends with the `web-push` library.
  `404`/`410` deletes the subscription. No public endpoint, no webhook. A write that skips a server action (a
  direct client insert into `shot_links`) still gets its in-app row but no push; retries: none in v1.
- **Board Shot batching:** at most one `board_shot` push per Board per recipient per 30 minutes; later Shots in
  the window only add to the in-app list. Exact window is gate G3.
- **Payload:** `{ title, body, url }` only, built on the server. Body names the actor by Display name or Username
  and the Board by name. No image, no Shot thumbnail, no EXIF, no signed URL.
- **Service worker:** `public/sw.js` gains `push` (show the notification, set the app badge where supported) and
  `notificationclick` (focus an open window or open `url`). The offline cache rules stay as they are.
- **Install help:** where the browser fires `beforeinstallprompt`, the section's not-installed state shows an
  "Install app" button that calls the saved event's `prompt()`. On iOS (not standalone) it shows the two-step
  Share guide with the Share icon drawn. Installed (`display-mode: standalone`) hides both. A dismissal is
  remembered on the device. This partly reverses the 4.6 spec's "no custom install button" line (DL entry).
- **UI:** a "Notifications" section in Me (state per device: unsupported, needs Home Screen, off, on, blocked);
  an in-app list at `/notifications` with mark-all-read; unread dot on the nav. Specs come from `ui-designer`.
- **Config:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (server-only except the
  public key), documented in `.env.example` and
  [local-development.md](../engineering/local-development.md).

## Out of scope

Reminders of any kind, streak or inactivity nudges, email or SMS, comments or reactions (none exist yet),
native apps, scheduled or digest notifications, notification sound settings, push to signed-out devices,
retry queues.

## Decision gates

| Gate | Question | Decision |
|---|---|---|
| G1 | Confirm platform support table against current vendor docs | Owner, 2026-10-19: owner verifies on a real iPhone (Home Screen) in the final E2E subtask; Android via desktop Chrome only |
| G2 | How the dispatcher reads another user's subscriptions | Owner, 2026-10-19: narrow service-role access in the identity dispatcher only, called from `after()` (new ADR, see Security notes) |
| G3 | Board Shot batching window | Owner, 2026-10-19: 30 minutes per Board per recipient |
| G4 | Defaults for a new subscription | Owner, 2026-10-19: all kinds on; the member opted in by tapping the button |
| G5 | New dependency `web-push` | Owner, 2026-10-19: approved |
| G6 | Lock-screen text | Owner, 2026-10-19: names and Board title (no generic text) |

## Acceptance criteria

- [ ] On desktop Chrome (Android stand-in) and on a real iPhone (iOS 16.4+, Home Screen), turning notifications on in Me saves one
      `push_subscriptions` row for that device; turning it off deletes it.
      Not ticked (G1): real subscribe on a Home Screen iPhone and on Android; E2E skips this (no VAPID key in the test
      environment). Unit and DB tests cover the register and delete paths.
- [x] In iOS Safari (not installed), Me shows the two-step Add to Home Screen guide instead of the button.
      Evidence: N3 unit tests; E2E iPhone-tab test ([N3](../planning/records/261019b_notifications/N3.md)).
- [x] Where `beforeinstallprompt` fired, "Install app" opens the system install prompt; once installed, no
      install help shows.
      Evidence: N3 unit tests on `installPlatform`; E2E install-help test (prompt called once, Not now remembered).
- [x] The permission prompt appears only after the button tap (unit test: no `requestPermission` call on mount).
      Evidence: N3 unit test; E2E Me test (granted permission, never prompts on load).
- [x] Each v1 event creates one `notifications` row for the right recipient and none for anyone else (RLS and
      RPC tests).
      Evidence: N1 DB tests (`notification-triggers.test.ts`, [N1](../planning/records/261019b_notifications/N1.md)); E2E friend request, Board invite and Board Shot tests.
- [x] A decline, a withdraw and a member's own actions create no row and send no push.
      Evidence: N1 trigger tests; E2E silent-decline test (DL-0052).
- [x] A member cannot read, insert or delete another member's subscriptions, notifications or prefs (RLS tests:
      owner can, other user cannot, signed out cannot).
      Evidence: N1 RLS tests for all four tables and the functions.
- [x] The dispatcher sends only the caller's own claimed rows, and a second call sends nothing (unit test).
      Evidence: N2 `dispatch.test.ts` ([N2](../planning/records/261019b_notifications/N2.md)).
- [x] A `410` from the push service deletes that subscription.
      Evidence: N2 `dispatch.test.ts`.
- [x] Turning a kind off, or muting a Board, stops its pushes; the in-app list still shows the events.
      Evidence: `tests/unit/identity/dispatch.test.ts` (kind off and mute skip the send), `tests/db/board-mute-action.test.ts` (mute is stored for members only); E2E shows a muted Board still lists its rows. A real push stopping on a device is part of the iPhone test.
- [x] Two Shots on one Board within the batching window send one push.
      Evidence: N1 batching tests (`push_due`, DL-0058); E2E Board Shots test (one row per Shot inside 30 minutes).
- [x] Tapping a notification opens its `url` and marks the row read.
      Evidence: N4 `openNotification` tests; E2E open-route tests. The tap on a real lock screen is part of the iPhone test.
- [x] Payloads contain no image, signed URL or EXIF (unit test on the payload builder).
      Evidence: N2 `notification-text.test.ts`.
- [x] Phone (390 px) and laptop (1440 px) widths, keyboard path and axe pass on Me and `/notifications`.
      Evidence: E2E at 390 px and 1440 px with axe on Me (Off, Blocked, iPhone-tab states) and `/notifications`; the On state needs a VAPID key and is part of the iPhone test.

## Security and privacy notes

- **Service-role exception (G2):** the dispatcher must read the recipient's `push_subscriptions`, which no
  user session may read. A **new ADR** records a narrow, server-only exception: one identity `server/` module,
  called only from `after()` with the caller's id from `getUser()`, which claims the caller's unsent rows, reads
  subscriptions, prefs and the actor's and Board's names, and deletes expired subscriptions. It never answers a user's read request, so the AGENTS.md rule stands. A security definer RPC is
  rejected: any client with the anon key could call it and obtain another member's endpoint and keys, which is
  enough to push to them. **Approver: Security / the owner, before any code.**
- **Endpoint + keys are secrets** for that device: never logged, never returned to any client, deleted on `410`
  and on account delete (`on delete cascade` from `auth.users`, and PRD 8 delete covers it).
- **No public endpoint:** dispatch takes no request input; it reads rows the database wrote, so no caller can
  choose the text or the recipient.
- **`actor_id` stays server-side:** the recipient reads the list through a definer function that returns names,
  never another member's id ([ADR 0038](../adr/0038-friends-and-direct-board-invites.md)).
- **Silent decline holds:** no event reveals that a request or invite was declined.
- **Privacy model:** payload text shows only what the recipient may already see in the app (Display name rules,
  glossary). Lock-screen text is visible to anyone holding the phone; v1 keeps it to names and Board titles (G6).
- **Third parties:** Apple, Google and Mozilla push services receive encrypted payloads and delivery metadata.
  Owner decision 2026-10-19: no formal processor review for this private app; the privacy model doc and the
  About page gain one line saying notifications travel through the device vendor's push service. This is not a
  legal conclusion that no obligation applies.
