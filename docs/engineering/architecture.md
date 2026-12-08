# Architecture

How Photo Academy fits together. Decisions behind each box are in [`docs/adr/`](../adr/README.md); detailed behaviour is in the [design spec](../superpowers/specs/2026-10-15-photo-academy-design.md).

> Status: built. All seven PRDs are on `main`; this doc is updated as code lands (ADR 0015).

## System

```mermaid
flowchart LR
  subgraph Device["Phone / laptop browser (PWA)"]
    UI["Next.js UI\n(React, server + client components)"]
    SW["Service worker\n/offline pack only"]
    IMG["Upload pipeline (shots/client)\nEXIF → resize/JPEG → IndexedDB queue → flush"]
  end
  subgraph Vercel["Vercel Hobby"]
    APP["Next.js 16 app\nserver actions · route handlers · proxy.ts"]
    CRON["Daily cron\nSupabase keep-alive"]
  end
  subgraph Supabase["Supabase Free"]
    AUTH["Auth\nusername + password"]
    DB[("Postgres\nRLS on every table")]
  end
  R2[("Cloudflare R2\nprivate bucket")]

  UI --> APP
  IMG --> SW --> APP
  APP -- "session, queries (publishable key + user JWT)" --> DB
  APP --> AUTH
  APP -. "sign-up and admin account writes: admin client (secret key)" .-> AUTH
  APP -- "issues signed PUT/GET URLs" --> R2
  SW -- "PUT resized images" --> R2
  UI -- "GET via signed URL" --> R2
  CRON --> DB
```

| Piece | Responsibility | ADR |
|---|---|---|
| PWA (browser) | UI, installable (manifest, icons), service worker scoped to `/` (`public/sw.js`, 4.6, S7): navigations are network-first and fall back to the cached `/offline` page, and that page's own `/_next/static/*` files are served cache-first by exact URL. Nothing else is cached (see Offline spinning below). Upload pipeline (L5): client-side EXIF read, JPEG resize and an IndexedDB queue, run by the page, not the service worker | 0002, 0006 |
| Next.js app | Rendering, server actions, route handlers, signed-URL issuing, session refresh in `src/proxy.ts` | 0003 |
| Supabase Auth | Username + password login, sessions; no email | 0018 |
| Admin client (`src/lib/supabase/admin.ts`) | Service-role client, server-only; used for sign-up and admin account writes (see secure-coding R9 for the full list of permitted uses): the sign-up action creates the account after the invite check (ADR 0019); `identity/server/admin-accounts.ts` makes the admin account writes (ADR 0040) | 0019, 0040 |
| Postgres + RLS | All data; privacy rules enforced here only | 0004, 0009 |
| R2 | Resized photos and thumbnails; never public | 0005 |
| Content (`content/`) | Courses, lessons, assignments, gear tips, decks as Markdown/YAML, read at runtime, validated at build | 0007 |

## Code layout (target)

```text
content/                 lessons, assignments, gear tips, decks (Markdown/YAML)
public/lessons/<course>/ self-hosted lesson images (WebP, SVG); credited in the lesson's `figures` (ADR 0023)
supabase/migrations/     schema + RLS (Supabase CLI)
src/app/                 Next.js routes — thin, call into domains
  (app)/                 signed-in route group: layout (shell), _components/, learn spin boards shots me
src/proxy.ts             session refresh + auth redirect
src/lib/                 shared kernel: env, Supabase factories, DB types; never imports domains (ADR 0016)
src/domains/
  identity/   domain/ server/ ui/ index.ts client.ts README.md   accounts, profiles, gear, themes
  learning/   domain/ server/ index.ts README.md        content catalog (courses, lessons, assignments, gear tips); progress
  shots/      …                                         upload, storage, walls
  challenges/ domain/ server/ ui/ client/ index.ts client.ts README.md    decks (built-in decks loaded from content/decks), spins, boards
tests/                   unit · db (RLS) · e2e
run                      dev command entry point (ADR 0011)
```

