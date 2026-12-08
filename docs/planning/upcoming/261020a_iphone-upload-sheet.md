# iPhone upload sheet collapse — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-20
> **Status:** In Progress
> **PRD:** [PRD 02](../../prd/02-learn.md), upload sheet

## 1. Problem statement

The supplied six-second iPhone recording shows the Board page becoming dimmed while only a rounded strip
of a modal sheet appears at the bottom. The upload controls are inaccessible. The recording is evidence
of the visual failure, not a runtime reproduction against this checkout.

The leading hypothesis is collapsed intrinsic height: the upload dialog has automatic height capped by
`max-height`, a column flex layout, and one scrollable child with `flex: 1` and `min-height: 0`.
Its padding can remain visible while the content area collapses. The invite sheet copies this pattern;
that is a potential sibling defect, not an observed failure in the recording.

### Constraints and prior art

- Preserve content-sized height, phone bottom anchoring, laptop centring and internal scrolling from
  [L5 design spec](../../design/specs/L5-upload-sheet.md).
- Preserve native dialog modality, focus, closing and URL state.
- Shots owns the upload UI. Challenges owns the invite sheet; do not import its private CSS across contexts.
- No schema, RLS, signed URL, upload queue, authentication or hosted-service changes.
- [MDN flex reference](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/flex)
  documents the zero percentage basis of `flex: 1` and the content basis of `flex: auto`.

### Evidence and unknowns

- `src/domains/shots/ui/upload-sheet.module.css`: `.sheet`, `.sheet[open]`, `.body`.
- `src/domains/shots/ui/UploadSheet.tsx`: `showModal()` and unconditional header/compose markup.
- `src/domains/challenges/ui/boards.module.css`: `.sheetBody` repeats the same sizing.
- `playwright.config.ts`: phone and laptop projects set viewports, without selecting WebKit.
- `tests/e2e/shots.spec.ts`: visibility and direct file assignment do not establish usable sheet geometry.
- Exact iOS version, deployed revision and affected dialog/body bounds remain unknown. The isolated desktop
  Safari fixture did not reproduce the collapse at desktop or phone-sized viewports. Record that limit;
  actual iPhone confirmation remains necessary before calling the reported defect resolved.
- No tests or app processes were run during diagnosis. No production service was accessed.

## 2. Decision summary

**Chosen approach:** use an explicit content-based flex basis on the upload body, preserving its
shrinkability and internal scroll. The owner approved the local repair; fixture geometry is recorded
separately from confirmation of the affected iPhone.

**Rationale:** `flex: 1 1 auto` removes the zero basis without imposing a fixed-height sheet or changing
dialog semantics. It is a candidate repair, not a verified solution.

**Alternatives:**

- Give the dialog an explicit viewport height: simple, but changes the approved content-sized design.
- Make the dialog itself scroll instead of using a flex body: viable fallback if the content-basis repair
  fails, with more scrolling and focus behaviour to verify.

**Reversibility:** Easy; local CSS and coverage, without stored-data changes.

**Human discussion required before implementation:** No architectural decision; normal Blueprint approval
still applies. Stop and reconsider if evidence implicates focus, keyboard viewport or navigation instead.

**Decision record:** none; this restores the existing layout contract.

**Unresolved risk:** desktop WebKit may not reproduce the affected iOS build. Require an actual iPhone check
before claiming the recording's defect fixed. Report the invite-sheet risk separately unless the same
collapse is demonstrated and its repair is approved within this subtask.

## 3. Learner journey

1. On a phone, open a Board and tap the first empty Shot frame or camera control.
2. The sheet reveals its title, Close control, Choose photos and selected Board destination.
3. Choose photos; longer content scrolls inside the sheet and Post remains reachable.
4. Close or navigate back; the Board is usable again. Reopening works.
5. On laptop, the same flow uses the existing centred, content-sized dialog.

All steps belong to subtask 4.1; photo transfer and hosted upload changes are outside scope.

