# 0001 — Record architecture decisions

- Status: Accepted · Date: 2026-10-15

## Context
Photo Academy is designed before it is built. Decisions made in brainstorming (spec `docs/superpowers/specs/2026-10-15-photo-academy-design.md`) need a durable "why" that survives the spec being revised.

## Decision
Keep ADRs in `docs/adr/`, numbered, one decision each. Accepted ADRs are not edited; a change is a new ADR that supersedes the old one.

## Consequences
- Every structural change (stack, storage, privacy, auth) needs an ADR in the same PR.
- The spec links to ADRs instead of repeating rationale.
