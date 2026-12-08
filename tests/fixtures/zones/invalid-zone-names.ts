/**
 * Names that fail the zone pattern /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2}$/ or the 64-character cap.
 * Shared by the action test (tests/unit/identity/home-zone.test.ts) and the CHECK test (tests/db/home-zone-rls.test.ts)
 * so the two layers are proven to reject the same inputs. Keep every entry well within what Postgres accepts as text.
 */
export const INVALID_ZONE_NAMES: readonly string[] = [
  '',
  'Asia',
  '../etc/passwd',
  'Asia/Kolkata; drop table profiles',
  'Asia/Kolkata\n',
  ' Asia/Kolkata',
  'Asia/Kolkata ',
  'A/b/c/d',
  'Europe/' + 'x'.repeat(60),
  'Asia/Kolkata%00',
  'Asia//Kolkata',
  '/Asia/Kolkata',
  'Asia/Kolkata/',
  '1Asia/Kolkata',
  'Asia/Kol kata',
]