## 3a. Context for agents

Read [AGENTS.md](../../../AGENTS.md), [architecture](../../engineering/architecture.md),
[practices](../../engineering/practices.md), [glossary](../../engineering/glossary.md),
[visual direction](../../design/visual-direction.md), [L5 spec](../../design/specs/L5-upload-sheet.md)
and its linked [mockup](../../design/mockups/02-wall-lightbox-upload.html).

Relevant coverage: `tests/unit/shots/board-sheet-ui.test.ts`, `tests/e2e/shots.spec.ts`.
Static markup tests cannot establish browser layout.

## 4. Subtasks

### 4.1 Restore usable content-sized upload sheet on iPhone

**What:** repair `src/domains/shots/ui/upload-sheet.module.css` with explicit content-based flex sizing,
recording local comparison results and the still-unconfirmed affected-device behaviour.
Keep `UploadSheet.tsx` unchanged unless evidence requires a focused change.

**Verify:** `./run checks`, `./run docs:check`, plus manual layout checks in iPhone Safari/PWA and desktop.
Run commands only after permission or the approved autonomous-execution grant applies.

**Required skills:** Design, Implementation, Test Generation, Code Review, Verification, Documentation.

**Agent:** implementer, after ui-designer and test-writer; code-reviewer and verifier follow.

**Branch / Base:** `fix/iphone-upload-sheet` / `main`.

**Status:** implementation checked locally; publication authorized, iPhone confirmation pending.

**Design spec:** create `docs/design/specs/U1-iphone-upload-sheet.md`, preserving L5's approved layout.

**Docs to update (ADR 0015):** L5 spec for the sizing invariant; shots context README for verification limits.
No architecture, data-model, command or setup changes expected. Update the docs map if a new owning doc is added.

**Acceptance criteria:**

- [ ] Empty sheet exposes heading, Close, Choose photos and destination on the affected iPhone.
- [ ] Content height exceeds padding alone; controls have usable bounds within the viewport.
- [ ] Long content remains within the viewport cap and scrolls to Post and queued rows.
- [ ] Phone 390 px, tablet 768 px and laptop 1440 px retain L5 geometry and safe-area padding.
- [ ] Focus, keyboard navigation, Escape, backdrop dismissal, Back and reopen continue working.
- [ ] Reduced motion does not leave the sheet translated offscreen.
- [ ] Permissioned checks pass; actual iPhone confirmation is recorded separately from desktop results.

**Testing requirements:** write the regression evidence before the repair. The positive case is usable
empty-sheet content; the negative cases are a padding-only collapsed sheet and clipped overflowing content.
The supplied recording is visual red evidence; the local Safari fixture did not reproduce that failure.
Do not substitute source-text assertions for layout evidence or claim a local red-to-green result.
Unit tests retain existing trigger/destination
contracts. No RLS test is needed because no table or access rule changes. Per ADR 0022, do not add or run
E2E outside the permitted PRD E2E subtask; carry browser-engine and geometry coverage into that work.

**Security considerations:** no new untrusted input or trust boundary; preserve modal inertness and existing
user-scoped upload behaviour. Do not access hosted services for reproduction without permission.

## 5. Execution plan

One subtask, one PR. Expected production change is a few CSS lines; no dependency installation is needed.
Architect consultation skipped: this is an existing layout defect with no architectural choice.
The thinking-phase skill's read-only Explore delegation was used for an independent CSS and coverage trace;
the primary agent inspected the recording and documentation. The owner subsequently requested the fix
and explicitly approved `./run checks` and `./run docs:check`. The owner subsequently authorized pushing
the fix and merging its PR after CI passes.

## 6. Execution record

[Subtask 4.1 record](../records/261020a_iphone-upload-sheet/4.1.md): local CSS repair and isolated Safari
fixture checks recorded. After the owner authorized starting Docker, `./run checks` and `./run docs:check`
passed. Actual iPhone confirmation remains pending; passing gates do not establish the affected-device cure.
