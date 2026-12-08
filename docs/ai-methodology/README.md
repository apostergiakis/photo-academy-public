# AI-Assisted Development Methodology

A structured process for working with LLMs on Photo Academy, from understanding a task through to agent
execution. Ported from the owner's agentic-workflows repo and adapted to this stack (DL-0001).

**Interactive only** ([ADR 0013](../adr/0013-interactive-only-ai-workflow.md)). The owner triggers
`thinking-phase` and `autonomous-execution` in a session. There is no unattended issue-to-PR path, no
auto-proceed bar, and every Blueprint stops for a human.

## Why this exists

Ad-hoc LLM usage produces ad-hoc results. This methodology ensures:

1. **Decisions are documented**, not made and forgotten.
2. **Agents have full context**: no guessing, no hallucinated architecture.
3. **Work is revisitable**: anyone can see *why* something was built the way it was.
4. **Quality is consistent**: privacy, testing and standards are built in, not bolted on.

## How it works

```mermaid
flowchart TB
    subgraph L1["Layer 1 · Context Infrastructure"]
        direction LR
        DOCS["docs/<br/>adr · engineering · design · prd · spec"]
        STD["AGENTS.md<br/>standards + safety"]
        SK[".agents/skills/<br/>knowledge"]
        AG[".claude/agents/<br/>specialists + model tier"]
    end

    subgraph L2["Layer 2 · Thinking Phase — human + AI"]
        direction LR
        D1["1 Dissect"] --> D2["2 Brainstorm"] --> D3["3 Analyse"] --> D4["4 Decide"] --> D5["5 Decompose"]
    end

    BP[["Task Blueprint or micro-blueprint<br/>one subtask = one PR<br/>What · Verify · Required skills · Agent · Design spec · Docs to update"]]
    GATE{"Owner<br/>approves?"}

    subgraph L3["Layer 3 · Autonomous Execution — agents · ONE SUBTASK PER RUN"]
        direction TB
        S0["Stage 0 · Resolve one subtask, cut its branch"]
        S2["Stage 2 · Design spec<br/><i>ui-designer</i>"]
        S3["Stage 3 · Tests red<br/><i>test-writer</i>"]
        S4["Stage 4 · Build from the failing tests<br/><i>implementer · migration · content</i>"]
        S5{"Stage 5 · Review the COMPLETE diff<br/><i>code-reviewer + security-auditor</i><br/>HIGH or MEDIUM?"}
        S6{"Stage 6 · Verify<br/><i>verifier: evidence, red-proof, widths, axe</i>"}
        S7["Stage 7 · Document<br/><i>technical-writer → docs review</i>"]
        S0 --> S2 --> S3 --> S4 --> S5
        S5 -->|"yes · round &lt; 2 · rework"| S4
        S5 -->|"clean"| S6
        S6 -->|"finding · round &lt; 2 · rework"| S4
        S6 -->|"clean"| S7
    end

    RPT[["Stage 8 · Consolidate, publish, report<br/>draft PR · run record · gates · open findings"]]

    L1 -.->|"loaded by every stage"| L2
    L1 -.-> L3
    D5 --> BP --> GATE
    GATE -->|"no · fix the thin fields"| D5
    GATE -->|"yes · owner says autonomous-execution"| S0
    S7 --> RPT
    S5 -->|"cap reached"| RPT
    RPT --> HUMAN(["Owner reviews the diff,<br/>not the claim"])
    HUMAN -->|"squash-merged · next subtask"| S0
```

**Read the diagram as three claims.** Layer 1 already exists and is loaded by everything. Layer 2 is where the
owner's time is worth spending. Layer 3 has exactly two exits, a clean, verified, documented change or the rework
cap, and both land in the same report.

Layer 3 is the seven-step pipeline in [specialist-team.md](specialist-team.md): think (Layer 2), design, tests
red, build, review, verify, document. Tests are written before the build so they can be seen to fail. The rework
loop (Stage 4 → 5 → 6) re-reviews the *whole* subtask diff each round, because a fix can break something a
reviewer already passed. The outermost (Blueprint → approval → Blueprint) is where a thin field is
cheap to fix. Between them is the delivery loop: one subtask is one pull request, and the next subtask starts
only once that one has merged.

## The three layers

### Layer 1: Context infrastructure

