# 0020 — Upload and storage contract

- Status: Accepted · Amended in L4 (before merge) · Date: 2026-10-16

## Context

A Shot is a database row plus two private R2 objects ([ADR 0005](0005-cloudflare-r2-for-photos.md),
[ADR 0008](0008-shot-as-single-entity.md)). A signed-in user's JWT can call PostgREST directly, so any rule that only
the app enforces (quota, ownership of a key, upload rate) can be bypassed. The upload flow ([design spec §6](../superpowers/specs/2026-10-15-photo-academy-design.md))
needs a contract that L3 (schema) and L4 (routes) both build against.

## Options

1. Client picks the shot id and object keys; the server trusts them.
2. Keys stored in `shots` columns, issued by the server.
3. **Server issues the shot id; keys are derived from `(owner_id, shot_id)` and never stored; the database enforces
   ownership, quota and rate.**

## Decision

Option 3.

- **Route handlers** (not server actions) carry the upload: a sign route and a confirm route, plus delete. L4 builds them.
- **Server-issued `shot_id`.** The sign route inserts a row in `public.upload_grants` (`shot_id`, `user_id`,
  `issued_at`) and returns it with the signed PUT URLs. The `shots` insert policy requires a grant of the same owner,
  so a Shot cannot be created under a guessed or foreign id.
- **Keys are derived**, `u/<owner_id>/<shot_id>/full` and `u/<owner_id>/<shot_id>/thumb`, by `shotKeys` in
  `src/domains/shots`. They are never stored and never chosen by the client, so no row can point at another user's
  object. `shotKeys` accepts only lowercase canonical UUIDs; L4 must normalise ids before calling it.
- **Confirm** HEAD-checks both objects in R2, then inserts the shot and its links through
  `public.create_shot`, a `security invoker` function: RLS, the grant gate and column privileges apply to the caller,
  and the owner is always `auth.uid()`. It is idempotent on retry.
- **The quota is a database trigger** (2,000 shots per user, spec §6), not app code.
- **Delete removes both R2 objects before the row.** A failure between the two leaves a row without objects (visible,
  retryable) instead of objects without a row (invisible cost).
- L4 may amend this ADR before it merges; once merged it is immutable.

### Decisions L3 added

- **Grant limit in the database.** `private.enforce_upload_grant_limit` caps grants at 60 per user per rolling hour,
  under a per-user advisory lock, with errcode `53400`. L4 maps that code to HTTP 429. The earlier risk that
  concurrent sign requests could slightly exceed 60 per hour is closed by this cap.
- **Grants never expire.** They grow at a bounded rate (at most 60 per user per hour). The planned orphan sweep can
  prune them; until then they are permanent so deleting rows cannot reset the hourly count.
- **The quota is exact.** `private.enforce_shot_quota` takes a per-owner advisory lock, so concurrent inserts
  cannot overshoot 2,000 even with a stockpile of unused grants.
- **Link cap.** `private.enforce_link_limit` allows 10 links per shot, under a per-shot advisory lock, errcode
  `53400`; an existing `(shot_id, assignment_slug)` is skipped so a retried confirm works.
- **Storage bounds.** `shots` and `shot_links` carry CHECKs and `numeric(p,s)` types for EXIF numbers, `shutter` and
  `lens` length, `assignment_slug` and technique slugs (at most 5 techniques per link). They mirror the Zod schemas
  and exist because direct PostgREST inserts skip Zod and could fill the 500 MB free tier.
- **Idempotent retries at the cap.** The quota trigger skips ids that already exist, so a retried confirm at the cap
  does not fail.
- **Both trigger functions are `security definer` in `private`**, with execute revoked from `public`, `anon` and
  `authenticated`, so the counts see every row of the user whatever the caller's select policy shows.

### Decisions L4 added

- **Routes.** `POST /api/uploads` (sign) and `POST /api/uploads/confirm`; delete is the `deleteShot` function. Each
  checks same-origin first (403, no database call), then parses the JSON body, authenticates and Zod-validates.
  Bodies carry only generic codes, never database messages, keys or secrets.
