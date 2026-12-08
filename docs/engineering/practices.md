# Engineering practices

Agreed 2026-10-15, before any code. Humans and AI agents follow the same rules; `AGENTS.md` links here.

## Design

1\. **DDD-light.** Four bounded contexts, code organised by context (ADR 0014):
`identity` (accounts, profiles, themes) · `learning` (curriculum, progress) · `shots` (upload, storage, walls) · `challenges` (decks, spins, boards).
Domain logic is plain TypeScript with no Next.js or Supabase imports.

2\. **Ubiquitous language.** Terms in [glossary.md](glossary.md) are used identically in code, DB, UI and docs.

## Quality

3\. **TDD.** Red → green → refactor. Domain logic fully unit-tested. Every new table ships with an RLS test (ADR 0022).

4\. **Types at every boundary.** TypeScript `strict`; generated Supabase types; Zod validates forms, API input, env vars and content frontmatter.

5\. **Definition of Done.**

- [ ] Tests written first and passing (`./run checks`, `./run test:db`)
- [ ] RLS test for any new/changed table
- [ ] Works at phone and laptop widths
- [ ] Accessible (keyboard, labels, contrast; axe clean in the PRD's E2E subtask, ADR 0022)
- [ ] Docs updated in the same PR (ADR 0015): spec/PRD, engineering docs, context README, root README, docs map
- [ ] CI green

## Safety

6\. **RLS gate in CI:** `./run db:rls-check` fails the build if any `public` table has RLS disabled (live since
4.8; [local-development.md → CI](local-development.md#ci)).

7\. **Secrets & dependencies:** gitleaks in CI; Dependabot weekly (both live since 4.8).

8\. **Accessibility:** WCAG 2.2 AA target; axe checks in Playwright when a PRD completes (ADR 0022); keyboard
and widths checked by hand in between.

## Workflow

9\. **Git:** short-lived branches, Conventional Commits, squash-merge PRs, CI green before merge. Pre-commit (lefthook): lint + format on staged files.

10\. **AI methodology:** thinking-phase → Task Blueprint (at least a micro-blueprint for every code change) → autonomous-execution, interactive only (ADR 0013). Each subtask runs the pipeline in [specialist-team.md](../ai-methodology/specialist-team.md): think → design → tests red → build → review → verify → document. Docs in `docs/ai-methodology/`.

## Deliberately not now

Feature flags · error tracker (Sentry) · repository class per table / full DDD layering. Revisit with an ADR when a real need appears.