| What | Where | Contents |
|---|---|---|
| Product | `PRODUCT.md`, `docs/prd/` | Users, principles, one PRD per build phase |
| Spec | `docs/superpowers/specs/2026-10-15-photo-academy-design.md` | Data model, upload and privacy flow, screens |
| Decisions | `docs/adr/` | ADRs (short MADR); never edited after acceptance |
| Engineering | `docs/engineering/practices.md`, `glossary.md` | DDD-light, TDD, Definition of Done, ubiquitous language |
| Design | `docs/design/visual-direction.md`, `docs/design/mockups/` | C1 Editorial, themes, navigation, approved mockups |
| Standards | `AGENTS.md` | Stack, `./run` commands, safety rules, code rules, git |
| Skills reference | [skills-reference.md](skills-reference.md) | What each capability must know; cross-tool discovery paths |
| Skills | `.agents/skills/` | Canonical skill instructions (`.claude/skills/<name>` are per-skill symlinks here) |
| Agents | `.claude/agents/`, [specialist-team.md](specialist-team.md) | Specialist definitions, each with its model tier and tool access; the roster and pipeline order |
| Decision log | [decision-log.md](decision-log.md) | Smaller recorded decisions that do not warrant an ADR |

### Layer 2: The thinking phase

Human and AI work through the problem before any code is written. Steps: Dissect → Brainstorm → Analyse →
Decide → Decompose. Output: a [Task Blueprint](task-blueprint-template.md) in `docs/planning/upcoming/`.

→ [thinking-phase.md](thinking-phase.md)

### Layer 3: Autonomous execution

Agents build from the approved Blueprint. Execution should need no input from the owner; when an agent stops to
ask, that is a signal about the Blueprint, not the agent (see [Stop and report](autonomous-execution.md#stop-and-report)).

→ [autonomous-execution.md](autonomous-execution.md)

**One run builds one subtask** and ends in one draft PR against `main`.

## Quick start

Say the skill name or reference the file directly; both reach the same place, because the skill's only job is to
load the file.

### "I want to build the next piece of a PRD"

Say **`thinking-phase`** and name the PRD or describe the task. It investigates, compares approaches, and stops
at a Blueprint for you to review. Then say **`autonomous-execution`** to build it, one subtask at a time.

### "It's a bug and I already know the root cause"

Still `thinking-phase`: its [skip table](thinking-phase.md#when-to-skip-steps) goes straight to Decompose. Give
it the evidence.

### "This change is too big to review"

Use the `slicing-pull-requests` skill.

### "Why did review miss this?"

Use the `retro-root-cause` skill.

### "It's a small change"

Every code change gets at least a [micro-blueprint](task-blueprint-template.md#micro-blueprint): a one-subtask
plan with the sibling to mirror, the tests, and the design and docs fields. It still runs the full pipeline,
because small changes are where missing tests and forgotten states hide. Documentation-only changes need no
Blueprint.

## Relationship to existing docs

| Existing | Relationship |
|---|---|
| `docs/superpowers/specs/`, `docs/superpowers/plans/` | Brainstorming output and phase-level plans. A Blueprint cites them as context; it does not replace them |
| `docs/prd/` | A Blueprint usually implements part of one PRD and links it |
| `docs/adr/` | Step 4 escalates system-wide decisions to a new ADR |
| [decision-log.md](decision-log.md) | Step 4 records smaller, non-obvious decisions here |

## Files in this directory

| File | Purpose |
|---|---|
| [thinking-phase.md](thinking-phase.md) | Layer 2: the five-step analysis process |
| [task-blueprint-template.md](task-blueprint-template.md) | The output of Layer 2; the agents' marching orders |
| [autonomous-execution.md](autonomous-execution.md) | Layer 3: stages, routing, grants, no-go list, report |
| [specialist-team.md](specialist-team.md) | Pipeline order, agent roster, skill resolution, revision policy, run record |
| [skills-reference.md](skills-reference.md) | What each capability must know, and where it lives |
| [decision-log.md](decision-log.md) | Append-only log of recorded decisions |

## Principles

1. **Think before you build.** The most expensive code solves the wrong problem.
2. **Document decisions, not just code.** "What" is in git history; "why" is in the Blueprint.
3. **Agents are as good as their context.** Give them docs, patterns and acceptance criteria, not vibes.
4. **Minimum viable process.** Skip steps that do not apply.
5. **Iterate the methodology.** If a step adds no value, remove it. If something is missing, add it.
