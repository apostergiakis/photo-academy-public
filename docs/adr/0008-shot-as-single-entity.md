# 0008 — One `Shot` entity; walls are filtered views

- Status: Accepted · Date: 2026-10-15

## Decision
Every upload is a `shot`. A `shot_links` row attaches it to an assignment, spin or board (and optional technique labels). Lesson walls, assignment walls, board walls and the personal archive are queries over shots, not separate stores.

## Consequences
- + One upload pipeline, one privacy rule, one archive.
- + A capstone shot can appear on several walls without duplication.
- − Wall queries join through `shot_links`; needs indexes on link targets.