Rules: `domain/` is pure TypeScript; `server/` holds Supabase queries and actions; `ui/` holds components; other contexts import only from a context's public exports, `index.ts` or the optional client-safe `client.ts` (ADR 0014, DL-0034). `src/lib/` holds infrastructure with no business rules (ADR 0016).

## Key flows

- **Upload:** spec §6 — browser processes the image, server checks auth/quota and issues signed PUT URLs, browser uploads to R2, server HEADs both objects and creates the `shot`. The id, key and limit contract is [ADR 0020](../adr/0020-upload-and-storage-contract.md); the tables are in [data model](data-model.md). Built in L4 as route handlers over `src/domains/shots/server/`; the browser side is L5 (below).

  ```mermaid
  sequenceDiagram
    participant B as Browser
    participant S as Next.js route
    participant D as Postgres (RLS)
    participant R as R2
    B->>S: POST /api/uploads (sizes, type)
    S->>D: insert upload_grants (new ids)
    S-->>B: signed PUT URLs + shotId
    B->>R: PUT full and thumb
    B->>S: POST /api/uploads/confirm (shotId, exif, links)
    S->>R: HEAD both objects
    S->>D: rpc create_shot
    S->>D: insert assignment_progress if complete
    S-->>B: shotId
  ```

  **Client pipeline (L5, `src/domains/shots/client/`):** pick files → read the EXIF whitelist (GPS off) → resize to 1600 px and 400 px JPEG ([ADR 0021](../adr/0021-jpeg-upload-output.md)) → store both blobs and the EXIF in the IndexedDB queue → sign (one item at a time, with the verified user id as `owner`) → PUT both objects → confirm, then delete the queue item. The flush runs in the page, started on `online`, on `visibilitychange` to visible, after each enqueue and by a backoff timer, and a Web Lock keeps two tabs from flushing together. There is no Background Sync and the service worker takes no part, so a closed app uploads on the next open. Whether iOS flushes on reopen is not yet confirmed: owner field test. Details: [shots README](../../src/domains/shots/README.md), [DL-0019](../ai-methodology/decision-log.md).

  **Spin links (S5):** `links` in the confirm body is `{ assignmentSlug, techniques }` or `{ spinId }`. `create_shot` raises `SP001` when a linked spin is not the caller's or has not synced yet, and confirm answers `spin_pending` (HTTP 503). The browser queue treats any non-4xx answer as transient and retries, so a Shot posted offline to a fresh spin lands once the spin has synced. Decision: [DL-0031](../ai-methodology/decision-log.md); tables: [data model](data-model.md#publicshot_links).

  **Offline spinning (S7):** `/offline` is a public page that server-renders the built-in decks and reads no session. The service worker fetches it with `credentials: 'omit'` and caches only that page and the same-origin `/_next/static/*` URLs in its HTML; app HTML, API answers, RSC payloads and personal data are never cached. `SwRegister` posts `pa-refresh-offline` when the app opens online, and the worker rebuilds the whole cache or keeps the old one (at most once per 10 minutes, by the cached `Date` header). Own decks and queued spins live in IndexedDB (`photo-academy-decks`, `photo-academy-spins`), tagged with the server-verified owner; the signed-in layout records the owner and drops other accounts' cached decks, and Log out clears them. A Shoot this with no connection queues the spin; the flusher (`runOnce` in `shots/client/flush.ts`) syncs queued spins to `POST /api/spins` first, then flushes uploads, on `online`, `visibilitychange`, after an enqueue and on the backoff timer. A Shot linked to a spin still queued waits without an attempt; a `spin_pending` answer backs off that item and fails it after 3. The upload sheet lists queued spins as "Not synced yet" destinations through `challenges/client.ts` ([DL-0051](../ai-methodology/decision-log.md)). The cold `/offline` page has no upload sheet. Decision and residual risks: [DL-0030](../ai-methodology/decision-log.md). Details: [challenges README](../../src/domains/challenges/README.md#offline-spinning-s7).

  **Board links (B3):** `links` may also hold `{ boardId, cellId? }`. `create_shot` raises `PB001` when the Board is closed, ended, unknown or the poster is not a member (one answer, no Board detail) and confirm answers `board_closed` (HTTP 422). The browser flush then strips the Board link and posts once more, so the Shot lands on My shots and the sheet says "Board closed — saved to My shots". That notice is session-only: if the re-post hits a transient 5xx and posts on a later flush, it is lost (accepted). A `23503` on a payload with a Board cell (a cell of another Board) is mapped to `cell_invalid` (HTTP 422); the flush then strips only the cell and re-posts once, so the Shot stays on the Board. The `(app)` layout composes the two contexts: challenges' `openBoards` feeds shots' `toBoardDestination`, so neither imports the other. Members read a Board's Shots through the `shots: board members read` policy. Decision: [DL-0048](../ai-methodology/decision-log.md); tables: [data model](data-model.md#publicshot_links).

  **Progress (L7):** `src/app/api/uploads/confirm/route.ts` composes two contexts that never import each other: after `confirmUpload` succeeds it calls `ownLinkCounts(shotId)` (shots) and passes the result to `recordAssignmentProgress` (learning), which inserts `assignment_progress` rows for assignments whose own linked Shots reached `shots_required`. The write ignores duplicates and is never undone, so completion is sticky. If it fails the route answers 500; confirm is idempotent, so the client's retry converges. A Lesson is marked read only by the `markLessonRead` server action. Decision: [DL-0013](../ai-methodology/decision-log.md); tables: [data model](data-model.md#learning-progress-tables).

  Delete (`deleteShot`) removes both objects, then the row. Viewing: `shotImageUrls` re-selects ids through RLS and signs GET URLs only for the rows returned.
