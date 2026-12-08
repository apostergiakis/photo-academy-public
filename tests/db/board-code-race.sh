#!/usr/bin/env bash
# Race tests for join_board (B2, DL-0045; B5): a member the owner removes must not get back in with the code that the
# removal rotated, even when their join_board was already in flight; and a join in flight while start_swap commits
# must not add a member the swap did not pair.
#
# PostgREST cannot hold a transaction open, so this drives two (case B: three) psql sessions in the local Supabase DB
# container, the same way `./run db:rls-check` reaches it. Local stack only; it creates two throwaway auth.users rows
# and deletes them (cascade) at the end.
#
#   bash tests/db/board-code-race.sh      # exit 0 = green, 1 = a case failed
#
# Ordering is by sleeps with second-sized margins; each session impersonates a user the way PostgREST does
# (role authenticated + request.jwt.claims).
# ponytail: sleep-ordered, not lock-polled; widen GAP if a loaded machine ever flakes.
set -euo pipefail

DB=supabase_db_photo-academy
GAP=1
psql_() { docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qtAX "$@"; }
uuid() { uuidgen | tr '[:upper:]' '[:lower:]'; }
as_user() { printf "set local role authenticated; select set_config('request.jwt.claims', '{\"sub\":\"%s\",\"role\":\"authenticated\"}', true);\n" "$1"; }

OWNER=$(uuid) MEMBER=$(uuid) JOINER=$(uuid) fail=0
trap 'psql_ -c "delete from auth.users where id in ('"'$OWNER'"', '"'$MEMBER'"', '"'$JOINER'"');" >/dev/null' EXIT
psql_ -c "insert into auth.users (id, aud, role, email) values
  ('$OWNER', 'authenticated', 'authenticated', 'race-owner-$OWNER@example.test'),
  ('$MEMBER', 'authenticated', 'authenticated', 'race-member-$MEMBER@example.test'),
  ('$JOINER', 'authenticated', 'authenticated', 'race-joiner-$JOINER@example.test');" >/dev/null

# Arranges a fresh open board with the member joined (the trigger adds the owner); prints "board_id code".
# arrange swap: a Blind Swap board instead of a plain one.
arrange() {
  local tpl="'plain', 'separate', 'self'"
  [[ "${1:-}" == swap ]] && tpl="'blind_swap', 'separate', 'swap'"
  psql_ -F' ' <<SQL
with b as (
  insert into public.boards (owner_id, name, template, target_mode, assign_mode, deck_refs, pool_size)
  values ('$OWNER', 'Race', $tpl, array['d'], 1) returning id
), c as (
  insert into public.board_codes (board_id, code) select id, encode(extensions.gen_random_bytes(10), 'hex') from b returning board_id, code
), m as (
  insert into public.board_members (board_id, user_id) select id, '$MEMBER' from b
)
select board_id, code from c;
SQL
}
is_member() { psql_ -c "select count(*) from public.board_members where board_id = '$1' and user_id = '${2:-$MEMBER}';"; }

# Case A: the owner's removal has rotated the code but not committed; the member's join_board(old code) starts.
# The join must end with board_code_invalid and the member must stay removed.
read -r BOARD CODE < <(arrange)
{ echo "begin;"; as_user "$OWNER"; echo "select public.remove_board_member('$BOARD', '$MEMBER'); select pg_sleep($((GAP * 3))); commit;"; } \
  | psql_ >/dev/null &
s1=$!
sleep "$GAP"
out_a=$({ echo "begin;"; as_user "$MEMBER"; echo "select public.join_board('$CODE'); commit;"; } | psql_ 2>&1 || true)
wait "$s1"
member_a=$(is_member "$BOARD")
echo "case A join_board output: ${out_a//$'\n'/ | }"
echo "case A member rows after: $member_a"
if [[ "$out_a" == *board_code_invalid* && "$member_a" == 0 ]]; then echo "case A: PASS"; else echo "case A: FAIL"; fail=1; fi

# Case B: the member's join_board(old code) has read the code and is waiting on the Board row lock (B5: FOR NO KEY
# UPDATE, the per-board join lock; held here by a third session) when the owner's removal commits. The member must not
# be re-inserted.
read -r BOARD CODE < <(arrange)
echo "begin; select 1 from public.boards where id = '$BOARD' for no key update; select pg_sleep($((GAP * 3))); commit;" \
  | psql_ >/dev/null &
s3=$!
sleep "$GAP"
{ echo "begin;"; as_user "$MEMBER"; echo "select public.join_board('$CODE'); commit;"; } | psql_ >/dev/null 2>&1 &
s2=$!
sleep "$GAP"
{ echo "begin;"; as_user "$OWNER"; echo "select public.remove_board_member('$BOARD', '$MEMBER'); commit;"; } | psql_ >/dev/null
wait "$s3"; wait "$s2" || true
member_b=$(is_member "$BOARD")
echo "case B member rows after: $member_b"
if [[ "$member_b" == 0 ]]; then echo "case B: PASS"; else echo "case B: FAIL (removed member re-inserted)"; fail=1; fi

# Case C (B5): the owner's start_swap has paired the current members but not committed; a new user's join_board starts
# and waits on the Board row lock. When the swap commits, the join must end board_code_invalid with no member row, so
# nobody joins a swap that has no pair for them.
read -r BOARD CODE < <(arrange swap)
{ echo "begin;"; as_user "$OWNER"; echo "select public.start_swap('$BOARD'); select pg_sleep($((GAP * 3))); commit;"; } \
  | psql_ >/dev/null &
s1=$!
sleep "$GAP"
out_c=$({ echo "begin;"; as_user "$JOINER"; echo "select public.join_board('$CODE'); commit;"; } | psql_ 2>&1 || true)
wait "$s1" || true
joiner_c=$(is_member "$BOARD" "$JOINER")
swaps_c=$(psql_ -c "select count(*) from public.board_swaps where board_id = '$BOARD';")
echo "case C join_board output: ${out_c//$'\n'/ | }"
echo "case C joiner rows after: $joiner_c, swap rows: $swaps_c"
if [[ "$out_c" == *board_code_invalid* && "$joiner_c" == 0 && "$swaps_c" == 2 ]]; then echo "case C: PASS"; else echo "case C: FAIL"; fail=1; fi

exit "$fail"
