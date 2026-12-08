# Shot fixtures

`gps.jpg` (1.4 KB, 64 x 48 px gradient) is a synthetic JPEG with a hand-built EXIF block: Make `NIKON CORPORATION`,
Model `Z 30`, `FNumber` 1.8, `ExposureTime` 1/250, `ISO` 200, `FocalLength` 35, `LensModel` `Nikkor Z DX 16-50`,
`DateTimeOriginal` `2026:10:01 08:30:00` with `OffsetTimeOriginal` `+02:00`, and a GPS block (48 deg 51 min N,
2 deg 21 min E, an arbitrary point, not a real person's location). Used by
`tests/unit/shots/client/read-exif.test.ts` to prove `readExif` never returns a location key (ADR 0006), and by the
L5 verifier to upload a GPS-bearing file in a browser.

Provenance: generated for L5 by a throwaway script (PNG built with `node:zlib`, converted to JPEG with macOS `sips`,
EXIF APP1 segment written byte by byte). No real photo, no real user data.
