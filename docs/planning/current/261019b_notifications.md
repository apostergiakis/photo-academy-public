# Notifications (Web Push for social events) — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-19
> **Status:** In Progress
> **PRD:** [docs/prd/09-notifications.md](../../prd/09-notifications.md)

## 1. Problem Statement

Members only learn about a Friend request, a Board invite or a new Board Shot by opening the app; there is no
email (ADR 0018). PRD 9 adds an in-app notification list and Web Push from the installed PWA for four events
caused by other people, never reminders.

### Constraints

- Privacy in RLS (ADR 0004, 0009). Every new table gets an RLS test: owner can, other user cannot, signed out
  cannot (ADR 0022).
- A client never holds another member's id (ADR 0038): the recipient reads names, not `actor_id`.
- Silent decline holds (ADR 0038, DL-0052): no row and no push for a decline, a withdraw, or a withdrawn resend.
- Service-role key stays server-only; any new use needs an ADR (ADR 0019, `src/lib/supabase/admin.ts:5-8`).
- Free tiers: no extra function invocations per event, no queue, no cron.
- iOS delivers push only to the Home Screen PWA (iOS 16.4+); permission only from a user gesture; every push
  shows a notification (`userVisibleOnly`).
- Lock-screen text: actor name and Board title only (G6). No image, Shot id, EXIF or signed URL in a payload.
- Phone (390 px) and laptop (1440 px), keyboard, WCAG 2.2 AA, `visual-direction.md` bans.
- Local gates only: no GitHub Actions budget (memory: local-green merge grant).
- **Assumption (unverified):** `next/server` `after()` runs on Vercel Fluid Compute after the response for
  server actions as well as route handlers. Impact if wrong: pushes are sent before the response, adding
  latency; N2's Verify checks it against the installed Next.js docs.

### Prior Art

- ADR 0019 (one service-role exception, sign-up only), ADR 0038 (friends, silent decline), ADR 0039 (Board member
  names), ADR 0036 (Board reads), DL-0016 (keepalive route and secret compare).
- Trigger precedent: `add_board_creator_as_member` (`supabase/migrations/20261017101202_boards.sql:231-248`).
- Per-user boolean precedent: `share_by_default` (migration `20261017080315`, `update-share-by-default.ts`,
  `ShareDefaultSwitch.tsx`).
- Nav count precedent: `CountBadge` and the layout counts in `src/app/(app)/layout.tsx:11-41`.
- Sibling Blueprints: [261017c_friends.md](../completed/261017c_friends.md) (feature-branch chaining),
  [261019a_admin-users.md](../completed/261019a_admin-users.md) (reserves ADR 0040 and DL-0056/57 for a service-role
  exception; this Blueprint takes the next numbers).

## 2. Decision Summary

**Chosen approach:** B — trigger-written `notifications` rows; the raising server action schedules an identity
dispatcher with `after()`; the dispatcher uses a narrow service-role read to send Web Push via `web-push`.

**Rationale:** triggers catch every write path (`shot_links` accepts direct inserts under RLS) inside the event's
transaction; `after()` dispatch needs no public endpoint, no shared secret and no `pg_net`, and is unit-testable
without DB-to-app networking.

**Reversibility:** Easy to Moderate. Dropping push is code-only; the three tables and triggers come out with one
fix-forward migration. Stored subscriptions are disposable.

**Human discussion required before implementation:** Yes — migrations, RLS policies and service-role use are on
the strongest-tier list. ADR 0041 needs owner and Security approval before N1 starts.

**Rejected alternatives:**

- A. Database Webhook (`pg_net`) to a public `/api/notifications/dispatch` — rejected by the owner 2026-10-19: the
  secret would sit in a migration or in hand-set prod Vault, first `pg_net` use, brittle local networking, a
  public route to defend.
- C. Supabase Edge Function sender — rejected under G2: service-role code outside the app.
- D. Inline `await` send in the action — the user waits on the push service on weak signal.
- Security definer RPC returning subscriptions — any anon-key client could read another member's endpoint and
  keys.
- Writing rows inside the RPCs — misses direct `shot_links` inserts and means copying whole RPC bodies.

**Decision record:** new ADR `docs/adr/0041-web-push-notifications.md` (reverses the design spec's push rejection
for social events; amends ADR 0019's exception list and ADR 0040's Forbidden list). `DL-0058` (batching on the row at insert), `DL-0059`
(best effort: no push for writes that skip a server action), `DL-0060` (custom install help in N3).

