# 0013 — AI workflow: interactive only (no unattended path)

- Status: Accepted · Date: 2026-10-15

## Context
The AI methodology from the owner's agentic-workflows repo (thinking-phase → Task Blueprint → autonomous-execution) has an optional unattended path: GitHub issues picked up by Copilot/cloud agents, gated by an "auto-proceed bar" and an issue template.

## Decision
Port the methodology interactively only. The owner triggers `thinking-phase` and `autonomous-execution` in a session. Drop the auto-proceed bar logic and the specialist-agent issue template.

## Consequences
- + Less machinery for a one-person project; every Blueprint gets a human stop.
- − No background issue-to-PR automation. Add it later with a superseding ADR if wanted.
