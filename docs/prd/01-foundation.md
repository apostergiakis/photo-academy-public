# PRD 1 — Foundation

Spec: [design spec](../superpowers/specs/2026-10-15-photo-academy-design.md) · Estimate: ~1 week

## Goal

A deployed, installable, empty-but-working app: users can sign up, log in, and set a gear profile.

## User stories

- As a user, I can sign up with a username, password and invite code, and log in, so my progress is mine.
- As a user, I can pick a gear profile (`nikon-z30`, `phone`) so lessons and tips fit my device.
- As a user, I can install the app to my home screen and open it full-screen.
- As a member, I can look up another member by exact username, send a friend request, and accept, decline (and undo) or remove friends; friends see only my username and name (Friends work, F1 and F2; identity owns the relation, [ADR 0038](../adr/0038-friends-and-direct-board-invites.md)).

## Scope

- Next.js app (TypeScript) on Vercel Hobby; Supabase project (auth + Postgres); R2 private bucket.
- Supabase migrations for `profiles` with RLS (read/update own row).
- Gear profiles loaded from `content/gear/*/profile.md`.
- PWA manifest, icons and a navigation-only service worker with an offline fallback page (no app-shell cache).
- App shell per `docs/design/visual-direction.md`: desktop sidebar (Learn / Spin / Boards / My shots, avatar → Me), phone bottom tab bar with centre camera button; theme tokens (Ink default, accent + scheme).
- `./run` script + Docker Compose local dev (ADR 0011); docs: `docs/engineering/local-development.md` (ADR 0015).
- Daily cron ping to keep Supabase awake.
- Env/secrets in Vercel + Supabase; nothing committed.
- CI: typecheck, lint, unit tests, content schema check.

## Out of scope

Lessons, uploads, boards (later PRDs). Social login, email of any kind (no email confirmation, no password reset by email; ADR 0018).

## Acceptance criteria

- [ ] New user can sign up (username, password, invite code), log in, log out on phone and desktop.
- [ ] Gear profile saved and shown on Me tab.
- [ ] Chrome DevTools Application panel shows no installability errors; owner installs the app on Android and iOS.
- [ ] RLS test: user A cannot read or update user B's profile.
- [ ] Cron ping runs daily (visible in logs).

## Security notes

Service-role key only on the server. R2 credentials only on the server. `INVITE_CODE` is server-only and compared in constant time; sign-in errors are generic.
