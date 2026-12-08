# Architecture Decision Records

Format: short [MADR](https://adr.github.io/madr/)-style. One decision per file, numbered, never edited after acceptance — supersede with a new ADR instead.

| # | Decision | Status |
|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-pwa-single-codebase.md) | PWA, one codebase for phone and desktop | Accepted |
| [0003](0003-nextjs-on-vercel-hobby.md) | Next.js on Vercel Hobby | Accepted |
| [0004](0004-supabase-auth-postgres-rls.md) | Supabase for auth and Postgres; RLS enforces privacy | Accepted |
| [0005](0005-cloudflare-r2-for-photos.md) | Cloudflare R2 for photo storage, private bucket + signed URLs | Accepted |
| [0006](0006-client-side-image-processing.md) | Resize in the browser, store resized only, never store GPS | Accepted; output format (WebP) superseded by 0021 |
| [0007](0007-content-as-markdown-in-repo.md) | Lessons and gear tips as Markdown in the repo | Accepted |
| [0008](0008-shot-as-single-entity.md) | One `Shot` entity; walls are filtered views | Accepted |
| [0009](0009-privacy-model.md) | Private by default; board members see board shots | Accepted; read rule amended by 0032 |
| [0010](0010-magic-link-token-hash.md) | Magic-link login with token-hash flow and custom SMTP | Superseded by 0018 |
| [0011](0011-local-dev-docker-compose.md) | Local dev: one `./run` script; Compose for the app, Supabase CLI for Supabase | Accepted |
| [0012](0012-testing-strategy.md) | Testing strategy: RLS tests first | Superseded by 0022 |
| [0013](0013-interactive-only-ai-workflow.md) | AI workflow: interactive only, no unattended path | Accepted |
| [0014](0014-ddd-light-bounded-contexts.md) | DDD-light: four bounded contexts, folder-by-context | Accepted |
| [0015](0015-docs-as-code.md) | Docs as code: documentation ships in the same PR | Accepted |
| [0016](0016-shared-kernel-src-lib.md) | Shared kernel: infrastructure in `src/lib/`, never imports domains (extends 0014) | Accepted |
| [0017](0017-login-code-fallback.md) | Login email carries a 6-digit code as well as the link (amends 0010) | Superseded by 0018 |
| [0018](0018-username-password-invite.md) | Username + password login, invite code sign-up, no email | Accepted |
| [0019](0019-server-only-sign-up.md) | Sign-up server-side with the service role; open sign-up off (amends 0018) | Accepted |
| [0020](0020-upload-and-storage-contract.md) | Upload and storage contract: server-issued shot ids, derived R2 keys, DB-enforced quota and grant limit | Accepted; content type amended by 0021 |
| [0021](0021-jpeg-upload-output.md) | Upload output is JPEG everywhere: Safari cannot encode WebP (supersedes the format of 0006, amends 0020) | Accepted |
| [0022](0022-e2e-at-prd-completion.md) | Testing: RLS and unit tests per change, E2E only when a PRD completes (supersedes 0012) | Accepted |
| [0023](0023-lesson-images-free-licence.md) | Lesson images: free-licence example photos, self-hosted and credited (extends 0007) | Accepted |
| [0030](0030-decks-as-content-and-spin-snapshots.md) | Decks as content and spin snapshots; one target per shot link (extends 0007 and 0008) | Accepted |
| [0032](0032-community-visibility-and-moderation.md) | Community visibility and moderation: Everyone read, admin read, report-driven hiding, owner-only Reactions (amends 0009) | Accepted |
| [0036](0036-board-membership-and-board-reads.md) | Board membership and board reads: definer membership helpers, creator-only Board code table, derived closed (extends 0008, 0009, 0030 and 0032) | Accepted |
| [0038](0038-friends-and-direct-board-invites.md) | Friends and direct Board invites: one pair row, RPC-only access by username, silent undoable decline (extends 0009 and 0036) | Accepted; Visibility rule superseded by 0039 for Board members |
| [0039](0039-board-members-see-usernames.md) | Board members see each other's usernames: `board_member_names` returns the username; name falls back display name, username, then Member N (supersedes the Visibility rule of 0038 for Board members) | Accepted |
| [0040](0040-admin-account-management.md) | Admin account management: narrow identity module for `auth.admin` writes, reads through gated RPCs, delete purges R2 from `upload_grants` (amends 0019) | Accepted |
| [0041](0041-web-push-notifications.md) | Web Push for social events: trigger-written notifications, `after()` dispatch, a narrow service-role sender (amends 0019 and 0040) | Accepted |
| [0042](0042-account-delete-call-site.md) | Account delete call site: `deleteUser` moves to a `server-only`, non-endpoint `admin-delete.ts` that the route-level action calls after the R2 purge (amends 0040) | Accepted |
