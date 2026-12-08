# Specialist Team

The registry of agents that build one Blueprint subtask, the order they run in, the skills each must load, and
what the run record must show. [autonomous-execution.md](autonomous-execution.md) is the protocol that runs
this team; this file is the roster it reads. Domain knowledge lives in skills (`.agents/skills/`); role, tools,
handoff and stop behaviour live in agents (`.claude/agents/`). Decided in DL-0002.

## Execution order

One subtask is one pull request. Each run walks these steps in order:

| Step | What | Agent | Skipped when |
|---|---|---|---|
| 1 Think | Approaches, placement, reversibility; the (micro-)Blueprint | `architect` (in the thinking phase) | Never for code. It happens before the run, not inside it |
| 2 Design | Screen spec in `docs/design/specs/<subtask>.md` | `ui-designer` | No user-visible change (skip reason recorded) |
| 3 Tests red | Failing tests plus why each fails, handed to the builder | `test-writer` (red-first mode) | Never for code. Content subtasks run the [content pipeline](#content-pipeline) instead |
| 4 Build | The smallest change that turns the red tests green | `implementer`, `supabase-migration-engineer` or `refactoring-specialist` | Never |
| 5 Review | Complete diff, both reviews in parallel | `code-reviewer` + `security-auditor` when triggered | Never |
| 6 Test | Gates, acceptance evidence, red-proof, widths, keyboard, axe | `verifier` | Never |
| 7 Document | ADR 0015 doc list, then a docs-only review | `technical-writer`, then `code-reviewer` (§9 only) | **Docs to update** is `none — <reason>` and the writer confirms it |

Steps run in sequence: each consumes the previous step's output (the spec feeds the tests' accessible names; the
red tests feed the build). Within a step, agents with independent inputs run in parallel, for example the two
reviewers.

