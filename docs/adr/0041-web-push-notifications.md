# 0041 — Web Push for social events: trigger-written notifications, after() dispatch, a narrow service-role sender (amends 0019 and 0040)

- Status: Accepted (owner, as Security approver, 2026-10-19) · Date: 2026-10-19 · Amends
  [ADR 0019](0019-server-only-sign-up.md) and [ADR 0040](0040-admin-account-management.md) (the lists of permitted
  service-role uses)

## Context

Members learn about a Friend request, a Board invite or a new Board Shot only by opening the app. There is no email
([ADR 0018](0018-username-password-invite.md)), and the
[design spec](../superpowers/specs/2026-10-15-photo-academy-design.md) listed push notifications under Rejected.
[PRD 9](../prd/09-notifications.md) reopens that for events caused by other people: an in-app list plus Web Push from
the installed PWA. The owner decided gates G1 to G6 on 2026-10-19.

Platform facts that shape the design:

- iOS delivers Web Push only to a PWA added to the Home Screen (iOS 16.4 and later), and asks for permission only
  from a user gesture.
- Every push must show a notification (`userVisibleOnly`).
- Delivery is best effort: push services may drop or delay a message.
- `shot_links` accepts direct inserts under RLS, so a Board Shot does not have to pass through a server action.
- Sending a push needs every recipient's endpoint and keys, which no user may read about another member.
- ADR 0019 and ADR 0040 allow the service-role key for Auth writes only. Any other use needs a new ADR.

## Options

1. **A.** A database webhook (`pg_net`) calling a public `/api/notifications/dispatch` with a shared secret. Rejected by
   the owner (2026-10-19): the secret would sit in a migration or in a hand-set production Vault entry, it is the
   first `pg_net` use, local database-to-app networking is brittle, and a public route has to be defended.
2. **B. Triggers write `notifications` rows; the raising server action schedules a narrow dispatcher with `after()`.**
3. **C.** A Supabase Edge Function as the sender. Rejected: service-role code outside the app and its tests.
4. **D.** An inline `await` of the send in the server action. Rejected: the user waits on the push service, on weak
   signal.
5. **E.** A `security definer` RPC that returns subscriptions to the sender. Rejected: any anon-key client could call it and
   obtain another member's endpoint and keys.
6. **F.** Writing notification rows inside the existing RPCs. Rejected: direct `shot_links` inserts would be missed, and
   whole RPC bodies would be copied.

## Decision

Option B (owner decision, 2026-10-19, via the [Blueprint](../planning/current/261019b_notifications.md)). This adds a third
recorded exception to secure-coding R9, next to ADR 0019 and ADR 0040.

**Writes:** `AFTER` triggers on `friendships`, `board_invites` and `shot_links` write `notifications` rows through one
identity-owned definer helper. A trigger takes `actor_id` from `(select auth.uid())`; a null uid (service role, admin
or plain SQL) raises nothing. `undo_decline` raises nothing. `AFTER DELETE` cleanup triggers remove rows that referred
to a Board membership, an invite or a friendship that no longer exists. An `AFTER UPDATE` cleanup trigger deletes the
pair's friend rows when `withdrawn` becomes true, because withdrawing a declined request is an update, not a delete.

**Dispatch:** the server action that raised the event calls `after(() => dispatchNotifications(user.id))`, with the id
from `getUser()`. The user's response does not wait on the push service.

**Scope:** push for actions by other people only. Reminders, streaks and inactivity nudges stay rejected. The design
spec's Rejected line keeps those and points here for social events.

**Permitted service-role operations**, through `createAdminClient()` in `src/lib/supabase/admin.ts`, from a single
call site, `src/domains/identity/server/dispatch.ts` (`server-only`). It is the only module that may perform these
operations and it may perform nothing else. Other contexts reach it only through the identity `index.ts` export. It is
called only from `after()`, with the caller's id from `getUser()`:

1. Update `notifications` set `pushed_at` where `actor_id` is the caller, `push_due` is true and `pushed_at` is
   null, returning the rows (the claim).
