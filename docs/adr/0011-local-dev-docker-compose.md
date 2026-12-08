# 0011 — Local dev: Docker Compose for the app, Supabase CLI for Supabase

- Status: Accepted · Date: 2026-10-15

## Context
The owner wants Docker-based local development with one command. Supabase locally is ~10 containers.

## Options
1. Docker only for Supabase; app runs natively with `npm run dev`.
2. **Compose runs the app; Supabase CLI runs Supabase** (its own containers), wrapped in one command.
3. Vendor Supabase's self-hosting `docker-compose.yml` into the repo.
4. Hand-built minimal Compose (Postgres + GoTrue + PostgREST + Mailpit).

## Decision
Option 2, behind a single project script **`./run`** (a single bash project script). Every dev task goes through it:

| Command | Does |
|---|---|
| `./run up` | Starts Supabase (CLI) if not running, writes local keys to `.env.local`, starts the app container, prints URLs (app, Studio, Mailpit) |
| `./run down` | Stops the app container and Supabase |
| `./run init` | First-time setup: install deps in the container, apply migrations, seed |
| `./run logs [service]` | Follow logs |
| `./run sh` / `./run npm <args>` | Shell / npm inside the app container |
| `./run checks` | typecheck + lint + content check + unit tests |
| `./run test` · `test:db` · `test:e2e` | Unit · RLS · Playwright |
| `./run db:reset` · `db:migration <name>` · `db:types` | Reset local DB · new migration · regenerate TS types |
| `./run status` | What's running, URLs |

The app container reaches Supabase on the host via `host.docker.internal`. Migrations, type generation and RLS tests use the Supabase CLI — the same tool that deploys to production. CI calls the same `./run` commands.

## Consequences
- + One command; no Supabase internals to maintain; prod-like migrations.
- − Two tools behind the command; Node still useful on the host for the CLI (it can run via `npx`).
- − Hot reload in a macOS container needs file-watch polling (`WATCHPACK_POLLING=true`) and is slower than native.
- − Needs disk space: Supabase images are several GB (current machine has ~2 GB free — must be freed first).
