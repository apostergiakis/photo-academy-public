# 0021 — Upload output is JPEG everywhere

- Status: Accepted · Date: 2026-10-16 · Supersedes the output format of ADR 0006 (WebP) and amends the limits in ADR 0020 (content type)

## Context

[ADR 0006](0006-client-side-image-processing.md) stores a 1600 px WebP and a 400 px thumbnail, re-encoded in the
browser. Spike G3 (owner, 2026-10-16) tested the encoder on the owner's iPhone: Safari's
`canvas.toBlob('image/webp', 0.8)` returned `image/png`, so Safari ignores the requested type. The owner's main
device is that iPhone.

## Options

1. Detect WebP support and fall back to JPEG where it is missing.
2. **JPEG for every device.**

## Decision

Option 2.

- Full image at most 1600 px on the long edge, thumbnail at most 400 px, both `image/jpeg`.
- The encoder tries quality 0.85, then 0.75, then 0.65, and keeps the first result that fits `MAX_FULL_BYTES` (2 MB)
  and `MAX_THUMB_BYTES` (200 KB). It checks `blob.type`; anything but `image/jpeg`, or a result still over the cap,
  is an encode failure and the Shot is not queued.
- `UPLOAD_CONTENT_TYPES = ['image/jpeg']` in `src/domains/shots/domain/limits.ts`. The sign route refuses any other
  content type, and the confirm HEAD check treats any other stored type as an invalid object. WebP is refused.

## Why

- The owner's main device would use the fallback path anyway, so option 1 makes the fallback the main path and keeps
  two encoders and two content types to test.
- One encoder path and one content type per sign item (each item carries one `contentType` for both objects).
- No migration. Production holds no Shots, the database stores no content type, and the keys
  `u/<owner_id>/<shot_id>/{full,thumb}` have no extension ([ADR 0020](0020-upload-and-storage-contract.md)).
- Re-encoding through a canvas writes no EXIF, so the privacy property of ADR 0006 holds: nothing but the EXIF
  whitelist reaches the database, and no metadata reaches R2.

## Consequences

- − JPEG files are about 25 to 30% larger than WebP at similar quality.
- Storage budget: roughly 0.5 MB per Shot (full about 0.3 to 0.6 MB, thumbnail about 30 to 50 KB), so the 10 GB R2
  free tier holds about 20,000 Shots. **Unmeasured; verification required**: measure on real Z30 and phone photos.
- Reverting to WebP later is a change to the constant and the encoder, and Shots already stored stay JPEG.
- The `./run r2:smoke` script still uses WebP bytes; it tests signing, not the encoder.

Rejected: detect-and-fall-back (option 1), for the reasons above.

Context: [shots README](../../src/domains/shots/README.md) · [design spec §6](../superpowers/specs/2026-10-15-photo-academy-design.md).