2. Select `push_subscriptions`, `notification_prefs` and `notification_board_mutes` for those rows' recipients.
3. For the payload, select the actor's Display name from `public.profiles` and the Board's name from
   `public.boards`, and call one `service_role`-only `security definer` function (empty `search_path`, execute
   granted to `service_role` only) that returns the actor's username. `public.actor_username(uuid)` is revoked from
   `public`, `anon` and `authenticated` by name, because Supabase's default privileges grant execute to `anon` and
   `authenticated` directly, and then granted to `service_role`. The username lives in `auth.users.email` as
   `<username>@users.invalid`, which PostgREST does not expose, and `auth.admin.getUserById` stays forbidden by
   ADR 0040. The function applies the derivation of ADR 0039
   (`supabase/migrations/20261018114707_board_member_usernames.sql`: the part before `@` when the domain is
   `users.invalid`, otherwise null). N1 creates it.
4. Delete the `push_subscriptions` row, by the id read in operation 2, when the push service answers `404` or `410`.

**Amendment to ADR 0040:** its Forbidden list item "Any service-role read or write of `public` tables" gets exactly
one exception, the four operations above in that one module. Everything else in ADR 0040 and ADR 0019 stands.

**Forbidden:**

- Answering any user read request with the service role.
- Reading Shots, R2 keys, EXIF or any table beyond the ones listed above.
- Using the admin client from any other module.
- Logging endpoints, keys or payloads. Log status codes only.

**Name rule:** in all four v1 kinds (`friend_request`, `friend_accepted`, `board_invite`, `board_shot`) the recipient
may already see the actor's Display name (the addressee rule of [ADR 0038](0038-friends-and-direct-board-invites.md),
Board members under [ADR 0039](0039-board-members-see-usernames.md)). Payload text uses the Display name, then the
Username, and ends with "A member" when both are null. This deliberately differs from ADR 0039's "Member N", since
a join order has no place on a lock screen. A payload carries no image, Shot id, signed URL or EXIF. The lock-screen
text names the actor and the Board title (G6).

**No id to clients:** `actor_id` never reaches a client. Recipients read their rows through a definer
`my_notifications()` that returns names, as ADR 0038 requires ("a client never holds another user's id").

**Silent decline holds** ([DL-0052](../ai-methodology/decision-log.md)): a decline, a withdraw and a withdrawn resend
raise no notification and no push.

**Approval:** the owner, as sole maintainer, accepts this ADR and acts as the Security approver for the service-role
exception. No code in subtasks N1 to N5 starts before that.

## Consequences

- Gain: no public endpoint, no shared secret and no `pg_net`, so there is nothing new to defend from the internet.
- Gain: every write path gets an in-app row, including direct `shot_links` inserts, inside the event's transaction.
- Gain: the sender is testable without database-to-app networking, using a fake admin client and a fake `web-push`.
- Cost: the service-role key now also guards push endpoints and keys. A leak exposes them. The controls of ADR 0019
  apply (server-only, never in `NEXT_PUBLIC_*`, client bundles, logs or test containers).
- Cost: lost pushes are accepted: writes that skip a server action get a row but no push
  ([DL-0059](../ai-methodology/decision-log.md)), and so do events whose function instance dies inside `after()`.
  There are no retries.
- Cost: `web-push` is a new dependency (approved by the owner, G5). Its version is pinned and its advisories are
  checked in N2.
- Cost: the push vendors (Apple, Google, Mozilla) see each device's endpoint and message timing. Owner note
  2026-10-19; this is not a legal conclusion, and Privacy review is not concluded here.
- Cost: two Board Shots at the same instant can both push ([DL-0058](../ai-methodology/decision-log.md)). Accepted.
- Cost: custom install help in Me, because iOS delivers push only to the Home Screen app
  ([DL-0060](../ai-methodology/decision-log.md)); it partly reverses a scope line of the 4.6 offline spec.
