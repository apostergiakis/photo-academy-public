# Autonomous Execution Protocol

How a session executes an approved [Task Blueprint](task-blueprint-template.md) by **dispatching specialist
agents** through a fixed seven-step pipeline — design, tests red, build, review, verify, document — and looping on
findings until the change is clean or the loop stops for a stated reason.

**Authority:** this is the execution protocol for this repository. The agent roster is
[specialist-team.md](specialist-team.md); routing from a subtask's fields is the table in
[Stage 0](#stage-0--load-and-resolve), backed by `.claude/agents/`.

**When to use this:** after the owner has read a Blueprint and replied `autonomous-execution`. That reply is the
only approval path ([ADR 0013](../adr/0013-interactive-only-ai-workflow.md)): there is no unattended dispatch and
no auto-proceed bar. Always stop after producing a Blueprint and wait for it.

**One run builds one subtask.** A Blueprint's subtasks are its pull requests. Name the subtask to build
(`autonomous-execution 4.2`); with none named, build the first still marked `not started`. A run ends with one
draft PR, and the owner invokes it again for the next subtask.

Never build two subtasks in one run. Batching them recreates the review queue this exists to break up, and the
second would be built on a branch review may still change.

The session should not need to ask the owner anything **during** execution. If it does, the Blueprint was
incomplete — useful signal about the Blueprint, not a normal part of the flow. [Stop and report](#stop-and-report)
still applies.

---

## What invoking this authorises

Invoking this against an approved Blueprint authorises, **for the one subtask being built**:

- repository reads and searches, and non-destructive inspection commands
- focused file edits
- the gate commands in [Stage 4](#stage-4--build), plus any further `./run` command the subtask's `Verify` names
  (that is how the owner pre-approves, for example, `./run db:reset`)
- `./run db:migration <name>` and `./run db:types` when the subtask changes the schema
- iterative fixes for failures the implementation itself caused
- creating the subtask's branch, committing to it, pushing **that branch only**, and opening a **draft** pull
  request against its base

It does not authorise anything on the [no-go list](#no-go-list), nor: marking a PR ready for review, pushing any
other branch, retargeting a base, touching an earlier subtask's PR, deploying, dependency changes, scope
expansion, or any command against a hosted service. Ask before any of those.

Two entries relax `AGENTS.md` → Permission required, deliberately and narrowly: the verification grant in
[Stage 4](#stage-4--build) and the publication grant in [Stage 8](#publish-the-subtask). Each states its scope and
what happens if the owner declines it.

---

## No-go list

A run **never** does these, whatever the Blueprint says. A Blueprint that requires one is wrong: stop and report.

- Disable, drop or weaken RLS on any table, or add a policy broader than the Blueprint's agreed rule
  (`using (true)` on user data, `to anon` on private data)
- Put the service-role key, or any module that reads it, into client code or a `NEXT_PUBLIC_*` variable
- Edit or delete an applied migration in `supabase/migrations/` — fix forward with a new one
- Make the R2 bucket (or any storage bucket) publicly readable, or issue unsigned / long-lived URLs
- Read, print, create, rotate or commit secret values (`.env.local`, `.env.test.local`, keys, tokens), or change
  CI secrets
- Force-push, push to `main`, rewrite published history
- Merge a pull request or mark one ready for review **from inside a subtask run**. Merging is the orchestrator's
  step: the owner allows squash-merging into `main` once CI is green (owner decision 2026-10-16, AGENTS.md → Git)

## Strongest tier only

Whatever tier a subtask would otherwise get, these stay with an `opus` agent (`architect`,
`supabase-migration-engineer`, `security-auditor`, `refactoring-specialist`) and force
`Human discussion required: Yes` in the Blueprint:

- RLS policies, security-definer functions, grants and anything else that decides who can read a row
- Migrations that change existing tables or data
- Auth and session handling: `src/proxy.ts`, login and sign-up actions, cookie and redirect logic
- Signed URL issuance, R2 object keys, upload quota and rate limits
- Any use of the service-role client
- EXIF handling where GPS could leak
- Anything the Blueprint lists under **Unresolved risks**

The failure mode here is not a visible error. It is confident, plausible, wrong code that typechecks: a policy
that reads correctly and leaks photos, a test that passes because it used the service-role client.

**The known weak spot is Next.js 16.** Model training data skews older. Watch for `middleware.ts` instead of
`src/proxy.ts`, synchronous `cookies()` / `headers()` / `params`, the deprecated `@supabase/auth-helpers-nextjs`
instead of `@supabase/ssr`, and `getSession()` trusted for authorisation on the server. `./run checks`
(typecheck) catches some of this; the reviewer must catch the rest.

---

## The core rule

**The session orchestrates. Agents do the work.**

The session reads the Blueprint, dispatches, collects results, routes findings and reports. It does not
implement, test or review the change itself.

Doing the work inline is permitted **only** when dispatch is genuinely unavailable, recorded as `self` in the run
record with the reason. A run whose record says `self` on every row is a failed run even if the code is good:
nothing was independently reviewed.

---

## The pipeline

Every subtask, from a full Blueprint or a micro-blueprint, goes through the same seven steps
([specialist-team.md](specialist-team.md) is the roster). Each stage below is the step of the same number:

| Stage | Step | Agent | Output the next stage needs |
|---|---|---|---|
| 0 | Load and resolve | session | branch cut, agents and skill paths resolved |
| 1 | Think | `architect`, in the thinking phase | the approved (micro-)Blueprint; nothing runs here |
| 2 | Design | `ui-designer` | `docs/design/specs/<subtask>.md`, or a skip reason |
| 3 | Tests red | `test-writer` | failing tests + why each fails |
| 4 | Build | `implementer` / `supabase-migration-engineer` / `refactoring-specialist` | red tests green, gates green |
| 5 | Review | `code-reviewer` + `security-auditor` when triggered | no HIGH or MEDIUM, or the cap |
| 6 | Test | `verifier` | gate table, acceptance evidence, red-proof |
| 7 | Document | `technical-writer`, then `code-reviewer` docs-only | ADR 0015 doc list updated |
| 8 | Publish | session | Blueprint closed out, draft PR, report |

### Fast lane

A subtask whose diff touches **only** `tests/` and `docs/` (no `src/`, `supabase/`, `content/` or config) runs a
shorter path ([DL-0022](decision-log.md)):

1. `test-writer` or `technical-writer` writes the change.
2. `code-reviewer` makes one pass. HIGH or MEDIUM findings are fixed once, then it re-checks.
3. CI is the gate, so there is no designer and no verifier. Then publish.

If a new test fails against `main`, that test has found a bug, and the change leaves the fast lane: run the full
pipeline for the fix. If the run turns out to need production code, it also leaves the fast lane.

---

## Stage 0 — Load and resolve

1. **Read the Blueprint** in full: problem statement, chosen approach, rejected alternatives (traps), unresolved
   risks. A micro-blueprint is read the same way; it has one subtask.
2. **Resolve the subtask.** It names its branch and base.

   **Stop and report if:** the named subtask does not exist; its base is another subtask not yet `merged`; or
   several are `not started` and none is named.

   **Cut the branch** from the base it names. Every later stage works on that branch and that subtask only.
3. **Read `AGENTS.md`** and [specialist-team.md](specialist-team.md).
4. **Read the Blueprint's Context for Agents documents.**
5. **Resolve the agents.** Use the subtask's `Agent:` field for the build lead; resolve the rest from
   `Required skills` and the fixed steps:

   | Required skill or step | Agent | Model | Stage |
   |---|---|---|---|
   | UI change (subtask has a **Design spec** field other than `none`) | `ui-designer` | opus | 2 |
   | Test Generation (every code subtask) | `test-writer` | sonnet | 3 |
   | Database & RLS | `supabase-migration-engineer` | opus | 4 |
   | Implementation | `implementer` | sonnet | 4 |
   | Refactoring | `refactoring-specialist` | opus | 4 |
   | Content: research | `content-researcher` | sonnet | C1 |
   | Content | `content-author` | sonnet | C2 |
   | Content: validate | `content-reviewer` | opus | C3 |
   | Code Review | `code-reviewer` | sonnet | 5, 7 |
   | Security Review | `security-auditor` | opus | 5 |
   | Verification (always) | `verifier` | sonnet | 6 |
   | Documentation (**Docs to update** not `none`) | `technical-writer` | sonnet | 7 |
   | Architecture | `architect` | opus | 1, or when a build agent stops on a design question |

   At Stage 4, schema before application code: `supabase-migration-engineer`, then `implementer`.

   A subtask whose **Required skills** is Content routes to the [content pipeline](#content-subtasks):
   research → `content-author` → `content-reviewer` → owner field test, instead of Stages 2–7.
6. **Resolve skill paths** for every agent: its own **Load first** plus the subtask's `Required skills`, as
   `.agents/skills/<name>/SKILL.md`. A missing file stops that stage.

**Stop and report if** a subtask has neither `Agent:` nor `Required skills`, lacks a **Design spec** or **Docs to
update** field, or names an agent that does not exist in `.claude/agents/`. That is a Blueprint defect: say which
subtask and field, and do not guess.

---

## Stage 1 — Think

Nothing is dispatched. Confirm the owner approved this (micro-)Blueprint and that Step 1's outputs are in it:
the chosen approach, placement per ADR 0014, and the **Decision record** field. If a build agent later stops on a
design question, dispatch `architect` with the question and record it as a Stage 1 row.

---

## Stage 2 — Design

Dispatch `ui-designer` with the subtask, its **Design spec** field, the mockups it names, and the resolved
`ui-implementation` path. It writes `docs/design/specs/<subtask-id>-<slug>.md` or returns `Skipped: <reason>` for a
subtask with no user-visible change. Record either in the run record.

The spec is part of the contract from here on: tests query its **Test hooks**, the build implements every state
it lists, and review checks conformance.

---

## Stage 3 — Tests red

Dispatch `test-writer` in **red-first** mode with the subtask, the design spec, and the resolved `rls-testing` /
`e2e-verification` paths where they apply (`e2e-verification` only in a PRD's E2E subtask, ADR 0022). It writes the tests before any implementation, runs them, and returns
the red evidence table: each test, the command, why it fails, and what will turn it green.

**Check before moving on:** every acceptance criterion maps to at least one red test (or is a manual check the
verifier will evidence), and each failure is the behaviour missing, not a broken import or fixture.

Refactoring subtasks get characterisation tests instead, green on the current code. Content subtasks do not run
this stage; see [Content subtasks](#content-subtasks).

---

## Stage 4 — Build

Dispatch the build agents with the red evidence. They start by reproducing the failures, then write the smallest
change that turns them green.

**The dispatch prompt carries, in full:**

- the subtask: What, Verify, acceptance criteria, testing requirements, security considerations
- the design spec path and the red evidence table
- the resolved skill paths (`.agents/skills/<name>/SKILL.md`), not skill names
- the Blueprint's key patterns, key files, and the precedent the subtask names
- the constraint that it self-verifies before reporting

**The agent self-verifies** before returning:

```bash
./run checks                 # typecheck + lint + content check + unit tests
./run test <path>            # scoped unit tests while iterating
./run test:db                # when the subtask touches a table, policy or function
./run test:e2e               # only in a PRD's E2E subtask (ADR 0022)
```

> **This relaxes `AGENTS.md`'s "ask before running commands" and "ask before running tests" for a scoped case.**
> The commands above run against the local stack only. Everything else still needs asking: dependency changes,
> `./run db:reset` unless the subtask's `Verify` names it, anything against a hosted service.
>
> The reason is structural: an agent that cannot verify its own work reports completion it never checked, and
> the owner becomes the serial verifier for every agent. If the owner declines this grant, the protocol still
> runs — agents report each gate as **not run** and the owner runs them by hand.

The same grant covers `test-writer` at Stage 3 and `verifier` at Stage 6.

`./run test:db` and `./run test:e2e` need the local Supabase stack. If it is not running, report the gate as
**not run** and say so; do not start, reset or reconfigure the stack to get around it unless the subtask's
`Verify` names that command.

**Collect from each agent:** files changed, red-to-green evidence, gate results, and any decision it made that
the Blueprint did not cover.

**If a gate is still red** after the agent's own fix attempt, stop and report. Do not review a broken tree.

**A green typecheck is not sufficient.** It cannot see a policy that allows too much, a mock returning `null`, or
an RLS test that signs in as the wrong user. A subtask whose tests did not run is not verified.

---

## Stage 5 — Review the complete diff

Once **every part** of the subtask is built — schema, implementation and tests together — review the whole
thing. Integration defects only appear once the parts meet.

Dispatch both in the same turn:

| Agent | When |
|---|---|
| `code-reviewer` | always |
| `security-auditor` | when the diff touches a migration, RLS policy, server action, route handler, `src/proxy.ts`, auth, env vars, signed URLs or R2, uploads or EXIF, rendering of user-supplied text, or any outbound request |

Give each the **complete current diff** (`git diff $(git merge-base main HEAD)..HEAD` plus the working tree), the
Blueprint, the design spec and the red evidence table. Both check **test-first evidence** (every behaviour has a
red test that failed for its stated reason; no red test was edited to pass) and **design-spec conformance**.

`code-reviewer` loads `.agents/skills/code-reviewer/SKILL.md`. `security-auditor` loads
`.agents/skills/secure-coding/SKILL.md`. A security review that names a vulnerability class without having loaded
that skill is not complete.

### Classify

Sort every finding into **HIGH**, **MEDIUM** or **LOW**:

- **HIGH** — concrete risk to users or data: a privacy leak, an auth bypass, data loss, a secret exposed, a
  failing gate.
- **MEDIUM** — a meaningful gap: a missing negative test, a missing RLS test, missing red-first evidence, an
  untested branch, a design-spec deviation, a contract that differs from the Blueprint.
- **LOW** — everything else.

Routing:

- **HIGH / MEDIUM** → rework, if `round < 2`
- **LOW** → do not rework, but never drop silently. Record it in the PR description's out-of-scope list or ask the
  owner fix-now versus follow-up.
- Nothing HIGH or MEDIUM → commit the subtask on its branch (the tree must be clean for Stage 6), then Stage 6
- `round == 2` with HIGH or MEDIUM open → stop and bring them to the owner

Grade against the contract, not the old behaviour. "Pre-existing" is not a reason to lower a severity. An
untested branch added by a rework is MEDIUM.

A reviewer asked to look hard always finds something. Acting on LOW findings is what makes the loop spin instead
of terminate.

### Rework

1. **Group findings** by the agent whose files they touch. A missing test goes to `test-writer`, which writes it
   red-first; the build agent then turns it green.
   **Tests-in-rework:** any new branch, path or helper the fix adds gets its own red-first test from
   `test-writer` *before* the fix lands, in the same round. A rework that adds untested code is incomplete; this is
   what kept spending the next round on "missing test for the rework" (L4–L7).
2. **Dispatch each group back to that agent** with the finding, the reviewer's reasoning, and file and line.
3. **Re-run the gates.**
4. **Record the revision in the Blueprint immediately** — a line in its Execution Record with the round, finding,
   agent and file. Do this before re-review: if the session dies mid-loop, it is the only trace.
5. `round++`, then **repeat both reviews** on the *complete updated diff*, not just the patch.

**A rework that changes scope changes the Blueprint too.** Amend the subtask's **What** so the Blueprint still
describes what shipped.

**Cap: 3 rework rounds per subtask** for code subtasks, shared with Stage 6 ([DL-0021](decision-log.md)). If HIGH or
MEDIUM findings survive round 3, stop and bring them to the owner. Content subtasks keep 2 rounds.

---

## Stage 6 — Test

Dispatch `verifier` with the subtask, the design spec, the red evidence table and the resolved
`e2e-verification` path, on a **clean, committed** tree. It runs the gates the subtask needs, checks every
acceptance criterion against evidence, red-proves the new tests, and for UI checks 390 px, 1440 px and the
keyboard path (axe runs in the PRD's E2E subtask, ADR 0022). It never fixes anything.

- **Tick the Blueprint from its evidence table.** Change `- [ ]` to `- [x]` only for criteria it marks `met`. A
  tick means *"the verifier saw the output that proves this"*, never *"the subtask finished"*. Leave `not met`
  and `not evidenced` criteria unticked and say why in the Execution Record.
- **Findings** go back through [Rework](#rework) as a new round, then Stage 5 and Stage 6 repeat.
- A `self` verification is recorded as `self`; its ticks carry that mark.

---

## Stage 7 — Document

Dispatch `technical-writer` with the complete diff, the subtask's **Docs to update** field and the facts the
build agents reported. It walks the ADR 0015 doc list (spec and PRD, `docs/engineering/*`, context READMEs, root
README, docs map, decision record) and updates what the change made wrong.

Then dispatch `code-reviewer` on the documentation diff alone, checklist §9 only: a doc that contradicts the code
is HIGH, a missing update is MEDIUM. Findings go back to `technical-writer`; this loop shares the round cap.

Skip only when **Docs to update** is `none — <reason>` and the technical writer, given the diff, confirms nothing
in the ADR 0015 list changed. Record the skip.

---

## Content subtasks

A subtask under `content/` replaces Stages 2–7 with the
[content pipeline](specialist-team.md#content-pipeline). Stage 0 and Stage 8 run as usual.

| Stage | Step | Agent | Output |
|---|---|---|---|
| C1 | Research, per lesson | `content-researcher` | `docs/research/lessons/<course-slug>/<lesson-slug>.md` |
| C2 | Write | `content-author` | content files from the brief's facts only; `./run checks` green |
| C3 | Validate | `content-reviewer` | findings table; independent of the author's report |
| — | Field test | owner, after the draft PR | at least one drill shot before merge (PRD 03) |

- **C1** dispatches one `content-researcher` per lesson, in parallel; the resolved `lesson-research` path goes in
  each prompt. The brief is committed with the content.
- **C2** gets the subtask, the briefs and the resolved `content-authoring` path. A lesson without a brief stops
  C2 for that lesson.
- **C3** gets the complete diff and the briefs only, with the resolved `content-review` path. HIGH and MEDIUM go
  back to C2 (a missing fact to C1 first), at most 2 rounds shared across the run; C3 then repeats on the complete
  diff. A fact that cannot be sourced is removed. LOW is recorded, not reworked.
- The [Stage 4](#stage-4--build) verification grant covers `./run checks` for `content-author` and
  `content-reviewer`. `content-researcher` reads the public web only: no sign-in, terms or downloads.
- The run never ticks the "owner field-tested" criterion. The report names the drill waiting for it.

---

## Stage 8 — Consolidate, publish, report

**Before opening the PR**, close out the Blueprint:

1. **Confirm the acceptance ticks** match the verifier's final evidence table.
2. **Write the Execution Record** (section 6 of [task-blueprint-template.md](task-blueprint-template.md)).
   Blueprints created after 2026-10-16 keep it in its own file:
   `docs/planning/records/<blueprint-stem>/<subtask-id>.md`. The Blueprint's section 6 only links it and holds
   one status line per subtask. Older Blueprints keep their records inline ([DL-0022](decision-log.md)).
3. **Mark this subtask** `in review` and record its PR link.
4. **Update Status**, and resolve every open question the run answered.
5. **Move the file** `upcoming/` → `current/` (work started) → `completed/` (every subtask merged — not when the
   first PR opens).
6. **Record decisions** the run made that the Blueprint did not cover, where its **Decision record** field says
   ([decision-log.md](decision-log.md) or a new ADR). If the field says `none` and you made such a choice, say so
   in the Execution Record.

**An unmodified Blueprint after a run is a defect**, the same way an all-`self` run record is.

**Phase end.** When this subtask is the last of its phase, say so in the report; once it merges, the owner
dispatches `technical-writer` for the phase-end docs sweep.

### PRD close (orchestrator)

A PRD is **done** only after all of these, in this order ([DL-0022](decision-log.md)):

1. **E2E subtask merged.** This is the PRD's closing subtask (ADR 0022).
2. **Decisions digest.** One line per ADR or decision-log entry added during the PRD, saying what was decided and
   why, sent to the owner. Decisions made under a delegation grant are flagged, so the owner can object while
   reversing them is still cheap.
3. **PRD demo.** The owner walks the Blueprint's *Learner journey* on their phone in production. Each finding
   becomes a follow-up subtask or an explicit "won't do". The PRD is not done while a demo finding is unanswered.
4. **Folder hygiene.** The Blueprint moves to `completed/`, and the PRD's checkboxes match the evidence.
5. **Friend-facing note.** Add a "What's new" entry for friends. Before the first friend is invited, a one-page
   "How Photo Academy works" guide must exist.

### Publish the subtask

Commit the code **and the Blueprint's updates** in Conventional Commit form. They belong together; a Blueprint
left uncommitted is invisible to the next run.

Push the subtask's branch and open a **draft** PR against its base with `gh pr create --draft` (add `--label e2e`
for a PRD's E2E subtask, so CI runs the suite), using the report
below as the body.

> **This is the second place the methodology relaxes a repo rule.** `AGENTS.md` forbids `git add`, `git commit`
> and `git push` without permission; invoking this protocol grants them, scoped to this subtask's own branch.
> Nothing on the [no-go list](#no-go-list) is granted.
>
> A draft PR is the weakest outward action that still carries the evidence. The owner decides when it becomes
> ready and squash-merges it. If the owner declines this grant, the run stops at an uncommitted working tree and
> reports the commit message and PR body it would have used.

**Do not open a PR for a subtask whose base has not merged.**

**Then name the next subtask** still `not started` and how to build it, or say every subtask is done.

---

## The report

```markdown
## [Blueprint name] — subtask [N.N] — Execution Complete

**Run record**

| Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|
| 2 Design | ui-designer | ui-designer | `.agents/skills/ui-implementation/SKILL.md` | 1 | `docs/design/specs/…` |
| 3 Tests red | test-writer | … | `.agents/skills/rls-testing/SKILL.md` | 1 | 6 red, reasons recorded |
| 4 Schema | supabase-migration-engineer | … | `.agents/skills/supabase-migrations/SKILL.md`, … | 1 | … |
| 4 Build | implementer | … | `.agents/skills/nextjs-supabase-patterns/SKILL.md`, … | 1 | 6/6 green |
| 5 Review | code-reviewer | … | `.agents/skills/code-reviewer/SKILL.md` | 1 | 2 MEDIUM |
| 5 Security | security-auditor | … | `.agents/skills/secure-coding/SKILL.md` | 1 | none |
| 5 Rework | implementer | … | … | 2 | … |
| 5 Re-review | code-reviewer + security-auditor | … | … | 2 | clean |
| 6 Test | verifier | … | `.agents/skills/e2e-verification/SKILL.md` | 2 | 5/5 criteria met |
| 7 Document | technical-writer | … | `.agents/skills/writing-lint-clean-markdown/SKILL.md` | 2 | 2 docs updated |
| 7 Docs review | code-reviewer | … | … | 2 | clean |

Record `self` wherever the session did the work, with the reason. Never describe a `self` row as independent
review or verification. Skipped stages get a row with the reason.

**What was built:** [2–3 sentences]

**Files changed:** [list]

**Quality gates** — passed / failed / not run (with reason). Never report a gate you did not run as passed.

- `./run checks`: …
- `./run test:db`: … ([N] passed, [M] failed)
- `./run test:e2e`: …
- Verifier (acceptance evidence, red-proof, 390 px, 1440 px, keyboard, axe): …

**Findings and rework:** [HIGH/MEDIUM found, what changed, which round]

**Open LOW findings:** [recorded, not acted on]

**Unresolved:** [surviving HIGH/MEDIUM and why the loop stopped — or "none"]

**Decisions made during execution:** [not in the Blueprint, with rationale and where recorded — or "none"]
```

Reports are summaries, not transcripts. Check the diff, not the claim.

### Reading the run record

| What it shows | What it means |
|---|---|
| `self` on most rows | Dispatch failed or was skipped — the run is unverified however good the code looks |
| A substituted agent | The named agent does not exist; fix the roster, not the run |
| Empty "skills applied" | The agent got skill names instead of resolved `SKILL.md` paths |
| A gate marked not run | Tooling problem upstream of the agent (stack down, Docker) — fix that before judging output |
| Round 2 reached | Normal. Round 2 *not converging* is the signal worth acting on |

When two reviewers rate a finding differently, the argument each makes is the evidence. An implementer stopping
to ask is usually **a defect in the Blueprint** — track which field was missing.

---

## Implementation rules (passed to every agent)

1. **Minimal, focused changes.** Every changed line traces to the subtask. No opportunistic cleanup — flag it.
2. **Follow existing patterns.** Pattern consistency beats local optimality.
3. **Never hand-edit generated files** (Supabase types, lockfiles) **or applied migrations.** If the Blueprint
   requires it, the Blueprint is wrong — report back.
4. **Respect bounded contexts** (ADR 0014): `domain/` stays pure, queries live in `server/`, routes stay thin,
   no reaching into another context's internals.
5. **Test first.** Build starts from the red tests Stage 3 handed over; never edit a red test to make it pass.
   Every new or changed table has an RLS test. Positive, negative and edge cases.
6. **Use the glossary's words** in code, schema, UI and docs.
7. **Commit at logical boundaries**, Conventional Commits, `./run checks` passing after each.

## Security check

If the change touches untrusted input, load `.agents/skills/secure-coding/SKILL.md`, then verify:

- [ ] Input Zod-validated at the boundary (form, server action, route handler, env, frontmatter)
- [ ] User identity taken from `supabase.auth.getUser()` (or verified claims) on the server, never from input
- [ ] Data read and written through the user-scoped Supabase client so RLS applies
- [ ] RLS enabled with a policy per allowed operation on every touched table, and an RLS test proving the
      negative case
- [ ] No service-role key or server module reachable from client code
- [ ] Signed URLs issued only after an RLS-respecting read, short TTL, server-generated object keys
- [ ] No GPS or non-whitelisted EXIF stored
- [ ] No secrets or tokens in responses, logs or errors
- [ ] User-supplied text rendered as text, never as HTML

---

## Stop and report

Stop immediately — do not work around it — if:

- The Blueprint conflicts with what the code actually does
- A dependency is missing that the Blueprint did not anticipate
- The change would need anything on the [no-go list](#no-go-list)
- The change needs a generated file or an applied migration edited by hand
- Scope is materially larger than the Blueprint estimated
- A privacy or security concern appears that the Blueprint does not cover
- Tests reveal unexpected behaviour in existing code
- The local stack is needed and unavailable, and the Blueprint did not pre-approve starting or resetting it
- HIGH or MEDIUM findings survive the rework cap
- Product intent is needed to tell a defect from intended behaviour

**Bias toward stopping over guessing.** A wrong implementation costs more than a round-trip.

## Common failure modes

1. **Doing the work instead of dispatching.** The run record exists to expose it.
2. **Decomposing by layer.** "Add the table", then "add the query" — each unreviewable alone.
3. **Building more than one subtask in a run.**
4. **Re-reviewing the patch instead of the whole diff** after rework.
5. **Reporting an un-run gate as passed.**
6. **Acting on LOW findings.** That is how the loop stops terminating.
7. **Passing skill names instead of resolved `SKILL.md` paths.**
8. **RLS tests through the service-role client.** They bypass RLS and pass whatever the policy says.
9. **Testing only the happy path.** Every positive case needs a negative one.
10. **Writing tests after the build.** A test written to pass existing code cannot prove it would catch the bug.
    Stage 3 runs before Stage 4 for that reason.
11. **Ticking criteria from the build agent's claim.** Ticks come from the verifier's evidence table only.
12. **Skipping the design spec for a "small" UI change.** Small UI changes are where empty, error and offline
    states get forgotten.