- **Sign** takes `{ items: [{ contentType, fullBytes, thumbBytes }] }` (strict objects, 1 to 10 items) and answers
  `{ uploads: [{ shotId, fullUrl, thumbUrl }], quota: { used, limit, warn } }`. Every item gets a fresh
  server-generated id and its own grant, inserted in one statement so a batch is accepted or refused whole. A client
  never sends a shot id to this route.
- **Confirm** takes `{ shotId, exif, links }` and answers `{ shotId }`. It is idempotent: if the shot already exists
  it answers 200 without calling R2. Otherwise it HEADs both objects. Missing, wrong content type, over the cap or
  0 bytes is a definite failure: both objects are removed and the answer is 400 `invalid_object`. A transient R2
  error keeps the objects and answers 502, so the client can retry.
- **Status codes.** 401 no user, 403 cross-origin, 400 invalid body or object, 404 unknown or foreign `shotId` (no
  grant visible under RLS), 409 quota (the trigger's `53400` on confirm, or the app-side pre-check on sign), 429 grant
  limit (`53400` on sign), 503 R2 not configured, 502 R2 failure, 500 `server_error`.
- **Limits.** `image/webp` only (JPEG waits for G3 and ADR 0021), full at most 2 MB, thumb at most 200 KB, at most 10
  items per request. EXIF `aperture` and `focalMm` have a minimum of 0.01.
- **Signed PUT** binds content type and exact content length (aws4fetch `allHeaders`) and lives 600 s.
- **Signed GET** is signed at the start of a 30-minute window and expires after 1 hour, so a URL lives 30 to 60
  minutes and repeats within a window, which lets the browser cache it. Hour buckets were rejected: a URL signed at
  the end of a bucket would live only moments.
- **No re-sign.** An expired PUT URL means a new sign request with a new grant, which counts against the 60 per hour.
  Round 2 removed re-signing after the security review: it let one unconsumed grant be re-signed
  without limit, which bypassed spec §6's 60 URLs per hour, and it let a deleted Shot's id be re-signed and the Shot
  recreated, a privacy hazard once PRD 6 shares Shots (a stale signed GET for the old Shot would show the new
  upload). Now every item gets a fresh id and a grant counted by the hourly trigger, so a URL that expires before
  upload costs one more grant.
- **R2 env is optional.** The four `R2_*` variables are not required to boot; the routes answer 503 until they are
  set. The R2 module is `server-only` and not exported from the context.
- **Delete** removes both objects, then the row; the grant stays so the hourly count cannot be reset.
- **Signed GET only for rows an RLS select returned** (`shotImageUrls` re-selects the ids through the caller's
  client), so a foreign id is absent, not an error.

## Consequences

- \+ A client cannot write a key, exceed the quota or exceed the hourly rate by going around the app.
- \+ No key columns to keep consistent with R2; moving a bucket layout means changing one function.
- \+ Confirm and its retry are one transaction.
- \+ The quota and link cap are exact under concurrency.
- − The limit constants live in both SQL and `src/domains/shots/domain/limits.ts`; they must change together.
- − Grants accumulate until the orphan sweep exists.
- − If R2 does not enforce the signed content length (`./run r2:smoke` check e), a PUT URL stays usable for 600 s
  after confirm and could overwrite a confirmed object with an oversized body. L5 must not start until another
  control is recorded here.
- − The smoke's unsigned-GET check proves only that the S3 endpoint wants a signature. Bucket privacy is dashboard
  state: no Public Development URL and no custom domain.
- − A client that loses its PUT URL's 600 s window pays one more grant.
- − Accepted risk (security audit): inside the 600 s PUT window, an owner who deleted a Shot can re-PUT and confirm
  the same id, because the grant stays. It touches only the owner's own data and bypasses no rate limit. The fix
  comes later: L5's queue drops items for a deleted Shot, or a later migration adds a consumed-grant marker that
  `create_shot` refuses.
- − Changing the key layout later needs a data migration of R2 objects, since the layout is the only record.

Details of the tables: [data model](../engineering/data-model.md). Context: [shots README](../../src/domains/shots/README.md).
