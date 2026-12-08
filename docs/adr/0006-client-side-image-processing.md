# 0006 — Resize in the browser, store resized only, never store GPS

- Status: Accepted · Date: 2026-10-15

## Context
Originals (~3 MB) would use ~23 GB/year. Supabase image transforms are paid-only. EXIF GPS can reveal where users live.

## Decision
In the browser: read EXIF → resize to 1600 px WebP (~400 KB) + 400 px thumbnail → upload. Re-encoding strips all embedded metadata. Only a whitelist of EXIF fields (aperture, shutter, ISO, focal length, lens, taken_at) is saved to the database. GPS is never stored.

## Consequences
- + ~3.4 GB/year; no server CPU cost; privacy by construction.
- − Originals are not backed up by the app; users keep them on their device.
- − Processing quality depends on the browser's encoder.
