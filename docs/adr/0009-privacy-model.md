# 0009 — Private by default; board members see board shots

- Status: Accepted · Date: 2026-10-15

## Decision
A shot is readable if: the viewer owns it, OR it is shared and not hidden by a report, OR it is linked to a board the viewer is a member of. New shots are private unless the user turned on "share by default". Sharing is a one-tap toggle at upload and on every thumbnail. A report hides a shared shot from Everyone until an admin reviews it.

## Consequences
- + Nothing personal goes public by accident.
- + Joining a board is the consent to share with that group.
- − Everyone walls may stay sparse while few users share.
- Enforced only in RLS (ADR 0004) and covered by RLS tests (ADR 0012).