**Owner gates (all decided 2026-10-19, PRD 9):** G1 iPhone-only real-device test, Android via desktop Chrome;
G2 service-role in the dispatcher only, via `after()`; G3 30 minutes; G4 all kinds on; G5 `web-push` approved;
G6 names and Board title on the lock screen.

**Unresolved risks:**

- Two Board Shots at the same instant can both push (batching race) — mitigation: accept; add an advisory lock
  on (recipient, board) only if seen.
- `after()` work is lost if the function instance dies — mitigation: in-app row stays; best effort per PRD.
- iOS behaviour changes between versions — mitigation: N5 owner field test on a real iPhone.
- `web-push` is a new dependency — mitigation: pin the exact version, check its advisories in N2.

## 3. Learner journey

1. On the phone, Maria opens Me → Notifications. In Safari she sees "Add Photo Academy to your Home Screen to get
   notifications" with the steps (N3). *Now what?* She adds it and opens it from the icon.
2. In the installed app she taps "Turn on notifications" and allows the system prompt (N3). The section says "On
   for this device" with three switches: Friends, Board invites, Board shots (N3).
3. Apo sends her a Friend request. Her lock screen shows "apo sent you a friend request" (N1, N2). She taps it and
   lands on `/friends`, the row marked read (N4).
4. She accepts; Apo gets "maria accepted your friend request" (N1, N2).
5. Apo invites her to "Weekend Bingo"; she gets a push that opens `/boards` (N1, N2, N4).
6. Three members post Shots within ten minutes; she gets one push, and all three show in `/notifications` (N1,
   N2, N4). *Now what?* The nav shows an unread dot until she opens the list (N4).
7. The Board is noisy; she mutes it from the Board page (N4). Later pushes stop; the list still fills.
8. On the laptop she opens `/notifications`, sees the same list, marks all read (N4).
9. Out of scope: reminders, email, digests, sounds, push for her own actions.

## 3a. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/09-notifications.md |
| Spec | docs/superpowers/specs/2026-10-15-photo-academy-design.md § Rejected (line 223), 4.6 PWA |
| Decisions | ADR 0004, 0009, 0014, 0019, 0036, 0038, 0039, the new ADR 0041; DL-0016, DL-0052, DL-0055 |
| Engineering | docs/engineering/practices.md, glossary.md, data-model.md, local-development.md |
| Design | docs/design/visual-direction.md |
| Standards | AGENTS.md |

**Skills (resolved paths):**

- Database & RLS: `.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`
- Security: `.agents/skills/secure-coding/SKILL.md`
- Server code: `.agents/skills/nextjs-supabase-patterns/SKILL.md`, `.agents/skills/react-best-practices/SKILL.md`
- UI: `.agents/skills/ui-implementation/SKILL.md`
- E2E: `.agents/skills/e2e-verification/SKILL.md`
- Docs: `.agents/skills/writing-lint-clean-markdown/SKILL.md`

**Key files in the codebase:**

- `supabase/migrations/20261018001442_friendships.sql` — `send_friend_request` (:131-227; returns `'sent'` at
  :191, :201-204, :216 and `'accepted'` at :208-211), `respond_friend_request` (:230-258).
- `supabase/migrations/20261018054606_board_invites.sql` — `invite_to_board` (:99-139, insert at :137).
- `supabase/migrations/20261017130137_board_shots.sql` — `shot_links.board_id`, `create_shot` (security invoker,
  :180-256), direct-insert policy (:117-131).
- `src/lib/supabase/admin.ts` — the only service-role client; `src/domains/identity/server/sign-up.ts` its only
  caller.
- `src/lib/env.ts`, `.env.example` (line 2 forbids `NEXT_PUBLIC_*` today), `tests/unit/lib/env.test.ts`.
- Event actions: `src/domains/identity/server/friend-actions.ts:18,53`,
  `src/domains/challenges/server/create-board.ts:181`, `src/domains/shots/server/uploads.ts:135`.
- `public/sw.js` (cache `offline-v2`), `src/app/_components/SwRegister.tsx`.
- `src/app/(app)/me/page.tsx`, `src/app/(app)/_components/nav.tsx`, `CountBadge.tsx`, `src/app/(app)/layout.tsx`.

