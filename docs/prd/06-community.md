# PRD 6 — Community (sharing + Everyone walls)

Depends on: PRD 2 · Estimate: ~1 week

## Goal

Opt-in sharing so assignment walls become a source of inspiration, with basic moderation.

## User stories

- As a user, my shots are private by default; I can tick "Share to Everyone" on upload or tap the share icon on any thumbnail.
- As a user, I can set "share my assignment shots by default" in my profile.
- As a learner, an assignment wall has My / Everyone tabs; Everyone can be filtered by device (camera / phone).
- As a viewer, I see others' EXIF settings in the lightbox.
- As a user, I can report a shared shot; it is hidden from Everyone immediately.
- As admin, I review reports: restore, or remove from Everyone (DL-0036; nothing is deleted).
- As a viewer, I can give a **Reaction** on a shared shot from a fixed set of learning prompts (for example "Great light", "Try a lower angle").
- As a shot owner, I see the Reactions on my own shots; nobody else does.

## Scope

- `shots.is_shared`, `shots.is_hidden`, `profiles.share_by_default`, `reports` table.
- RLS: shared & not hidden → readable by all logged-in users.
- Admin review screen (admin = `profiles.is_admin`).
- `reactions` table: one Reaction per (shot, reactor, prompt). The prompt set is fixed in `content/` (about 6-8 short prompts, original text), not free text. Reactions replace the earlier "no likes" scope.
- Reactions are shown **only to the shot owner**, as prompts with no counts and **without the reactor's name** (owner decision 2026-10-15), on walls, lightbox and everywhere else; walls show no reaction data for other viewers. A reactor can retract their own.
- Reactions are allowed only on shots the reactor can read through the Everyone tab (shared, not hidden), and not on own shots.
- Unshare takes effect immediately (signed URLs are 1h max).

## Out of scope

Like or reaction counts, free-text comments, follows, public (logged-out) pages, critique circles (later, spec §11).

## Acceptance criteria

Ticked at E6 ([Execution Record](../planning/records/261016e_community/E6.md)). Evidence paths are from the repo
root. `tests/e2e/community.spec.ts` is local only (it needs R2, G5); its first local run is recorded in the E6
record.

- [x] New shot defaults to private unless profile default is on. Evidence: `tests/db/sharing-rls.test.ts`
  (`is_shared` defaults false), `tests/db/create-shot.test.ts`, `tests/db/profiles-rls.test.ts`;
  `tests/unit/identity/share-default.test.ts`, `update-share-by-default.test.ts`; `tests/e2e/community.spec.ts`
  (sheet starts off, then on after the Me setting).
- [x] Share/unshare is one tap and reflected on Everyone tab. Evidence: `tests/db/everyone-rls.test.ts` (readable
  while shared, gone after an unshare, back after a re-share), `tests/unit/shots/set-shot-shared.test.ts`,
  `sharing-ui.test.ts`; `tests/e2e/community.spec.ts` (badge toggle and the Everyone tab count).
- [x] Reported shot disappears from Everyone for all users. Evidence: `tests/db/reports-rls.test.ts` (neither the
  reporter nor a third user reads the row, link, signed URL or wall entry), `tests/unit/shots/report-shot.test.ts`;
  `tests/e2e/community.spec.ts` (gone for the reporter and a third user).
- [x] RLS tests: private shots never in Everyone; hidden shots visible only to owner and admin. Evidence:
  `tests/db/everyone-rls.test.ts`, `tests/db/admin-review-rls.test.ts` (the admin reads hidden shared shots, never
  private ones).
- [x] No GPS in any served data (re-verified). Evidence: `tests/db/everyone-rls.test.ts` (row another user reads has
  only whitelisted columns); `tests/e2e/community.spec.ts` (a camera shot with a GPS block in its EXIF: the served
  page and the image bytes behind the signed URL carry no location).
- [x] RLS tests: a Reaction is readable by its shot owner and its reactor only; other users and walls get no Reaction
  rows; no counts in any API response to non-owners. Evidence: `tests/db/reactions-rls.test.ts`,
  `tests/unit/shots/owner-reactions.test.ts` (one prompt per row, no counts), `reactions-ui.test.ts`;
  `tests/e2e/community.spec.ts` (owner sees the prompt, no name or count; a third user sees nothing).
- [x] A Reaction cannot be added to a private or hidden shot, or to my own shot. Evidence:
  `tests/db/reactions-rls.test.ts` (`42501` for each), `tests/unit/shots/toggle-reaction.test.ts`.
- [x] Unsharing or hiding a shot makes its Reactions unreadable to the reactor. Evidence:
  `tests/db/reactions-rls.test.ts` (unshare and hide: the reactor reads none, the owner still does).
