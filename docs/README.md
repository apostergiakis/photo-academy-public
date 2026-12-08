# Documentation map

Start here to find anything. Each fact has one owner doc; others link to it (ADR 0015).

New contributor? Read the [onboarding guide](onboarding/README.md) first ([HTML page](onboarding/index.html)).

## Product

| Doc | Owns |
|---|---|
| [PRODUCT.md](../PRODUCT.md) | Users, purpose, positioning, principles |
| [Design spec](superpowers/specs/2026-10-15-photo-academy-design.md) | Decisions log, data model, upload & privacy flow, screens, phases |
| [PRDs](prd/) | One per build phase (01 Foundation to 09 [Notifications](prd/09-notifications.md), built; iPhone field test pending): scope, user stories, acceptance criteria |
| [Curriculum](curriculum.md) | Courses, lessons, assignment types, gear profiles |
| [Research](research/README.md) | Background research behind the curriculum and features (not decisions) |
| [What's new](whats-new.md) | Friend-facing notes on each shipped feature area |

## Decisions

| Doc | Owns |
|---|---|
| [ADRs](adr/README.md) | Architecture decisions and their trade-offs (immutable once accepted) |
| [Decision log](ai-methodology/decision-log.md) | Smaller, Blueprint-level decisions |

## Engineering

| Doc | Owns |
|---|---|
| [Architecture](engineering/architecture.md) | System diagram, code layout, key flows, environments |
| [Practices](engineering/practices.md) | DDD-light, TDD, Definition of Done, safety, git workflow |
| [Glossary](engineering/glossary.md) | Ubiquitous language |
| [Data model](engineering/data-model.md) | Tables, columns, RLS and grants summary, row lifecycle |
| [Local development](engineering/local-development.md) | `./run`, env vars, Docker/Supabase |
| [Deployment](engineering/deployment.md) | Accounts, production env vars, owner dashboard steps, password reset, leaked-secret rotation |

## Design

| Doc | Owns |
|---|---|
| [Visual direction](design/visual-direction.md) | Look, type, palette, themes, navigation, signature move, bans |
| [Mockups](design/mockups/) | Approved screen mockups (open in a browser) |
| `design/specs/` | Per-subtask design specs written by `ui-designer` (created as subtasks start) |

## AI workflow

| Doc | Owns |
|---|---|
| [AGENTS.md](../AGENTS.md) | Rules every agent and human follows |
| [AI methodology](ai-methodology/README.md) | thinking-phase → Task Blueprint → autonomous-execution |
| [Blueprint template](ai-methodology/task-blueprint-template.md) | Blueprint format |
| [Specialist team](ai-methodology/specialist-team.md) | Agent order, triggers, skills, fallbacks, run record |
| [Planning](planning/) | Blueprints: `upcoming/`, `current/`, `completed/`; per-subtask Execution Records in `records/` |
| `.claude/agents/`, `.agents/skills/` | Specialist agents and project skills |

## Superseded

- [`superpowers/plans/2026-10-15-foundation.md`](superpowers/plans/2026-10-15-foundation.md) — first Foundation plan; replaced by the Foundation Task Blueprint.
