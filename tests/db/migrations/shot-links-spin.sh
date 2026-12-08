#!/usr/bin/env bash
# Migration test for 20261017113435_shot_links_spin.sql (S5, G2): production shot_links holds rows, so this proves
# the migration keeps every existing row as it was.
#
# What it does, against the LOCAL stack only (no hosted service):
#   1. Resets the local DB to the pre-S5 schema (20261017062634_shots_sharing).
#   2. Seeds real assignment links through the pre-S5 create_shot, called as each user: a shot at the 10-link cap,
#      Techniques set (5 Techniques of the longest allowed slug), the longest allowed assignment_slug, and a second
#      user with a link to the same assignment.
#   3. Snapshots every shot_links row and the wall and link reads of both users.
#   4. Applies S5 with `supabase migration up` (its self-check runs inside it).
#   5. Asserts that the rows are byte-identical with spin_id null, the walls and reads are unchanged, an old-payload
#      create_shot retry at the cap is a no-op, and an 11th link still fails with 53400.
#
# Run from the repo root, with the local stack up (`./run up`):
#   bash tests/db/migrations/shot-links-spin.sh
# It wipes local data, like `./run db:reset` (ask first), and leaves the DB fully migrated. Afterwards run
# `./run db:reset` to drop the seeded users before `./run test:db`.
# Not under vitest: tests/db/**/*.test.ts run against the current schema, and this needs the pre-S5 one.
set -euo pipefail
cd "$(dirname "$0")/../../.."

PRE_S5=20261017062634
SUPABASE_VERSION="$(sed -n 's/^SUPABASE_VERSION=//p' run)"
sb() { npx --yes "supabase@${SUPABASE_VERSION}" "$@"; }
# postgres owns the tables, so it bypasses RLS: it is used only to arrange data and take snapshots.
psql_() {
  docker exec -i supabase_db_photo-academy \
    psql -U postgres -d postgres -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -qtAX "$@"
}
# Runs SQL as a signed-in user: role authenticated with auth.uid() = $1, so RLS and the grants apply.
as_user() {
  psql_ <<SQL
begin;
select set_config('request.jwt.claims', '{"sub":"$1","role":"authenticated"}', true) \\g /dev/null
set local role authenticated;
$2
commit;
SQL
}

A=00000000-0000-4000-8000-00000000000a
B=00000000-0000-4000-8000-00000000000b
CAPPED=00000000-0000-4000-8000-0000000000a1 # A's shot at the 10-link cap
TECHS=00000000-0000-4000-8000-0000000000a2  # A's shot with 5 long Techniques
OF_B=00000000-0000-4000-8000-0000000000b1   # B's shot on an assignment A also uses
LONG_SLUG="$(printf 'a%.0s' {1..49})/$(printf 'b%.0s' {1..50})" # 100 characters, the CHECK's maximum
LONG_TECH="$(printf 'c%.0s' {1..49})/$(printf 'd%.0s' {1..50})"
# The 10 links of the capped shot, in the pre-S5 p_links shape the queued items in users' browsers still send.
CAPPED_LINKS="[{\"assignment_slug\":\"$LONG_SLUG\",\"techniques\":[\"c/side-light\"]}$(for i in 1 2 3 4 5 6 7 8 9; do
  printf ',{"assignment_slug":"c/link-%s","techniques":[]}' "$i"; done)]"
TECH_LINKS="[{\"assignment_slug\":\"c/link-1\",\"techniques\":[\"$LONG_TECH\",\"c/t-2\",\"c/t-3\",\"c/t-4\",\"c/t-5\"]},
  {\"assignment_slug\":\"c/framing\"}]"
create_shot() { # user, shot id, p_links
  as_user "$1" "select public.create_shot('$2', 'camera', '2026-10-01T08:30:00Z', 1.8, '1/250', 200, 35,
    'Nikkor Z DX 16-50', false, '$3'::jsonb);" >/dev/null
}