- **Viewing:** a wall (assignment page frame slots and extras, lesson page "Your shots") runs `assignmentWall` or `lessonWall` under RLS with an `owner_id` filter, then signs thumb URLs through `shotImageUrls` for the returned shots only (30-minute signing windows, 1 h expiry: 30–60 min of life, [ADR 0020](../adr/0020-upload-and-storage-contract.md)). A thumb links to `/shots/<id>?from=<wall href>`; the route calls `shotDetail` (null gives `notFound()` before anything is signed), signs the full image and builds the model with `shotWalls` from `@/domains/learning`. `from` is used only if it equals one of the shot's own wall hrefs, otherwise back goes to `/shots`. Escape or Back returns to the wall at `#shot-<id>` and `FocusFromHash` refocuses that thumb. If R2 fails, walls and lightbox render with an image-unavailable state. Spec: [L6 wall and lightbox](../design/specs/L6-wall-lightbox.md).
- **Login:** [ADR 0018](../adr/0018-username-password-invite.md) and [ADR 0019](../adr/0019-server-only-sign-up.md) — `/login` (Sign in) and `/login?mode=create` (Create account) call identity server actions. Sign-in is `signInWithPassword`. Sign-up validates with Zod, compares the invite code with `safeEqual`, creates the account with `admin.auth.admin.createUser` (`<username>@users.invalid`, email pre-confirmed) through `src/lib/supabase/admin.ts`, signs in with `signInWithPassword` and redirects to `/learn`. The one exception is the sign-in `next` allowlist (B4): `safeNext` in `identity/domain/login-next.ts` accepts only the whole string `^/boards/join/[0-9a-f]{20}$`. `src/proxy.ts` adds `?next=` when a logged-out visitor requests such a path, the login page passes it to `LoginForm`, and `signIn` and `signUp` re-validate it and redirect there; anything else goes to `/learn` (secure-coding A4). Open Supabase sign-up is off. The session cookie is `sb-photo-academy-auth-token`, HttpOnly, SameSite Lax, Secure in production. No email is sent. The admin resets forgotten passwords at `/admin/users`.