## 4. Subtasks

### 4.1 N0 — ADR 0041: Web Push and the dispatcher's service-role exception

**What:** `docs/adr/0041-web-push-notifications.md` and its README row; `DL-0058`, `DL-0059`, `DL-0060` in
`docs/ai-methodology/decision-log.md`; the third exception in `.agents/skills/secure-coding/SKILL.md` R9 and the
service-role bullet of `AGENTS.md`; a note in the design spec's Rejected list linking ADR 0041 (push for
social events allowed, reminders still rejected). The `src/lib/supabase/admin.ts` comment changes in N2, with the
code. The ADR records:

- Context: no email, spec rejected push, owner gates G1-G6.
- Decision: approach B above, rejected A, C, D and the definer RPC.
- Service-role exception, permitted operations only, from one module `src/domains/identity/server/dispatch.ts`
  (`server-only`), called only from `after()` with the caller's id from `getUser()`:
  - update `notifications` set `pushed_at` where `actor_id` = caller, `push_due`, `pushed_at is null`
    (the claim), returning rows;
  - select `push_subscriptions` and `notification_prefs` and Board mutes for those rows' recipients;
  - for the payload, select the actor's Display name from `profiles` and the Board's name from `boards`, and call
    one `service_role`-only definer function that returns the actor's username (the ADR 0039 derivation; N1
    creates it); `auth.admin.getUserById` stays forbidden by ADR 0040;
  - delete a `push_subscriptions` row, by the id read earlier, on `404`/`410`.
- Amendment: ADR 0040's Forbidden item "any service-role read or write of `public` tables" gets this module's
  operations as its only exception.
- Forbidden: answering any user read request, reading Shots, R2 keys, EXIF, any other table.
- Name rule: in all four v1 kinds the recipient may already see the actor's Display name (ADR 0038, 0039), so
  payload text uses Display name, falling back to Username.
- Consequences: lost pushes are accepted; endpoint and keys are device secrets, never logged.

**Verify:** `./run checks` (markdown lint clean); owner and Security approve ADR 0041 (Status Proposed until then).

**Required skills:** Documentation, Architecture

**Agent:** technical-writer (architect reviews the ADR)

**Branch:** `docs/adr-0041-web-push`

**Base:** `main`

