# 0007 — Lessons and gear tips as Markdown in the repo

- Status: Accepted · Date: 2026-10-15

## Options
1. **Markdown files in the repo**, compiled at build.
2. In-app CMS editor.
3. AI-generated lessons on demand at runtime.

## Decision
Option 1. Courses, lessons, assignments, gear tips and built-in decks live in `content/`. Frontmatter is schema-validated at build; broken references fail the build. Lessons and assignments are referenced from the DB by slug.

## Consequences
- + Versioned, reviewable in PRs, no admin UI to build, no runtime AI cost.
- − Editing needs a commit; non-developers can't author (revisit with a CMS ADR if that changes).
- All text is original. Openly licensed sources (Wikibooks CC BY-SA, MIT OCW CC BY-NC-SA) are not adapted without a licensing review. Not a legal sign-off.
