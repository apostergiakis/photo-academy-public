# Vendored tzdb

Time zone data the home zone feature is generated from. Nothing here is read at runtime.

## Source

- Release: tzdata 2026e (recorded in `VERSION`)
- Tarball: <https://data.iana.org/time-zones/releases/tzdata2026e.tar.gz>
- SHA-256 of the tarball: `b26882805f26aac59d5b222978e6580484b834ccdc98be89df2f05a6dc53a652`
- Licence: public domain (the tz database is dedicated to the public domain)

## Files taken

- `zone1970.tab`: the listed zones with their coordinates.
- `backward`: legacy names that link to a current zone.
- `VERSION`: the release's `version` file, saved under this name.

## Refresh

1. Download the new release tarball from IANA.
2. Verify its SHA-256 against the checksum IANA publishes, then update the release and checksum above.
3. Copy `zone1970.tab`, `backward` and `version` (saved as `VERSION`) into this folder.
4. Run the generator: `./run npm exec -- tsx scripts/generate-zones.ts`.
5. Commit the vendored files and the regenerated `src/domains/identity/data/zones.generated.json` together.

The drift test in `tests/unit/identity/zones.test.ts` fails when the committed JSON does not match the vendored files, so a refresh without step 4 cannot merge.
