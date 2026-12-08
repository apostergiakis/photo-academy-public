# The Thinking Phase

The collaborative analysis that happens **before any code is written**. Owner and AI work through the problem,
make decisions, and produce a [Task Blueprint](task-blueprint-template.md) that agents can execute.

For any non-trivial change, this phase **must** consult the `architect` agent before converging on a solution.
The architect's job is not to bless the first idea. It forces comparison across designs, surfaces tradeoffs and
judges reversibility.

**When to use this:** every code change. This is Step 1 (Think) of the pipeline in
[specialist-team.md](specialist-team.md); no code is written without at least a micro-blueprint.

**Pick a tier first:**

| Tier | When | Output |
|---|---|---|
| Micro-blueprint | A standard, low-risk change that mirrors an existing sibling: no design choice, nothing on the [strongest-tier list](autonomous-execution.md#strongest-tier-only), one subtask | [Micro-blueprint](task-blueprint-template.md#micro-blueprint): run Step 1 briefly and Step 5 for its single subtask |
| Full Blueprint | Anything else: a design choice, several subtasks, a schema or privacy change, no sibling to mirror | All five steps, [full template](task-blueprint-template.md#template) |

If you cannot name the sibling to mirror, it is not a micro-blueprint. If building a micro-blueprint reveals a
design choice, an irreversible step or a cross-context change, stop and promote it to a full Blueprint.

This phase assumes the guardrails in `AGENTS.md`: state assumptions explicitly, surface competing
interpretations, prefer simpler approaches, avoid speculative design.

## How to run it

Reference this file (or say `thinking-phase`) and describe the task: name the PRD section, paste the bug report,
or describe the feature. You do not need to restate the process.

Read [task-blueprint-template.md](task-blueprint-template.md) and [skills-reference.md](skills-reference.md)
alongside it. The first is the output format; the second is the capability map Step 5 assigns agents from.

**Delegate the investigation.** Dispatch read-only `Explore` agents to trace current behaviour, affected paths
and a reference implementation. Prefer two narrow parallel traces over one broad one: *"how does X work"* paired
with *"how do paths A and B differ"* is what finds root causes.

**Read attached evidence before tracing code.** Screenshots, console output, failing test logs and Supabase logs
usually name the failure directly. If evidence is unavailable, say so rather than presenting a code-only trace as
evidence-led.

**Pass every delegated agent resolved `SKILL.md` paths, not skill names.** An agent given a name guesses, or
loads nothing. If delegation is unavailable, do the work inline and disclose it as `self` in the planning record.

**Consult `architect` for genuinely architectural choices**, and skip it for a bug with an obvious root cause.
Record the skip and its reason either way.

**Record what blocks a trustworthy Blueprint as an open question** rather than assuming an answer. Ask the owner
only about decisions that materially block; everything else is yours to resolve.

Do not implement code or execute the Blueprint. End with the Blueprint saved to `docs/planning/upcoming/`, then
**stop and wait** for the owner to review it and say `autonomous-execution`
([ADR 0013](../adr/0013-interactive-only-ai-workflow.md)).

## The 5 steps

### Step 1: Dissect

**Goal:** understand the task deeply before proposing solutions.

Work like a detective: gather information, form hypotheses, confirm or disconfirm them against the code and
docs. Make no changes yet.

1. **State the task in your own words.** If you cannot explain it clearly, you do not understand it yet.
2. **Map it to existing code and patterns.**
   - Which bounded context owns it (`identity`, `learning`, `shots`, `challenges` — ADR 0014)?
   - Where does the behaviour live today, and which code paths are involved?
   - What patterns do similar features use? Which tests exist in this area?
   - Which PRD and spec sections describe it?
3. **Identify unknowns.** Unclear requirements (ask the owner), unknown code behaviour (investigate), missing
   documentation (research).
4. **Identify constraints.** What is non-negotiable?
   - Privacy enforced in RLS only (ADR 0004, 0009); RLS test per table (ADR 0022)
   - Private R2 bucket and signed URLs (ADR 0005); resized images only, never GPS (ADR 0006)
   - Free-tier limits (spec §3): Supabase Free, R2 10 GB, Vercel Hobby non-commercial
   - Phone and laptop both first-class; WCAG 2.2 AA; offline upload queue on weak signal
   - Next.js 16 conventions (`src/proxy.ts`, async request APIs)
   - Ubiquitous language ([glossary.md](../engineering/glossary.md))
5. **Check for prior art.**
   - `docs/adr/` for relevant ADRs
   - [decision-log.md](decision-log.md) for smaller recorded decisions
   - `docs/planning/completed/` for similar past Blueprints
   - `docs/superpowers/plans/` for the phase plan this task belongs to
6. **Consult the architect early.** For non-trivial work, ask `architect` which decisions are genuinely
   architectural, which alternatives must be compared, and where the irreversibility traps are.

7. **For a PRD or any user-facing feature, write the Learner journey.** Walk through first use as a member of the
   group, on phone and laptop, step by step. Mark every point where they would ask "now what?" or "where is X?".
   Every step must map to a subtask or an explicit out-of-scope line ([DL-0022](decision-log.md)).

**Output:** a clear problem statement with unknowns, constraints and prior art. Resolve significant unknowns
before proceeding.

---

### Step 2: Brainstorm

**Goal:** generate 2–4 viable approaches before narrowing.

Act as a sounding board: investigate, ask questions, raise concerns, suggest alternatives, weigh tradeoffs. Push
back on each other. Make no changes yet.

1. **For each approach, with the architect, describe:**
   - The core idea (1–2 sentences)
   - Which contexts, files and tables would change
   - How it interacts with existing patterns and RLS policies
   - What it makes easy and what it makes hard
   - How reversible it is
2. **Include the minimum viable option.** What is the smallest change that solves the problem? What does doing
   more cost?
3. **Surface tradeoffs.** What does each optimise for, sacrifice, and risk? What is the rollback cost? Which parts
   create lock-in (schema shape, RLS policy shape, R2 object keys, URLs users bookmark)?

**Anti-patterns:** one approach rubber-stamped; over-engineering when a simple solution exists; the AI driving
the whole brainstorm unchallenged; anchoring on the first idea.

**Output:** 2–4 named approaches with tradeoffs and a reversibility assessment each.

---

### Step 3: Analyse

**Goal:** evaluate each approach against explicit criteria.

1. **Criteria** (adjust per task):

   | Criterion | Question |
   |---|---|
   | Correctness | Does it solve the actual problem? |
   | Privacy | Can any user read or change another user's private data? Is it enforced in RLS? |
   | Testing | Can each subtask be proven with unit and RLS tests, leaving E2E to the PRD's closing E2E subtask (ADR 0022)? |
   | Maintainability | Will someone understand this in 6 months? |
   | Performance | Query count, payload size, bundle size, phone on weak signal? |
   | Security | Input validation, authentication, secrets, signed URL scope? |
   | Pattern alignment | Does it follow ADR 0014 contexts and existing code? |
   | Cost | Does it stay inside the free tiers? |
   | Scope | How much code changes? How big is the blast radius? |
   | Reversibility | How hard is it to undo? |

2. **Evaluate each approach honestly.** If unsure about a dimension, say so and flag it for investigation.
3. **Classify reversibility:**
   - **Easy** — rollback is local, low-risk, code only
   - **Moderate** — rollback touches several files, a migration, or stored data
   - **Hard** — rollback affects data shape in production, R2 objects, privacy guarantees users relied on, or
     a contract users see
4. **Check against the docs:** ADR 0014 (contexts), ADR 0004/0009 (RLS and privacy), ADR 0005/0006 (storage and
   images), ADR 0022 (testing), `docs/engineering/practices.md`.
5. **Name the decisive factor.** Often one criterion dominates; for this app it is frequently privacy.
6. **Escalate hard-to-reverse options.** Mark them for explicit owner discussion before planning continues.

**Output:** a comparison with reversibility classification and a named decisive factor.

---

### Step 4: Decide

**Goal:** make the decision and document it.

1. **State the decision.** "We're going with Approach B because..."
2. **Document the rationale** in the shape of an ADR: context, options considered, decision, consequences.
3. **Record reversibility explicitly** — easy, moderate or hard, and why.
4. **Require owner discussion for low reversibility.** The AI can recommend; it cannot finalise a hard-to-reverse
   decision alone.
5. **Require it for the strongest-tier list too.** If any subtask sits on
   [autonomous-execution.md's strongest-tier list](autonomous-execution.md#strongest-tier-only) — RLS policies,
   migrations, auth and session handling, signed URL issuance, service-role use — or would need anything on the
   [no-go list](autonomous-execution.md#no-go-list), set `Human discussion required: Yes` regardless of
   reversibility.
6. **Decide whether this needs recording, and where.** Record when someone would otherwise re-litigate the choice:
   a plausible alternative was rejected for a non-obvious reason, it constrains future work, it is hard to
   reverse, or a reviewer would ask "why not X". Set the Blueprint's **Decision record** field to:
   - a new ADR in `docs/adr/` (plus a row in its README) for anything system-wide or hard to reverse;
   - a `DL-NNNN` entry in [decision-log.md](decision-log.md) for a smaller, local choice;
   - `none` otherwise.
7. **Flag unresolved risks** with mitigation plans. Do not hide uncertainty.

**Escalate to a full ADR when** the decision changes a system-wide pattern, crosses bounded contexts, is hard to
reverse, or sets a precedent future tasks will follow.

**Output:** a documented decision with rationale, reversibility, and a human-review flag when required.

---

### Step 5: Decompose

**Goal:** break the decided approach into executable subtasks.

1. **One subtask is one pull request.** Decompose straight into shippable increments, not into layers. Each
   subtask must:
   - **Merge on its own**, leaving `main` healthy and deployable
   - **Deliver something usable** — someone could use it, or it could be enabled for someone
   - **Reference only what already exists** on `main`, or in an earlier subtask of the same chain
   - **Be safe to be live** — inert until reachable, or a behaviour change you would ship today
   - **Be testable** — clear acceptance criteria and a `Verify` that is a runnable `./run` command where possible
   - **Be ordered** — dependencies between subtasks are explicit

   Target **300–500 lines of production code**, tests excluded. This is a reviewer-effort signal, not a split
   trigger: **never split an increment to hit it.**

   A subtask spans whatever layers its increment needs: a migration with its RLS test, the `server/` query, the
   `ui/` component and the route are one subtask, not four. Use `slicing-pull-requests` when the shape is not
   obvious.

2. **For each subtask, specify** (the first six are what execution dispatches on; a subtask missing one cannot
   be routed):
   - **What** — concrete files, functions, tables, routes
   - **Verify** — the one concrete check that closes it, preferably a `./run` command
   - **Required skills** — capabilities from [skills-reference.md](skills-reference.md)
   - **Agent** — which agent leads the build (the agent definition carries the model tier)
   - **Design spec** — `docs/design/specs/<subtask-id>-<slug>.md` and the mockups it starts from, or
     `none — <reason>` when nothing user-visible changes
   - **Docs to update** — the ADR 0015 docs this changes, or `none — <reason>`
   - **Acceptance criteria**, including tests
   - **Context pointers** — PRD, spec section, ADRs, design mockup
   - **Testing requirements** — unit, RLS and E2E; positive and negative cases
   - **Security considerations** — validation, authentication, RLS, data exposure

   **Content subtasks** run the [content pipeline](specialist-team.md#content-pipeline), so they name its research
   step: **What** lists each lesson slug with its brief, `docs/research/lessons/<course-slug>/<lesson-slug>.md`, and the
   verification-required items it must try to resolve; **Required skills** is Content; **Agent** is
   `content-author`; **Verify** is `./run checks` plus `content-reviewer` clean; acceptance criteria follow
   [PRD 03](../prd/03-content.md#acceptance-criteria-per-course), including the drill the owner will field-test.

3. **Identify parallelisable work.** Mark which subtasks are independent and which build on another.

4. **Give every subtask a branch and a base.** Branch `<type>/<short-slug>` per `AGENTS.md` → Git. Base is
   `main`, or the branch of the subtask this one builds on — which tells execution to wait until that one has
   merged.

5. **Name the gates** each subtask's agents can run, scoped to what changed:
   - `./run checks` — typecheck, lint, content check, unit tests
   - `./run test <path>` — scoped unit tests
   - `./run test:db` — RLS tests (any subtask touching a table or policy)
   - `./run test:e2e` — when the subtask changes a flow covered by E2E
   - `./run db:reset` — only when a migration must be applied locally; naming it in `Verify` is how the owner
     pre-approves it with the Blueprint
   - Manual checks: phone width, laptop width, keyboard

6. **Save the Blueprint** to `docs/planning/upcoming/yyMMdd[letter]_task-name.md` (date of creation, a letter
   when several share a day: `261015a_board-invites.md`). Ask the owner before committing it. Execution commits
   its updates alongside the code it describes.

**Anti-patterns:** subtasks big enough to need their own thinking phase; missing test tasks; a table without an
RLS test; vague acceptance criteria ("make it work").

**Output:** a complete [Task Blueprint](task-blueprint-template.md). Stop and wait for the owner.

---

## When to skip steps

| Situation | Skip to |
|---|---|
| Bug with obvious root cause | Step 5 — plan the fix |
| Approach already decided by the owner or an ADR | Step 3 — validate, then decompose |
| Spiking / exploring | Stop after Step 2 — no Blueprint for spikes |
| Standard change that mirrors a sibling | Micro-blueprint — Step 1 briefly, then Step 5 for one subtask |
| Lesson or deck content only (`content/`) | Micro-blueprint naming the research step, then the content pipeline: `content-researcher` → `content-author` → `content-reviewer` |
| Documentation only (no code, no content) | No Blueprint — `technical-writer` or the owner edits it directly |
| Tests and docs only (no `src/`, `supabase/`, `content/`) | Micro-blueprint, then the [fast lane](autonomous-execution.md#fast-lane) |

There is no size exemption: a five-line change still gets a micro-blueprint, red tests and review.

## Skills and the thinking phase

| Step | Capabilities | What they provide |
|---|---|---|
| 1 Dissect | Architecture, Security Review | Context ownership, docs to read, early trap detection |
| 2 Brainstorm | Architecture, Implementation | Feasible approaches grounded in the codebase |
| 3 Analyse | Architecture, Security Review, Code Review | Tradeoffs, reversibility, privacy risk |
| 4 Decide | Architecture, Documentation | ADR or decision-log entry |
| 5 Decompose | All relevant | Per-subtask Required skills, Agent, Design spec and Docs to update |

Each subtask's **Required skills** field tells execution which agents to dispatch and which `SKILL.md` files to
load.
