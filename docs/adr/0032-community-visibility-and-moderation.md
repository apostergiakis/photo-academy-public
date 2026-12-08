# 0032 — Community visibility and moderation (amends 0009)

- Status: Accepted · Date: 2026-10-17 · Amends [ADR 0009](0009-privacy-model.md)
- Approved by the project owner on 2026-10-16 (gate G3 of the Community Blueprint: "Accept every recommended
  option ... including ... ADR 0032").

## Context

[PRD 6](../prd/06-community.md) lets a learner share a Shot to Everyone. It is the first time one user can read
another user's Shot rows, images and EXIF, so a policy that reads correctly but leaks is the main risk.
[ADR 0009](0009-privacy-model.md) states the read rule in one line and does not say who may change the sharing
flags, who can read hidden Shots, how reports and Reactions are kept private, or how long an image stays reachable
after an unshare. The [Community Blueprint](../planning/completed/261016e_community.md) records the options.

## Decision

ADR 0009 stays as written. This ADR adds the following rules. Privacy is enforced in RLS and grants only
([ADR 0004](0004-supabase-auth-postgres-rls.md)); app filters are never the gate.

- **Everyone read.** A Shot is also readable by any signed-in user when `is_shared and not is_hidden`. This is an
  extra permissive select policy, `shots: everyone reads shared`; `shots: owner reads` is not touched. `shot_links`
  follows the visibility of its Shot. `anon` never reads Shots.
- **Admin read.** An admin reads shared Shots, hidden ones included, and never private ones. The policy arrives with
  the admin review subtask (E4).
- **Who sets the flags.** Owners change `is_shared` only, through a column-scoped update grant. `is_hidden` is never
  granted to users. It is set by the `after insert on reports` definer trigger and cleared only by the admin RPC
  `resolve_shot_reports` (E4).
- **Reports.** Reasons are fixed: `off_topic`, `personal_or_private`, `offensive`, `other`. A report is allowed only
  on another user's shared, not-hidden Shot. Reporters cannot read reports back, and the owner never learns who
  reported. Reporting again after a restore is allowed.
- **Scope of a hide.** A report hides a Shot from Everyone only, not from boards (PRD 5).
- **Reactions.** A Reaction is readable by its reactor while the Shot is on Everyone, and by the Shot's owner. Nobody
  reads `reactor_id` (E5).
- **Signed URLs.** A signed URL already issued keeps working for up to 60 minutes after an unshare or hide, although
  the row disappears at once (G9, [ADR 0005](0005-cloudflare-r2-for-photos.md)).
- **Anonymous by default.** Everyone shows no author name (G2 default). `owner_id` stays select-granted, so viewers
  can tell which Shots share an author. This is accepted.
- **Later columns.** Columns that later PRDs add to `shots` or `shot_links` (for example `spin_id`, `board_id`,
  `techniques`) are readable by Everyone viewers unless they are left out of the select grant. PRD 5 must decide this
  per column, because `techniques` and EXIF can spoil Guess the Technique.

## Consequences

- \+ Private stays private: the owner policy is unchanged and every wider read is a separate, testable policy.
- \+ No Shot is visible to others before a way to hide it exists, because the read policy ships with reports.
- \+ Users cannot write `is_hidden`, and the reporter and the owner cannot identify each other.
- − An already issued signed URL outlives an unshare or hide by up to 60 minutes.
- − Viewers can group Shots by `owner_id` even without names.
- − Report abuse is possible (one friend can keep hiding Shots, and report again after a restore). Accepted for a
  small invited group; the admin restores, and a per-reporter cap is added if it happens.
- − Until E4 there is no admin screen; a documented SQL runbook covers restores.
- − Hard to reverse once friends have shared or reported Shots, because users will rely on the rules above.
- Each policy, grant and definer function is covered by RLS tests ([ADR 0022](0022-e2e-at-prd-completion.md)).

## Alternatives rejected

- **Definer RPC `set_shot_shared(id, bool)` for the toggle.** More public surface than invoker RLS plus a column
  grant, with no gain.
- **Admin update grant on `is_hidden`.** Grants are per role, so owners could clear their own hide.
- **Widening reads in the share-toggle PR.** Shared Shots would be visible with no way to hide them.
- **Free-text report reasons.** That text would need moderation of its own; a fixed enum is enough.
- **Owner reads `reactor_id`.** It identifies the reactor and breaks the owner decision of 2026-10-15.
- **Shorter signed URLs for other users' Shots, or proxying images through Vercel.** Both amend
  [ADR 0020](0020-upload-and-storage-contract.md) and lose cache reuse; the proxy adds function cost and gives up R2's
  zero egress. The 60-minute ceiling is accepted.
- **A new `community` bounded context.** [ADR 0014](0014-ddd-light-bounded-contexts.md) fixes four contexts and the
  glossary places Shared and Reaction in `shots`.
- **Destructive admin delete of other people's Shots.** Replaced by "remove from Everyone" (G1 default).
