# Photo Academy

Learn photography by going out and shooting. Short lessons on composition, light and exposure each end in a
shooting assignment; your photos land on a wall you can revisit, next to how your friends tackled the same
brief. A challenge reel ("Something *red*") and shared boards turn a walk into a game.

Built for a small group (4-5 people) learning together, with a mirrorless camera or just a phone.

> **Status: all seven PRDs built and deployed.** Friends and direct Board invites are built too ([Blueprint](docs/planning/completed/261017c_friends.md)), and so is Admin user management in the app ([PRD 8](docs/prd/08-admin.md), [Blueprint](docs/planning/completed/261019a_admin-users.md)). Notifications (Web Push for friend requests, Board invites and Board Shots, [PRD 9](docs/prd/09-notifications.md)) are built; the owner's iPhone field test is pending. Owner field tests and demos are pending.

## What it does

- **Learn** — courses → lessons → assignments (drill, checkpoint, capstone). Tips adapt to your gear
  (e.g. Nikon Z30 or phone); camera-only lessons hide for phone users.
- **Shoot and post** — upload from your phone, even offline. Photos are resized in the browser, location data
  is never stored, and everything is private until you share it.
- **Curriculum** — 11 courses ([outline](docs/curriculum.md)): start with composition, then lenses and perspective,
  light, exposure (camera and phone tracks), motion, colour, storytelling, genre electives, editing and a final project.
- **Spin** — a random subject, with an optional twist and timer.
- **Boards** — shared challenges with friends: one target for everyone, or a separate target per person; Bingo,
  Blind Swap and weekly templates. Join by invite link, or add friends by username and invite them from the board.
- **Progress** — before/after pairs and a gentle weekly rhythm, with no streaks.

See [PRODUCT.md](PRODUCT.md) and the [design spec](docs/superpowers/specs/2026-10-15-photo-academy-design.md).

## Stack

Next.js 16 PWA (TypeScript) on Vercel · Supabase (Postgres with Row Level Security, username/password auth with invite code) ·
Cloudflare R2 for photos · Vitest + Playwright. Free tiers throughout. Why each: [ADRs](docs/adr/README.md).

## Getting started

```bash
./run up      # start Supabase and the app, prints URLs (first run installs dependencies)
./run checks  # typecheck + lint + content check + unit tests
./run down    # stop everything
```

Requirements: Docker Desktop with ~5 GB free disk, Node on the host for the Supabase CLI via `npx`. All commands,
ports and environment variables: [local development](docs/engineering/local-development.md).

## Documentation

| Start with | For |
|---|---|
| [Onboarding guide](docs/onboarding/README.md) | New contributors: the whole project on one page ([HTML](docs/onboarding/index.html)) |
| [docs/README.md](docs/README.md) | Map of every doc and what it owns |
| [Architecture](docs/engineering/architecture.md) | How the pieces fit |
| [Local development](docs/engineering/local-development.md) | `./run` commands, ports, env |
| [Deployment](docs/engineering/deployment.md) | Accounts, production env vars, owner setup steps |
| [Practices](docs/engineering/practices.md) | DDD-light, TDD, Definition of Done |
| [Visual direction](docs/design/visual-direction.md) | UI rules and approved mockups |
| [AGENTS.md](AGENTS.md) | Rules for AI agents (and humans) |

Docs ship in the same PR as the code they describe ([ADR 0015](docs/adr/0015-docs-as-code.md)).

## How we build

Each phase (one PRD) becomes a Task Blueprint via `thinking-phase`, reviewed by the owner, then built one
subtask = one PR via `autonomous-execution` with specialist agents and review gates.
See [docs/ai-methodology/](docs/ai-methodology/README.md).

| Phase | PRD | Status |
|---|---|---|
| 1 | [Foundation](docs/prd/01-foundation.md) | Built, owner production checks pending |
| 2 | [Learn](docs/prd/02-learn.md) | Built, owner field test pending |
| 3 | [Content](docs/prd/03-content.md) | Built, owner field tests in batches |
| 4 | [Spin](docs/prd/04-spin.md) | Built, owner field test pending |
| 5 | [Boards](docs/prd/05-boards.md) | Built, owner demo pending |
| 6 | [Community](docs/prd/06-community.md) | Built, owner demo pending |
| 7 | [Progress](docs/prd/07-progress.md) | Built, owner demo pending |

## License

Shared as a portfolio piece: all rights reserved, no licence for reuse. Lesson text is original (ADR 0007); lesson photos are free-licence images credited in each lesson (ADR 0023).