- **App shell:** `src/app/(app)/layout.tsx` is a server layout. It calls `currentUsername()` (identity, `getUser()`-based) and redirects to `/login` when there is no user; this is the real auth check, `src/proxy.ts` is a convenience redirect. DOM order is skip link, Sidebar, TopBar, `<main id="main" tabIndex={-1}>`, TabBar; CSS places them per breakpoint (sidebar at 1024 px and up, bottom tabs below). `(app)/_components/nav.tsx` holds Sidebar, TopBar and TabBar as server components, and the Sidebar mounts the Up next card from `(app)/_components/up-next.tsx` (a `Suspense` with no fallback; it renders nothing when nothing is next or loading fails; laptop only, because the sidebar is hidden below 1024 px); `ActiveLink.tsx` and `PostShotsLink` (shots) are the client components in the shell (the first sets `aria-current="page"` on an exact pathname match; the second links to `?post`). The layout also mounts one `UploadSheet` in a `Suspense`, open while the URL has `?post`. `/boards`, `/boards/new`, `/boards/[id]` and `/boards/join/[code]` are real (B4; see the [challenges README](../../src/domains/challenges/README.md#routes)). `/learn`, `/spin`, `/shots` and `/me` are real (see Learn routes and Spin (S4)). `(app)/[...rest]/page.tsx` calls `notFound()` so unknown top-level paths render `(app)/not-found.tsx` inside the shell; that file sets its own `<title>` because Next ignores `metadata` on not-found. `/` redirects to `/learn`. The root `generateViewport` sets `viewportFit: 'cover'` for the phone safe area and `theme-color` per scheme. Spec: [4.3 app shell](../design/specs/4.3-app-shell.md).
- **Learn routes:** `/learn`, `/learn/[course]`, `/learn/[course]/[lesson]` and `/learn/[course]/assignments/[assignment]` are thin server routes. Each runs `Promise.all([params, loadCatalog(), currentGearProfile(), loadGearProfiles()])`, builds a page model with a pure function from `@/domains/learning` (null means `notFound()`) and renders a view from the same index. Learn home, lesson and assignment routes also load the learner's progress (`loadProgress`) for course progress labels, the Mark as read state and the "Completed" mark; Learn home adds the Continue card from `up-next.tsx`. A wrong-device lesson or assignment renders with a device note; no, unknown or errored Gear profile shows all lessons. `learn/loading.tsx` and the client `learn/error.tsx` cover loading and failure. Spec: [L2 Learn pages](../design/specs/L2-learn-pages.md); context: [learning README](../../src/domains/learning/README.md).
- **Admin review (E4):** `/admin/reports` is a thin server route for admins only. It calls `isAdmin()` (identity) and answers `notFound()` for anyone else, so the page says nothing about itself; that check only decides what to show. The gate is the database: RLS on `reports` (`reports: admin reads`) and on `shots` (`shots: admin reads shared`), and the `resolve_shot_reports` RPC, which checks `private.is_admin()` itself ([data model](data-model.md#admin-review-e4)). The route runs `reportQueue()` (shots) and renders `ReportQueue`, whose Restore and Remove from Everyone forms post `resolveShotReports`, a Zod-validated server action that calls the RPC. A failed read renders `error.tsx`, never an empty queue. `/me` shows the "Review reports" link to admins only, with the number of Shots awaiting review from `openReportCount()`; `identity` and `shots` do not import each other, the route composes them ([DL-0036](../ai-methodology/decision-log.md)).
- **Admin account management (PRD 8, [ADR 0040](../adr/0040-admin-account-management.md)):** identity's `createAccount`, `resetPassword`, `renameAccount`, `disableAccount` and `enableAccount` are public server actions. Each runs in order: FormData guard, `getUser()`, `isAdmin`, Zod, pre-check, `createAdminClient()`, then one `auth.admin` call; the pre-checks are rename's taken-username read and disable's admin-target refusal. Reset and rename are allowed on admin accounts; only disable and delete refuse them. Reads never use the service role: `listAccounts()` calls the `admin_accounts()` RPC under the admin's own session, and the other gated RPCs ([data model](data-model.md#admin-accounts-prd-8)) answer `42501` to a non-admin. Disable sets a 100-year `ban_duration` ([DL-0056](../ai-methodology/decision-log.md)). `resetPassword` on the admin's own account redirects to `/login`, because Supabase revokes their session. `listAccounts()` fails closed on a count mismatch (PostgREST truncates silently at `max_rows`).
- **Admin users page (PRD 8, 4.3):** `/admin/users` is a thin server route next to `/admin/reports`. It calls `isAdmin()` and answers `notFound()` for anyone else (display only; the RPCs and each action check `is_admin` again). It runs `listAccounts()` (identity) and `adminShotCounts()` (shots) in parallel and composes them, because the two contexts do not import each other, then renders identity's `AccountList` (Reset password, Rename, Disable, Enable, passed in as `actions`) and `CreateAccountForm`. If either read fails the route throws and `error.tsx` renders; the page never shows a partial list or zero Shots standing in for unknown ones. `/me` shows a "Manage users" row to admins inside the Admin box, passed to shots' `ReviewReportsLink` as `children`. Design: [A3 spec](../design/specs/A3-admin-users.md).
- **Admin delete account (PRD 8, 4.4, [ADR 0040](../adr/0040-admin-account-management.md), [ADR 0042](../adr/0042-account-delete-call-site.md), [DL-0057](../ai-methodology/decision-log.md)):** the route-level server action `src/app/(app)/admin/users/delete-action.ts` composes three contexts, so none imports another. In order: FormData guard, `getUser()` and `isAdmin`, Zod, the admin-target refusal (`isAdminTarget`), the exact typed-username match against the server's own `accountUsername` row, identity's `disableAccount` (a ban stops new upload grants), a `recent_upload` refusal while shots' `adminLastGrantAt` is no more than 11 minutes old, shots' `purgeOwnerObjects` (R2), then identity's `deleteAuthUser`, which re-checks the admin and creates the admin client ([DL-0062](../ai-methodology/decision-log.md)). Refusals come before the purge, the purge strictly before `deleteUser`, and an R2 error or a recent upload leaves the account in place, disabled, to retry. `deleteUser` lives in `server/admin-delete.ts`, which is not a `'use server'` file, so no endpoint can delete an Auth user and skip the purge. The same file exports `boardsCreatedAction`, which feeds the dialog's Boards count from challenges' `adminBoardsCreated`. Design: [A4 spec](../design/specs/A4-delete-account.md).
- **Spin (S4):** `/spin` and `/spin/[id]` are thin server routes over `@/domains/challenges`. `/spin` loads the catalog, Gear profile and `recentSpins()` together, resolves deck text per device with `decksForDevice`, and renders `SpinView`; the draw is local and unsaved. **Shoot this** is the only network call: `SpinView` sends `POST /api/spins` (`src/app/api/spins/route.ts`), which reuses `handleUploadPost` (same-origin first, JSON, status map) and calls `createSpin`. `createSpin` validates with Zod, requires `owner` to equal the `getUser()` id, checks built-in refs and text against the decks and catalog, then inserts `on conflict (id) do nothing` under RLS, so a retry with the same client id stores one row. Because it reads `content/` at runtime, `/api/spins` is listed in `outputFileTracingIncludes` in `next.config.ts`. `/spin/[id]` imports `Breadcrumbs` and `loadCatalog` from learning for the crumb and the lesson link; challenges never imports learning's internals. Error mapping and rules: [challenges README](../../src/domains/challenges/README.md#saving-a-spin).
- **Boards (PRD 5):** `/boards`, `/boards/new`, `/boards/join/[code]`, `/boards/[id]` and `/boards/[id]/members` are thin server routes over `@/domains/challenges`. Writes that must stay consistent (create a Board, join with a code, start a Blind Swap) go through `security definer` RPCs with typed wrappers; every read goes through member-only RLS helpers, so a non-member sees nothing. Board Shots are ordinary Shots linked with `shot_links.board_id` ([ADR 0036](../adr/0036-board-membership-and-board-reads.md)). Rules and exports: [challenges README](../../src/domains/challenges/README.md).
- **Push (N2, [ADR 0041](../adr/0041-web-push-notifications.md)):** a Friend, Board invite or Board Shot event writes a `notifications` row through database triggers ([data model](data-model.md#notifications-tables)). The server action that raised it (`sendFriendRequestAction`, `respondFriendRequestAction`, `inviteToBoardAction`, `confirmUpload`), once it has succeeded, schedules `after(() => dispatchNotifications(user.id))` with the id from `getUser()`, so the response does not wait on the push service. `dispatchNotifications` (identity `server/dispatch.ts`, the only service-role push code) claims the actor's unsent, push-due rows from the last 5 minutes, drops kinds the recipient turned off and muted Boards, builds the payload (names and Board title only, no image, Shot id or EXIF) and sends it with `web-push` to each of the recipient's devices (10 s timeout, 1-day TTL, urgency `normal`). A `404` or `410` deletes that subscription. Delivery is best effort ([DL-0059](../ai-methodology/decision-log.md)): a write that skips a server action gets a row but no push, there are no retries, and a push is lost if the function instance dies inside `after()`. With the VAPID variables unset ([local development](local-development.md#environment-variables)) it does nothing.
- **PWA push (N3, [ADR 0041](../adr/0041-web-push-notifications.md)):** a member opts in per device from Me, never on page load. The click asks for permission, subscribes with `userVisibleOnly` and the public VAPID key, and `savePushSubscription` stores it through `register_push_subscription`; Turn off unsubscribes and deletes the row. An iOS tab in Safari gets a two-step Add to Home Screen guide instead, because iOS delivers push only to the installed app, and where the browser fires `beforeinstallprompt` Me offers an Install app button ([DL-0060](../ai-methodology/decision-log.md)). `public/sw.js` handles `push` (always shows one notification, even for a bad payload, and sets the app badge) and `notificationclick` (clears the badge, then focuses or opens the target). The target is untrusted: only a same-origin path survives, else `/notifications`. The caching rules and the `offline-v2` cache are unchanged. Click flows are a pure controller in `domain/push-device.ts` ([DL-0067](../ai-methodology/decision-log.md)).
- **Notifications list (N4, [ADR 0041](../adr/0041-web-push-notifications.md)):** `/notifications` is a thin server route that calls identity's `myNotifications()` (`my_notifications()` under the member's session, so names, never ids) and renders `NotificationList`; Mark all read is a server action that revalidates the layout. `/notifications/open/[id]` is the route a push or a list row opens: a GET that marks that one row read and redirects only to the database's target path when it is `/friends`, `/boards` or one Board, otherwise to the list; the query string is never read and another member's id matches nothing ([DL-0068](../ai-methodology/decision-log.md)). The `(app)` layout shows the nav unread dot from `hasUnreadNotifications()`, one bounded RLS query (`read_at is null limit 1`) with a fail-soft catch, so a failed read hides the dot and nothing else ([DL-0054](../ai-methodology/decision-log.md), pattern only; push is ADR 0041). The Board page composes identity's `BoardMuteSwitch` into the Board Options panel.
- **Theming:** the root layout (`src/app/layout.tsx`) calls `currentAppearance()` (identity) and renders `<html data-accent data-scheme>` on the server, with no inline script ([DL-0009](../ai-methodology/decision-log.md)). It reads the session, so every route renders dynamically, and it adds one `getUser()` per request on top of the proxy (shared per request through `verifiedUser()`). Spec: [4.5 appearance](../design/specs/4.5-appearance.md).

## Environments

| Env | App | Database | Photos |
|---|---|---|---|
| Local | Docker Compose (`./run up`) | Supabase CLI stack | R2 dev bucket or local stub (decided in Foundation) |
| Production | Vercel | Supabase Free project | R2 `photo-academy-shots` |