**Status:** merged (#140)

**Acceptance criteria:**

- [ ] ADR 0041 lists permitted operations, the single call site, the `getUser()` origin of the actor id, and the
      forbidden uses exactly as above.
- [ ] ADR 0041 amends ADR 0040's Forbidden list explicitly and names the tables for each operation.
- [ ] README row, DL-0058, DL-0059 and DL-0060 appended; spec Rejected line links ADR 0041.
- [ ] `secure-coding` R9 and `AGENTS.md` list the dispatcher as the third exception.
- [ ] Owner and Security approval recorded in the ADR before N1 starts.

**Design spec:** none — documentation only.

**Docs to update (ADR 0015):** the ADR, ADR README, decision log, design spec Rejected line, `secure-coding` R9,
`AGENTS.md`, PRD 9 wording.

**Context pointers:** PRD 9 Security notes; ADR 0019; architect analysis in the Appendix.

**Testing requirements:** none — documentation only (markdown lint).

**Security considerations:** this ADR is the authorisation for the only new service-role use; it must not grant
reads beyond the four listed.

---

### 4.2 N1 — Schema: tables, triggers, batching, RLS

**What:** one migration via `./run db:migration notifications`:

- `push_subscriptions (id, user_id → auth.users on delete cascade, endpoint text unique, p256dh, auth,
  user_agent, created_at)`. Owner select, insert, delete own rows only; endpoint limited to https on the four push
  service hosts (SSRF), at most 10 rows per user (`23514`).
- `public.register_push_subscription(endpoint, p256dh, auth, user_agent)` security definer: upsert by endpoint for
  the caller; another user on the same browser takes the row over (DL-0063).
- `notifications (id, user_id → auth.users cascade, kind text check in four kinds, actor_id → auth.users cascade,
  board_id → boards cascade, shot_id → shots (deferrable, no cascade), push_due boolean, pushed_at, read_at,
  created_at)`. No `friendship_id`: `friendships` has a composite key, so friend rows are found by recipient, actor
  and kind. No client insert or delete. Owner `update (read_at)` only; column grants exclude `actor_id` and
  `shot_id`.
- `private.board_push_windows (user_id, board_id, due_at)`: keeps the 30-minute batching window of a due row that a
  cleanup deletes (DL-0064).
- `notification_prefs (user_id pk, friends, board_invites, board_shots boolean default true)` and
  `notification_board_mutes (user_id, board_id → boards cascade, pk both)`. Owner-only CRUD.
- `private.raise_notification(recipient, kind, actor, subject…)` security definer, empty search_path, execute
  revoked from public, anon, authenticated; skips recipient = actor.
- AFTER triggers:
  - `friendships` INSERT with status `pending` → `friend_request` to the addressee; UPDATE where requester or
    status changed to `pending` → `friend_request`; UPDATE to `accepted` from any other status →
    `friend_accepted` to the requester (covers both `respond_friend_request` and the `send_friend_request`
    `'accepted'` branch). A withdrawn resend that keeps `declined` raises nothing.
  - `board_invites` INSERT → `board_invite` to the invitee.
  - `shot_links` INSERT `when (new.board_id is not null)` → `board_shot` to every other current
    `board_members` row; `push_due` = no earlier `board_shot` row for that recipient and Board with
    `push_due` in the last 30 minutes.
  - Every trigger takes `actor_id` from `(select auth.uid())`; a null uid raises nothing.
  - AFTER UPDATE cleanup: `friendships` where `withdrawn` becomes true (withdrawing a declined request is an
    update) deletes the pair's friend rows.
  - AFTER DELETE cleanup: `board_members` (delete Board rows where the leaver is recipient or actor),
    `board_invites` (delete its `board_invite` row), `friendships` (delete the pair's friend rows).
- `public.my_notifications()` security definer: the caller's rows with `kind`, actor name (Display name, then
  Username, per ADR 0039 rules), Board name, target path, `read_at`, `created_at`; never `actor_id`.
- `public.actor_username(p_user_id uuid)` security definer (in `public` so the dispatcher can call it over RPC), empty search_path, `revoke execute on function
  public.actor_username(uuid) from public, anon, authenticated` then grant to `service_role` only (Supabase default
  privileges grant execute to anon and authenticated by name): the ADR 0039 `users.invalid` derivation, for the dispatcher (ADR 0041).
- `public.mark_notifications_read(p_id uuid default null)`: one row or all of the caller's.
- Regenerate types with `./run db:types`.

**Verify:** `./run db:reset` (pre-approved by this Blueprint, local only) then `./run test:db`.

**Required skills:** Database & RLS, Test Generation, Security Review

**Agent:** supabase-migration-engineer

**Branch:** `feat/notifications-schema`

**Base:** `feat/notifications` (integration branch cut from `main` after N0 merges)

**Status:** in review (#146)

**Acceptance criteria:**

- [x] Each v1 event creates exactly one row for the right recipient, through both `create_shot` and a direct
      `shot_links` insert.
- [x] Decline, withdraw, withdrawn resend, undo-decline, cancel invite, remove friend and own actions create no
      row.
- [x] Leaving a Board, cancelling an invite, removing a friend and withdrawing a declined request delete the rows
      that referred to them.
- [x] `actor_username` runs for `service_role` only; `authenticated` and `anon` are refused.
- [x] A second Board Shot within 30 minutes gets `push_due = false`; after 30 minutes `true`.
- [x] `my_notifications()` never returns an id of another user; `actor_id` is not selectable by `authenticated`.
- [x] RLS: owner can, other user cannot, signed out cannot, for all four tables and both functions.
- [x] Tests pass: `tests/db/notifications-rls.test.ts`, `push-subscriptions-rls.test.ts`,
      `push-subscriptions-validation.test.ts`, `notification-prefs-rls.test.ts`, `notification-triggers.test.ts`,
      `notifications-rework.test.ts`. Evidence: [N1 record](../records/261019b_notifications/N1.md).

**Design spec:** none — no UI.

**Docs to update (ADR 0015):** `docs/engineering/data-model.md` (four tables, triggers, functions);
`src/domains/identity/README.md` (owned tables); glossary entries **Notification**, **Push subscription**, **Board mute**.

**Context pointers:** ADR 0041; friendships, board_invites and board_shots migrations above; `tests/db/helpers.ts`,
`friend-rpcs.test.ts`, `board-invite-rpcs.test.ts`, `create-shot.test.ts` as test precedents.

**Testing requirements:**

- Positive: four kinds raised; mark one and mark all read.
- Negative: other user reads, updates or deletes rows; `actor_username` as `anon` and as `authenticated`; withdrawing a declined
  request leaves no friend row and raises nothing; signed out; client insert into `notifications`; select of
  `actor_id`; calling `raise_notification` directly.
- Red first: tables and functions do not exist.
- RLS: all four tables, anon key, real test users.
- E2E: none (N5).
- Contract: trigger reads `friendships`, `board_invites`, `shot_links`, `board_members` column names owned by
  identity and challenges; `notification-triggers.test.ts` pins them.

**Security considerations:** definer functions with empty search_path and revoked execute; column grants exclude
`actor_id`; cascade deletes so account delete (PRD 8) removes subscriptions.

---

### 4.3 N2 — Dispatcher and send path

**What:**

- Install `web-push` (exact version pinned; G5 approved) and its types.
- `src/lib/env.ts` + `.env.example` + `tests/unit/lib/env.test.ts`: `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
  (server-only, optional: unset means dispatch is a no-op) and `NEXT_PUBLIC_VAPID_PUBLIC_KEY`; change the
  `.env.example` line 2 comment to allow exactly this one public value.
- `src/domains/identity/domain/notification-text.ts`: pure `notificationPayload(kind, actorName, boardName)` →
  `{ title, body, url }` with the G6 wording; `url` is `/notifications/open/<id>`.
- `src/domains/identity/server/dispatch.ts` (`server-only`): `dispatchNotifications(actorId)` — claim, read subs
  and prefs and mutes, build payloads, `webpush.sendNotification`, delete on `404`/`410`, log only status codes.
  Update the comment in `src/lib/supabase/admin.ts` to name ADR 0041. Claim only recent rows (a direct
  `shot_links` insert leaves its row unclaimed, DL-0059). The four push hosts of the N1 allowlist need
  vendor-doc verification: Apple is resolved to a widening in N3, the rest stay open (DL-0065).
- Export from `src/domains/identity/index.ts`; call with `after(() => dispatchNotifications(user.id))` in
  `sendFriendRequestAction`, `respondFriendRequestAction`, `inviteToBoardAction` and `confirmUpload`, only on
  success.

**Verify:** `./run test tests/unit/identity` then `./run checks`; confirm `after()` behaviour in server actions
against the installed Next.js docs (`node_modules/next/dist/docs` or context7).

**Required skills:** Implementation, Security Review, Test Generation

**Agent:** implementer (strongest tier: service-role use)

**Branch:** `feat/notifications-dispatch`

**Base:** `feat/notifications` (schema merged)

**Status:** in review (#148)

**Acceptance criteria:**

- [x] A call claims and sends only rows whose actor is the caller; a second call sends nothing.
- [x] Kind off or Board muted → no send, row still claimed.
- [x] `410` deletes the subscription; other errors keep it and log the status only.
- [x] Unset VAPID keys → no-op, no throw.
- [x] Payload contains no image, Shot id, signed URL or EXIF.
- [x] The four actions schedule dispatch on success only, never on error or validation failure.
- [x] Tests pass: `notification-text.test.ts`, `dispatch.test.ts` (fake `web-push`, fake admin client), action
      tests updated. Evidence: [N2 record](../records/261019b_notifications/N2.md).

**Design spec:** none — no UI (copy fixed in `notification-text.ts`, reviewed by ui-designer in N3).

**Docs to update (ADR 0015):** `docs/engineering/local-development.md` (VAPID key generation
`./run npm exec -- web-push generate-vapid-keys`, env vars); `src/domains/identity/README.md` (export, service-role note);
`docs/engineering/architecture.md` (send path).

**Context pointers:** ADR 0041; `src/lib/supabase/admin.ts`; `sign-up.ts`; `src/app/api/cron/keepalive/route.ts`
for logging only codes.

**Testing requirements:**

- Positive: one row → one send per subscription.
- Negative: rows of another actor untouched; disabled kind; mute; `410`; no keys.
- Red first: module does not exist.
- RLS: none new (service-role path is unit-tested with a fake; N1 covers tables).
- E2E: none (N5).
- Contract: dispatcher reads N1 column names; `dispatch.test.ts` uses generated types so a rename fails typecheck.

**Security considerations:** service-role only in `dispatch.ts`; actor id from `getUser()`, never from input;
endpoint and keys never logged; `VAPID_PRIVATE_KEY` server-only.

---

### 4.4 N3 — Device opt-in: service worker and Me settings

**What:**

- `public/sw.js`: `push` handler (`showNotification` with title, body, icon, `data.url`; `setAppBadge` when
  present) and `notificationclick` (focus an open client at that URL or `clients.openWindow`). Caching rules and
  the `offline-v2` name stay unchanged.
- `src/domains/identity/server/push-subscription-actions.ts`: `savePushSubscription` and
  `deletePushSubscription` (Zod-validated endpoint https URL, keys base64url, `getUser()`); save through
  `register_push_subscription`, map `23514` to "this browser's push service isn't supported" (at the device cap the RPC evicts the oldest, DL-0066). Tighten takeover (DL-0063): allow it
  only when the caller supplies the row's current `p256dh` and `auth`, by a new migration with a red-first test. The same migration widens the Apple host
  of the endpoint CHECK to any subdomain of `push.apple.com`, with red-first tests (DL-0065).
- `src/domains/identity/server/notification-prefs.ts`: read and update the three kinds (precedent
  `update-share-by-default.ts`).
- `src/domains/identity/ui/NotificationsSection.tsx` (`'use client'`): states unsupported, needs Home Screen
  (iOS Safari not standalone), off, on, blocked; "Turn on notifications" calls `Notification.requestPermission()`
  only from the click, then `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`; three kind
  switches; "Turn off on this device".
- Install help in the same section: `src/domains/identity/domain/install-platform.ts`, a pure
  `installPlatform({ userAgent, maxTouchPoints, standalone, hasInstallPrompt })` → `installed | promptable | ios |
  unsupported` (iPadOS reports as Mac: use `maxTouchPoints`). `promptable`: "Install app" button calling the
  saved `beforeinstallprompt` event's `prompt()` (captured with `preventDefault()` on mount; one use per event).
  `ios`: two-step guide, Share icon (Lucide `Share`) then "Add to Home Screen", noting Safari's bottom bar on
  iPhone and top bar on iPad. Dismissal stored in `localStorage` inside try/catch.
- Mount in `src/app/(app)/me/page.tsx`.

**Verify:** `./run test tests/unit/identity` then `./run checks`; manual 390 px and 1440 px, keyboard.

**Required skills:** Design, Implementation, Test Generation

**Agent:** ui-designer (spec), then implementer

**Branch:** `feat/notifications-settings`

**Base:** `feat/notifications` (schema and dispatcher merged)

**Status:** in review

**Acceptance criteria:**

- [x] No `requestPermission` call on mount (unit test).
- [x] iOS Safari not installed shows the two-step Share guide, not the button.
- [x] `promptable` shows "Install app", which calls `prompt()` once from the click; `installed` shows no install
      help (unit tests on `installPlatform` for iPhone, iPad-as-Mac, Android, desktop, standalone).
- [x] On → one `push_subscriptions` row; Off → row deleted and `unsubscribe()` called.
- [ ] Kind switches persist and work without JavaScript where possible (precedent `ShareDefaultSwitch`).
      Saving is DB-proved; the browser On state is unreachable without a VAPID key, so N5 checks it.
- [x] `sw.js` push and click handlers covered by a unit test that loads the worker with a fake `self`.
- [ ] Phone and laptop widths, keyboard path, labels and contrast.
      Met for the Off and iOS states only; the other states are checked in N5.

**Design spec:** `docs/design/specs/N3-notifications-settings.md`, starting from the Me page and
`ShareDefaultSwitch`; includes the payload copy from N2.

**Docs to update (ADR 0015):** `src/domains/identity/README.md`; `docs/engineering/architecture.md` (PWA push);
`DL-0060` (custom install help, partly reversing the 4.6 spec's "no custom install button" line).

**Context pointers:** PRD 9 platform table; `public/sw.js`; `SwRegister.tsx`; `me/page.tsx`.

**Testing requirements:**

- Positive: subscribe, unsubscribe, toggle kinds.
- Negative: invalid endpoint (non-https, other scheme) rejected; signed out rejected; denied permission shows
  blocked state.
- Red first: section and actions do not exist.
- RLS: covered by N1.
- E2E: none (N5).
- Contract: subscription JSON shape from the browser → Zod schema; unit test with a real `PushSubscription.toJSON()`
  fixture.

**Security considerations:** endpoint must be `https:` (Zod) to avoid storing arbitrary URLs the server later
POSTs to (SSRF); actions authenticate and validate inside; no secret in client code (public key only).

---

### 4.5 N4 — In-app list, open route, unread dot, Board mute

**What:**

- `src/app/(app)/notifications/page.tsx` (thin) and `src/domains/identity/ui/NotificationList.tsx`: rows from
  `my_notifications()`, newest first, unread styling, "Mark all read", empty state.
- `src/app/(app)/notifications/open/[id]/route.ts`: authenticated GET; Zod uuid; marks that row read via
  `mark_notifications_read`; redirects to the target path the database returns (never a path from the query
  string); unknown id → `/notifications`.
- Unread dot: unread count read in `src/app/(app)/layout.tsx` with the fail-soft pattern; dot on a Notifications
  link in `nav.tsx` (Sidebar, TopBar on phone).
- Board mute: "Mute notifications" toggle on the Board page, challenges `ui/` calling an identity export
  (`setBoardMuted`).
- Revalidate the layout after mark-read and mute.
- Clear the app badge when the list opens (N3's `sw.js` clears it on a notification click only).

**Verify:** `./run test tests/unit` then `./run checks`; manual 390 px and 1440 px, keyboard.

**Required skills:** Design, Implementation, Test Generation

**Agent:** ui-designer (spec), then implementer

**Branch:** `feat/notifications-list`

**Base:** `feat/notifications` (schema, dispatcher and settings merged)

**Status:** in review

**Acceptance criteria:**

- [ ] List shows the four kinds with names and Board titles; no id of another user reaches the client.
      Only the friend kind was seen in a browser; N5 checks the other three.
- [x] Open route marks the row read and redirects only to a database-derived path; another user's id redirects
      to `/notifications` without marking.
- [ ] Unread dot appears with unread rows and clears after Mark all read; a read error hides it.
      The error path is unit-only and JS-off Mark all read is unreachable (as on `/friends`); N5 checks both.
- [ ] Mute stops pushes for that Board (dispatcher reads mutes) and rows still appear.
      The dispatcher path was not exercised in a browser; N5 checks it.
- [x] Phone and laptop widths, keyboard path, axe-ready labels.

**Design spec:** `docs/design/specs/N4-notifications-list.md`, starting from the Friends page and `CountBadge`.

**Docs to update (ADR 0015):** `src/domains/identity/README.md`, `src/domains/challenges/README.md` (mute toggle),
glossary **Board mute**.

**Context pointers:** `nav.tsx`, `CountBadge.tsx`, `layout.tsx`, `friends/page.tsx`, Board page.

**Testing requirements:**

- Positive: list, mark one, mark all, mute and unmute.
- Negative: signed out redirected to login; open route with another user's id or a non-uuid; open redirect
  attempt via query string ignored.
- Red first: page, route and exports do not exist.
- RLS: covered by N1.
- E2E: none (N5).
- Contract: `my_notifications()` return shape → generated types → list component test.

**Security considerations:** open route takes only a uuid and redirects to a server-derived same-origin path;
mute action authenticates and checks membership via RLS.

---

### 4.6 N5 — E2E and PRD close

**What:** `tests/e2e/notifications/notifications.spec.ts` (Playwright with axe, phone and laptop): two members,
Friend request → row in the list and unread dot → open → read; Board Shot batching shows two rows; Me settings
states with a granted-permission context (Chromium push subscription where supported). The On state, the kind switches (including without JavaScript) and the blocked help are checked with a VAPID key in the E2E environment and on the owner's iPhone. The list shows all four kinds, the unread dot's error path and JS-off Mark all read are checked, and mute is stored while rows still appear (E2E); push suppression is unit-tested. Owner field test on a real
iPhone (G1): install, turn on, receive each kind, tap through. Tick PRD 9 acceptance criteria with evidence;
move this Blueprint to `completed/`.

**Verify:** `./run test:e2e tests/e2e/notifications` then a full `./run test:e2e`; owner iPhone checklist signed.

**Required skills:** E2E Verification, Documentation

**Agent:** test-writer, then verifier, then technical-writer

**Branch:** `test/notifications-e2e`

**Base:** `feat/notifications` after N1-N4 merge into it

**Status:** in review

**Acceptance criteria:**

- [ ] E2E passes at 390 px and 1440 px with axe clean.
- [ ] Owner confirms on iPhone (Home Screen) that all four kinds arrive and open the right screen.
- [ ] PRD 9 acceptance criteria ticked with evidence; docs map and README list Notifications as built.

**Design spec:** none — no new UI.

**Docs to update (ADR 0015):** PRD 9 ticks, `README.md`, `docs/README.md`, onboarding guide feature list.

**Context pointers:** `.agents/skills/e2e-verification/SKILL.md`; `tests/e2e/friends/` helpers.

**Testing requirements:**

- Positive: journey steps 2-8 except the real push delivery (owner field test).
- Negative: a non-member sees no Board rows; declined request raises nothing.
- Red first: spec added before the PRD is marked built; fails without N4.
- E2E: this subtask.
- Contract: none — end to end.

**Security considerations:** test users via sign-up with the invite code; no real VAPID private key committed
(test keys generated per run or from `.env.test.local`).

## 5. Execution Plan

**Estimated scope:** about 900-1,200 lines of production code across ~25 files, plus one migration; tests
excluded.

**One subtask = one run of autonomous execution = one draft PR.**

| Subtask | Base | Can run with |
|---|---|---|
| N0 ADR | `main` | none — blocks all |
| N1 schema | `feat/notifications` | none — blocks N2-N4 |
| N2 dispatcher | `feat/notifications-schema` | N4 |
| N3 settings | `feat/notifications-dispatch` | N4 |
| N4 list | `feat/notifications-schema` | N2, N3 |
| N5 E2E | `feat/notifications` | none |

- **Order:** N0 → owner and Security approve → cut `feat/notifications` → N1 → (N2 → N3) in parallel with N4 →
  N5 → one PR `feat/notifications` → `main`, then push the migration to prod (supabase push grant) and set the
  three VAPID env vars in Vercel (owner, hosted service).
- **Gates:** local only. `./run checks` every subtask; `./run test:db` for N1 and any subtask touching SQL;
  `./run test:e2e` in N5.
- **Cut from scope:** retries and queues, digests, reminders, sounds, Declarative Web Push, Android real-device
  test (G1).
- **Cleanup owed:** none.

## 6. Execution Record

Per-subtask records live in `docs/planning/records/261019b_notifications/`.

- N0: merged; ADR 0041 accepted by the owner 2026-10-19, [PR 140](#140). [Record](../records/261019b_notifications/N0.md).
- N1: in review. [Record](../records/261019b_notifications/N1.md).
- N2: in review. [Record](../records/261019b_notifications/N2.md).
- N3: in review. [Record](../records/261019b_notifications/N3.md).
- N4: in review. [Record](../records/261019b_notifications/N4.md).
- N5: in review. [Record](../records/261019b_notifications/N5.md).

## Appendix

### Planning record

| Step | Who |
|---|---|
| Trace event sources (friend, invite, shot link, triggers, pg_net) | `Explore` |
| Trace PWA, service-role client, env, routes, Me, nav, sibling Blueprint | `Explore` |
| Approaches, triggers vs RPCs, batching, ADR scope, privacy traps | `architect` |
| Dispatch decision (after() over webhook) | owner, 2026-10-19 |
| Gates G1-G6 | owner, 2026-10-19 (PRD 9) |

### Analysis summary

- Decisive factor: security surface. B has no public endpoint and no stored secret; A adds both.
- `shot_links` accepts direct inserts under RLS, so only a trigger writes every `board_shot` row; B accepts that
  such writes get no push.
- `send_friend_request` has an `'accepted'` branch (`friendships.sql:208-211`) that must raise
  `friend_accepted`; the UPDATE trigger covers it.
- PRD 9 corrected: `board_invite` opens `/boards`, not `/friends`.

### Required approvals and owner

- ADR 0041 service-role exception: **Security and the owner**, before N1.
- `web-push` install: owner, approved 2026-10-19 (G5).
- Prod migration push and Vercel env vars: owner (hosted services).
- Privacy of push vendors: owner note 2026-10-19; not a legal conclusion.

### Control mapping

SOC2-CC6.1, SOC2-CC6.3, ISO-A.8.3, ISO-A.8.24, GDPR-Art.25, GDPR-Art.32