When a subtask has schema and application parts, step 4 runs `supabase-migration-engineer` first, then
`implementer`, both from the same red tests. Refactoring subtasks get characterisation tests at step 3 (green on
the current code, by design). Content subtasks run the [content pipeline](#content-pipeline), not these steps.

```mermaid
flowchart LR
  T["1 Think<br/>architect"] --> D["2 Design<br/>ui-designer"] --> R["3 Tests red<br/>test-writer"]
  R --> B["4 Build<br/>implementer · migration · content"]
  B --> V{"5 Review<br/>code-reviewer + security-auditor"}
  V -->|"HIGH/MEDIUM, round < 2"| B
  V -->|"clean"| X{"6 Test<br/>verifier"}
  X -->|"finding, round < 2"| B
  X -->|"clean"| W["7 Document<br/>technical-writer → docs review"]
  W --> P(["Draft PR"])
```

## Content pipeline

Content subtasks (anything under `content/`) do not run the code pipeline above. One subtask is one lesson, or
one course's lessons in a single PR (PRD 03); steps 1–3 run per lesson inside it:

| Step | What | Agent | Output the next step needs |
|---|---|---|---|
| 1 Research | Sourced facts with confidence, Z30 / phone split, misconceptions, gear and drill notes | `content-researcher` | `docs/research/lessons/<course-slug>/<lesson-slug>.md` |
| 2 Write | Lesson, drill, gear tips from the brief's facts only; `./run checks` green | `content-author` | content files + facts withheld or requested |
| 3 Validate | Independent check of the files against the brief | `content-reviewer` | findings table, `Skills applied:` line |
| 4 Field test | Owner shoots at least one drill of the course before merge | owner | merge decision (PRD 03) |

- **Independence.** `content-reviewer` gets the changed files and their briefs, not the author's report.
- **Rework.** HIGH and MEDIUM go back to `content-author`, at most 2 rounds, and step 3 repeats on the complete
  diff. A missing fact goes to `content-researcher` first. A fact that still cannot be sourced is removed from the
  lesson, not softened.
- **Agents never field-test.** Step 4 is the owner's; the draft PR states which drill is waiting for it.

```mermaid
flowchart LR
  R["1 Research<br/>content-researcher"] --> A["2 Write<br/>content-author"]
  A --> V{"3 Validate<br/>content-reviewer"}
  V -->|"HIGH/MEDIUM, round < 2"| A
  V -->|"missing fact"| R
  V -->|"clean"| P(["Draft PR"]) --> F["4 Field test<br/>owner"]
```

## Agents

| Agent | Prompt file | Trigger | Required skills | Fallback |
|---|---|---|---|---|
| `architect` | [architect.md](../../.claude/agents/architect.md) | Thinking phase for any non-trivial change; a build agent stops on a design question | from Blueprint; `secure-coding` for privacy-touching designs | `self`, disclosed in the planning record |
| `ui-designer` | [ui-designer.md](../../.claude/agents/ui-designer.md) | Subtask changes anything a user sees | `ui-implementation`; global `impeccable` craft floor if installed | `self`, disclosed; never skip silently |
| `test-writer` | [test-writer.md](../../.claude/agents/test-writer.md) | Every code subtask (red-first); review asks for a missing test | `rls-testing` for RLS, `e2e-verification` for E2E | `self`, disclosed |
| `implementer` | [implementer.md](../../.claude/agents/implementer.md) | Application code with a named precedent | `nextjs-supabase-patterns` (server), `ui-implementation` (UI), `react-best-practices`, `secure-coding` at trust boundaries | `self`, disclosed |
| `supabase-migration-engineer` | [supabase-migration-engineer.md](../../.claude/agents/supabase-migration-engineer.md) | Table, column, policy, function, grant or seed change | `supabase-migrations`, `rls-testing`, `secure-coding` | Stop. Strongest tier; no `self` fallback |
| `refactoring-specialist` | [refactoring-specialist.md](../../.claude/agents/refactoring-specialist.md) | Behaviour-preserving restructuring | `nextjs-supabase-patterns`, `react-best-practices` for UI | Stop |
| `content-researcher` | [content-researcher.md](../../.claude/agents/content-researcher.md) | Content step 1, per lesson; a missing fact from the author or reviewer | `lesson-research`, `writing-lint-clean-markdown` | `self`, disclosed |
| `content-author` | [content-author.md](../../.claude/agents/content-author.md) | Content step 2, once a brief exists | `content-authoring`, `writing-lint-clean-markdown` | `self`, disclosed |
| `content-reviewer` | [content-reviewer.md](../../.claude/agents/content-reviewer.md) | Content step 3, after every author round | `content-review`, `content-authoring` | `self` only when no independent agent can run; the content is then unreviewed |
| `code-reviewer` | [code-reviewer.md](../../.claude/agents/code-reviewer.md) | Every diff (step 5) and every docs diff (step 7) | `code-reviewer` plus the build skills the diff touched | `self` only when no independent agent can run; the run is then unreviewed |
| `security-auditor` | [security-auditor.md](../../.claude/agents/security-auditor.md) | Diff touches a migration, policy, server action, route handler, `src/proxy.ts`, auth, env, signed URLs, R2, uploads, EXIF, user-rendered text or an outbound request | `secure-coding`, plus `rls-testing` / `supabase-migrations` / `nextjs-supabase-patterns` as touched | Stop. Never `self` |
| `verifier` | [verifier.md](../../.claude/agents/verifier.md) | Review is clean | `e2e-verification` | `self`, disclosed; acceptance ticks then carry the `self` mark |
| `technical-writer` | [technical-writer.md](../../.claude/agents/technical-writer.md) | **Docs to update** is not `none`; phase-end sweep | `writing-lint-clean-markdown` | `self`, disclosed |

Model tier lives in each agent's frontmatter. The [strongest-tier list](autonomous-execution.md#strongest-tier-only)
overrides it.

## Skill resolution

- Resolve every skill name to `.agents/skills/<name>/SKILL.md` before dispatch, and pass the paths in the
  prompt. An agent given a name guesses or loads nothing.
- Each agent's **Load first** lists its baseline skills; the subtask's **Required skills** adds to them.
- The security auditor loads `secure-coding` first, then every topical skill matching the changed surface.
- If a required skill file does not exist, stop that step and report the missing path. Do not approximate it
  from its name.
- Every agent's output starts with `Skills applied:` and the paths it read. The run record copies that line.

## Revision policy

- **Cap: 3 rework rounds** per code subtask (2 for content), counting review and verifier findings together
  ([DL-0021](decision-log.md)).
- **Tests-in-rework:** new code a fix adds ships with its own red-first test in the same round.
- HIGH and MEDIUM findings from step 5 or step 6 go back to the agent that owns the files (a missing test goes to
  `test-writer`, which writes it red-first).
- After any rework, **both** reviews repeat on the complete diff, then the verifier runs again.
- LOW findings are recorded, never reworked.
- Stop when the cap is reached with HIGH or MEDIUM open, or a finding needs a product or architecture decision.

## Run record

Every step gets a row, including skipped ones:

| Step | Agent requested | Actual executor | Skills requested | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 2 Design | ui-designer | ui-designer | `ui-implementation` | `.agents/skills/ui-implementation/SKILL.md` | 1 | spec `docs/design/specs/…` |
| 3 Tests red | test-writer | test-writer | `rls-testing` | … | 1 | 6 tests red, reasons recorded |
| 4 Build | implementer | `self` (dispatch unavailable) | … | … | 1 | 6/6 green |

A content run uses the same columns with the content steps:

| Step | Agent requested | Actual executor | Skills requested | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 1 Research | content-researcher | content-researcher | `lesson-research` | `.agents/skills/lesson-research/SKILL.md` | 1 | `docs/research/lessons/leading-lines.md`, 9 facts (7 verified, 2 single-source) |
| 2 Write | content-author | content-author | `content-authoring` | `.agents/skills/content-authoring/SKILL.md` | 1 | lesson + drill, `./run checks` green |
| 3 Validate | content-reviewer | content-reviewer | `content-review` | `.agents/skills/content-review/SKILL.md` | 1 | 1 HIGH (unsourced claim) |
| 3 Validate | content-reviewer | content-reviewer | `content-review` | … | 2 | clean |
| 4 Field test | owner | owner | — | — | — | waiting: drill `follow-me` |

**Actual executor** distinguishes three cases:

- the requested agent, dispatched natively
- a **substitute** (another or generic agent): name it and say why
- **`self`**: the orchestrating session did the work. `self` is never independent. A `self` review or `self`
  verification does not count as review or verification in the report, and an all-`self` run is a failed run
  however good the code is

## Files

| Path | Holds |
|---|---|
| `.claude/agents/*.md` | Agent definitions (Claude Code only) |
| `.agents/skills/<name>/SKILL.md` | Canonical skills; `.claude/skills/<name>` symlinks here |
| `docs/design/specs/<subtask>.md` | Design specs written at step 2 |
| [skills-reference.md](skills-reference.md) | Capabilities, skills list, quick reference |