# Scoped to the seeded shots: other sessions on the shared local stack may write rows meanwhile.
SEEDED="('$CAPPED', '$TECHS', '$OF_B')"
snapshot() {
  psql_ -c "select format('%s|%s|%s', shot_id, assignment_slug, techniques) from public.shot_links
            where shot_id in $SEEDED order by shot_id, assignment_slug"
}
# The assignment wall query of walls.ts (owner filter plus RLS), the RLS-only wall, and all links a user can read.
reads() {
  for u in "$A" "$B"; do
    for slug in c/link-1 "$LONG_SLUG"; do
      as_user "$u" "select 'wall', s.id from public.shots s join public.shot_links l on l.shot_id = s.id
        where s.owner_id = '$u' and l.assignment_slug = '$slug' order by s.created_at, s.id;
        select 'rls-wall', s.id from public.shots s join public.shot_links l on l.shot_id = s.id
        where l.assignment_slug = '$slug' order by s.created_at, s.id;"
    done
    as_user "$u" "select 'links', shot_id, assignment_slug, techniques from public.shot_links order by 2, 3;"
  done
}
fail() { echo "FAIL: $1" >&2; exit 1; }

echo "1/5 reset to the pre-S5 schema ($PRE_S5)"
# One retry: on the shared stack a reset right after another one sometimes fails with DbSetupError.
out="$(sb db reset --version "$PRE_S5" 2>&1)" || out="$(sb db reset --version "$PRE_S5" 2>&1)" \
  || fail "supabase db reset --version $PRE_S5: $out"

echo "2/5 seed assignment links through the pre-S5 create_shot"
psql_ <<SQL
insert into auth.users (id, instance_id, aud, role, email)
values ('$A', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 's5-a@example.test'),
       ('$B', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 's5-b@example.test');
insert into public.upload_grants (shot_id, user_id) values ('$CAPPED', '$A'), ('$TECHS', '$A'), ('$OF_B', '$B');
SQL
create_shot "$A" "$CAPPED" "$CAPPED_LINKS"
create_shot "$A" "$TECHS" "$TECH_LINKS"
create_shot "$B" "$OF_B" '[{"assignment_slug":"c/link-1","techniques":["c/side-light"]}]'
[ "$(psql_ -c "select count(*) from public.shot_links where shot_id = '$CAPPED'")" = 10 ] \
  || fail "seed: capped shot is not at 10"

echo "3/5 snapshot rows and reads"
rows_before="$(snapshot)"
reads_before="$(reads)"
[ "$(printf '%s\n' "$rows_before" | wc -l | tr -d ' ')" = 13 ] || fail "seed: expected 13 links"
# Not vacuous: A's wall shows the capped shot, and B's RLS-only wall shows B's shot but none of A's.
printf '%s\n' "$reads_before" | grep -q "^wall|$CAPPED$" || fail "seed: A's wall is empty"
[ "$(printf '%s\n' "$reads_before" | grep -c "^links|$OF_B|")" = 1 ] || fail "seed: B cannot read B's link"

echo "4/5 apply S5 (migration up)"
out="$(sb migration up --local 2>&1)" || fail "supabase migration up: $out"
psql_ -c "select 1 from supabase_migrations.schema_migrations where version = '20261017113435'" | grep -q 1 \
  || fail "S5 is not recorded as applied"

echo "5/5 assert"
[ "$(snapshot)" = "$rows_before" ] || fail "shot_links rows changed"
[ "$(psql_ -c "select count(*) from public.shot_links where shot_id in $SEEDED and spin_id is not null")" = 0 ] \
  || fail "a row gained a spin_id"
[ "$(reads)" = "$reads_before" ] || fail "walls or link reads changed"
# The old-payload retry of the capped shot: no error, no new row.
create_shot "$A" "$CAPPED" "$CAPPED_LINKS" || fail "old-payload create_shot retry at the cap errored"
[ "$(snapshot)" = "$rows_before" ] || fail "the old-payload retry changed shot_links"
# A new 11th link still hits the cap. psql exits non-zero on the raise; VERBOSITY=verbose puts the errcode in it.
out="$(create_shot "$A" "$CAPPED" '[{"assignment_slug":"c/link-10"}]' 2>&1 || true)"
printf '%s' "$out" | grep -q '53400: link limit exceeded' || fail "11th link did not hit the cap: $out"
[ "$(snapshot)" = "$rows_before" ] || fail "the rejected 11th link changed shot_links"

echo "PASS: 13 pre-S5 links byte-identical after S5; walls, reads, old-payload retry and cap unchanged"
