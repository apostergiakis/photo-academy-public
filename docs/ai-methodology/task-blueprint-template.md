# Task Blueprint Template

The output format of the [Thinking Phase](thinking-phase.md). Copy the template below into
`docs/planning/upcoming/yyMMdd[letter]_task-name.md` (for example `261015a_board-invites.md`).

Every code change needs at least a micro-blueprint; there is no size exemption. Pick the tier first
([thinking-phase.md → Pick a tier first](thinking-phase.md)): the **micro-blueprint** below for a standard change
that mirrors a sibling, the **full template** for anything else. Both are built through
[autonomous execution](autonomous-execution.md) and the same pipeline. Phase-level plans in
`docs/superpowers/plans/` stay as they are; a Blueprint links the plan task it implements.

---

## Micro-blueprint

For a standard, low-risk change that follows an existing pattern: one subtask, no brainstorm, no decision summary.
The key move is naming the sibling to mirror. If you cannot fill the **Mirror** line, or the change is on the
[strongest-tier list](autonomous-execution.md#strongest-tier-only), use the full template.

Save it like any Blueprint: `docs/planning/upcoming/yyMMdd[letter]_task-name.md`.

````markdown
# [Task Name] — Micro-blueprint

> **Type:** Micro-blueprint · **Created:** YYYY-MM-DD · **Status:** Upcoming | In Progress | Completed

- **Goal:** [one sentence — what changes and why it matters to the learner]
- **Mirror:** `path/to/sibling` — [the existing feature whose shape this copies]
- **What:** [the few files, functions, routes or content files this touches]
- **Verify:** [the one `./run` command that closes it]
- **Required skills:** [from skills-reference.md]
- **Agent:** [build lead — e.g. implementer]
- **Branch / Base:** `[type]/[slug]` / `main`
- **Design spec:** [`docs/design/specs/<id>-<slug>.md` from mockup `…` | `none — <reason>`]
- **Docs to update (ADR 0015):** [docs | `none — <reason>`]
- **Rules to honour:** [AGENTS.md rules and ADRs that apply — or "none"]
- **Security / boundary check:** [the one boundary this must respect — or "none, because …"]
- **Tests (red first):** [positive + negative case, and why each fails today]
- **Acceptance criteria:**
  - [ ] [Specific, testable criterion]
- **Escalate if:** [what would turn this into a full Blueprint]

## Execution Record

[Same tables as section 6 of the full template, filled during the run.]
````

If execution reveals a design choice, an irreversible step or a cross-context change, **stop and promote it to a
full Blueprint**.

---

## Template

````markdown
# [Task Name] — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** YYYY-MM-DD
> **Status:** Upcoming | In Progress | Completed
> **PRD:** [docs/prd/NN-name.md §section, if applicable]
> **Plan task:** [docs/superpowers/plans/… Task N, if applicable]

## 1. Problem Statement

[2–3 sentences. What is the task? What problem does it solve? Why does it matter to the learner?]

### Constraints

- [Non-negotiable requirements — privacy in RLS, free-tier limits, phone and laptop layouts, etc.]
- [Reference specific docs: e.g. "Shots readable per ADR 0009"]
- [Assumptions and ambiguities called out explicitly instead of resolved silently]

### Prior Art

- [Relevant ADRs, decision-log entries, completed Blueprints]
- [Similar implementations in the codebase]

## 2. Decision Summary

**Chosen approach:** [Name of the approach chosen in the Thinking Phase]

**Rationale:** [1–2 sentences — why this approach over the alternatives]

**Reversibility:** [Easy | Moderate | Hard — one sentence on rollback cost and lock-in]

**Human discussion required before implementation:** [Yes | No — Yes whenever a subtask is on the
strongest-tier list in autonomous-execution.md]

**Rejected alternatives:**

- [Alternative A] — rejected because [reason]
- [Alternative B] — rejected because [reason]

**Decision record:** [`none` | new ADR `docs/adr/NNNN-name.md` | `DL-NNNN` in docs/ai-methodology/decision-log.md]

**Unresolved risks:**

- [Risk 1] — mitigation: [plan]

## 3. Learner journey

[For a PRD or user-facing feature: a step-by-step first use as a member of the group, on phone and laptop. Mark each
"now what?" moment. Every step maps to a subtask in section 4 or to an out-of-scope line. It is also the script for
the PRD demo. Write `none — <reason>` for internal changes.]

## 3a. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/[relevant].md |
| Spec | docs/superpowers/specs/2026-10-15-photo-academy-design.md §[sections] |
| Decisions | docs/adr/[relevant ADRs], decision-log entries |
| Engineering | docs/engineering/practices.md, docs/engineering/glossary.md |
| Design | docs/design/visual-direction.md, docs/design/mockups/[relevant].html |
| Standards | AGENTS.md |

**Key patterns to follow:**

- [Pattern] — see [file path or doc]

**Key files in the codebase:**

- `src/domains/<context>/…` — [what it does, why it matters]
- `tests/…` — [existing test patterns to follow]

## 4. Subtasks

### 4.1 [Subtask Name]

**What:** [Concrete description — files, functions, tables, routes to create or change]

**Verify:** [The one concrete check that closes this subtask — preferably a `./run` command]

**Required skills:** [From skills-reference.md — e.g. Database & RLS, Implementation, Test Generation]

**Agent:** [Lead agent — e.g. implementer. The agent definition carries the model tier.]

**Branch:** [`feat/…` — this subtask is one PR]

**Base:** [`main`, or the branch of the subtask this one builds on]

**Status:** [`not started` → `in review` (PR open, link it) → `merged`]

**Acceptance criteria:**

- [ ] [Specific, testable criterion]
- [ ] [Specific, testable criterion]
- [ ] Tests pass: [which tests]

**Design spec:** [`docs/design/specs/<subtask-id>-<slug>.md`, starting from mockup `docs/design/mockups/…` —
written by `ui-designer` at Stage 2 | `none — <reason>` when nothing user-visible changes]

**Docs to update (ADR 0015):**

- [e.g. `docs/engineering/data-model.md` — new `boards` table + policies; `src/domains/challenges/README.md` — new export; or `none — <reason>`]

**Context pointers:**

- [Specific doc or mockup the agent should read for this subtask]

**Testing requirements:**

- Positive: [happy path]
- Negative: [other user, non-member, invalid input, expired link…]
- Red first: [why each test fails before the change — the test-writer confirms it at Stage 3]
- RLS: [which tables, which users]
- E2E: [if this subtask changes a covered flow]
- Contract: [what crosses a context, the database or content boundary, and the test that pins both sides — or
  `none — <reason>`]

**Security considerations:**

- [Input validation]
- [Authentication and RLS]
- [Data exposure — signed URLs, EXIF, logs]

---

### 4.2 [Subtask Name]

[Same structure as above]

---

> Do not add a "Verification & Cleanup" subtask. Gates and verification run inside every subtask (Stages 4 and 6
> of autonomous-execution.md). A subtask that ships nothing cannot be a pull request.

## 5. Execution Plan

**Estimated scope:** [Lines of change, number of files]

**One subtask = one run of autonomous execution = one draft PR.**

- **Order:** [independent subtasks, and for any that build on another, what they need from it]
- **Cut from scope:** [what was dropped rather than decomposed, and where it was noted]
- **Cleanup owed:** [old paths to delete, contract phases pending]

## 6. Execution Record

[Blueprints created after 2026-10-16: one line per subtask here (status, PR, link to
`docs/planning/records/<blueprint-stem>/<subtask-id>.md`). The tables below go in that record file.]

[Left empty at authoring time. Filled during and after autonomous execution.]

**Run record**

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| | | | | | | |

Record `self` wherever the session did the work, with the reason. A substituted agent is recorded as
substituted.

**Quality gates** — passed / failed / not run (with reason)

| Gate | Command | Result |
|---|---|---|
| Checks | `./run checks` | |
| RLS | `./run test:db` | |
| E2E | `./run test:e2e` | |
| Verifier | acceptance evidence, red-proof, 390 px, 1440 px, keyboard, axe | |

**Revisions**

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| | | | | |

**Deviations from plan**

- [Anything that shipped which section 4 did not specify; any acceptance criterion left unticked, and why]

**Findings not acted on**

- [LOW findings and pre-existing issues deliberately left out of scope]

**PR:** [link]

---

## Appendix

### Investigation Notes

[Findings from Step 1 worth keeping]

### Brainstorm Notes

[Approaches considered in Step 2, if useful later]

### Analysis Matrix

[The Step 3 evaluation, if it adds value]
````

---

## Usage notes

- **Required skills are mandatory.** Every implementation subtask lists **Implementation**. Subtasks that create
  or change tests list **Test Generation**. Subtasks that add or change a table, policy or function list
  **Database & RLS**. Subtasks with authentication, input handling, uploads or signed URLs list
  **Security Review**.
- **Design spec and Docs to update are mandatory.** Write `none — <reason>` rather than leaving either out;
  execution stops on a missing field.
- **Agent is mandatory and names the lead.** Assign a `sonnet` agent only if the subtask names a concrete
  precedent to copy, its **Verify** is a runnable command, and it avoids the
  [strongest-tier list](autonomous-execution.md#strongest-tier-only). When in doubt, keep it with an `opus` agent.
- **A subtask is a pull request.** It spans whatever layers its increment needs, merges on its own, and leaves
  `main` deployable. Target 300–500 lines of production code, tests excluded — never a reason to split an
  increment.
- **Remove sections that do not apply.** No prior art: say "None found."
- **Link, don't duplicate.** Point to the ADR or spec section; do not paste it.
- **Keep it current.** Move `upcoming/` → `current/` → `completed/` as work progresses, committed with the change
  it describes.
