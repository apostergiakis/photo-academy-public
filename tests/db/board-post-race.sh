#!/usr/bin/env bash
# Race test for a member's board post vs remove_board_member (B3, G3/G12): a removed member's Shots must leave the
# wall even when their post to the Board was already in flight. private.can_post_to_board takes FOR KEY SHARE on the
# member's board_members row, and remove_board_member deletes that row before the links, so the removal waits for the
# post to commit and its link delete then sees the new link.
#
# PostgREST cannot hold a transaction open, so this drives two psql sessions in the local Supabase DB container, the
# same way tests/db/board-code-race.sh does. Local stack only; it creates two throwaway auth.users rows and deletes
# them (cascade) at the end.
#
#   bash tests/db/board-post-race.sh                 # exit 0 = green, 1 = a case failed
#   bash tests/db/board-post-race.sh --without-lock  # red proof: case A with the lock removed; expected to FAIL
#
# --without-lock replaces can_post_to_board with a lock-free body inside the posting session's own transaction, which
# is rolled back, so the schema is never changed. The leftover link is read inside that transaction, after the
# removal has committed, because the rollback discards it.
# ponytail: sleep-ordered, not lock-polled; widen GAP if a loaded machine ever flakes.
set -euo pipefail

DB=supabase_db_photo-academy
GAP=1
WITHOUT_LOCK=0
[[ "${1:-}" == "--without-lock" ]] && WITHOUT_LOCK=1
psql_() { docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qtAX "$@"; }
uuid() { uuidgen | tr '[:upper:]' '[:lower:]'; }
as_user() { printf "set local role authenticated; select set_config('request.jwt.claims', '{\"sub\":\"%s\",\"role\":\"authenticated\"}', true);\n" "$1"; }

OWNER=$(uuid) MEMBER=$(uuid) fail=0
trap 'psql_ -c "delete from auth.users where id in ('"'$OWNER'"', '"'$MEMBER'"');" >/dev/null' EXIT
psql_ -c "insert into auth.users (id, aud, role, email) values
  ('$OWNER', 'authenticated', 'authenticated', 'race-owner-$OWNER@example.test'),
  ('$MEMBER', 'authenticated', 'authenticated', 'race-member-$MEMBER@example.test');" >/dev/null

# Arranges a fresh open board with the member joined and one unlinked Shot of the member; prints "board_id shot_id".
arrange() {
  psql_ -F' ' <<SQL
with b as (
  insert into public.boards (owner_id, name, template, target_mode, assign_mode, deck_refs, pool_size)
  values ('$OWNER', 'Race', 'plain', 'separate', 'self', array['d'], 1) returning id
), c as (
  insert into public.board_codes (board_id, code) select id, encode(extensions.gen_random_bytes(10), 'hex') from b
), m as (
  insert into public.board_members (board_id, user_id) select id, '$MEMBER' from b
), s as (
  insert into public.shots (id, owner_id, device_type) values (gen_random_uuid(), '$MEMBER', 'phone') returning id
)
select b.id, s.id from b, s;
SQL
}
links() { psql_ -c "select count(*) from public.shot_links where board_id = '$1' and shot_id = '$2';"; }
is_member() { psql_ -c "select count(*) from public.board_members where board_id = '$1' and user_id = '$MEMBER';"; }

# The B3 body minus FOR KEY SHARE. Only ever run inside a transaction that is rolled back.
NO_LOCK_FN="create or replace function private.can_post_to_board(p_board_id uuid) returns boolean
  language sql stable security definer set search_path = '' as \$f\$
  select private.is_board_member(p_board_id) and private.board_is_open(p_board_id) \$f\$;"

remove() { { echo "begin;"; as_user "$OWNER"; echo "select public.remove_board_member('$1', '$MEMBER'); commit;"; } | psql_ >/dev/null; }

# Case A: the member's post to the Board has passed the insert policy but not committed; the owner removes them.
# After both commit, the member must be gone and no link of theirs to the Board may remain.
read -r BOARD SHOT < <(arrange)
post="insert into public.shot_links (shot_id, board_id) values ('$SHOT', '$BOARD');"
if [[ "$WITHOUT_LOCK" == 1 ]]; then
  out_a=$(mktemp)
  { echo "begin;"; echo "$NO_LOCK_FN"; as_user "$MEMBER"; echo "$post"; echo "select pg_sleep($((GAP * 3))); reset role;"
    echo "select count(*) from public.shot_links where board_id = '$BOARD' and shot_id = '$SHOT'; rollback;"; } | psql_ >"$out_a" &
else
  { echo "begin;"; as_user "$MEMBER"; echo "$post"; echo "select pg_sleep($((GAP * 3))); commit;"; } | psql_ >/dev/null &
fi
s1=$!
sleep "$GAP"
start=$(date +%s)
remove "$BOARD"
waited=$(($(date +%s) - start))
wait "$s1"
if [[ "$WITHOUT_LOCK" == 1 ]]; then links_a=$(grep -E '^[0-9]+$' "$out_a" | tail -1); rm -f "$out_a"; else links_a=$(links "$BOARD" "$SHOT"); fi
member_a=$(is_member "$BOARD")
echo "case A removal waited ${waited}s; member rows after: $member_a; links to the board after: $links_a"
if [[ "$member_a" == 0 && "$links_a" == 0 ]]; then echo "case A: PASS"; else echo "case A: FAIL (removed member's Shot left on the board)"; fail=1; fi

[[ "$WITHOUT_LOCK" == 1 ]] && exit "$fail"

# Case B: the owner's removal has deleted the member row but not committed; the member's post starts. The post must
# wait, re-check the membership row, find it gone and be refused (42501), leaving no link.
read -r BOARD SHOT < <(arrange)
{ echo "begin;"; as_user "$OWNER"; echo "select public.remove_board_member('$BOARD', '$MEMBER'); select pg_sleep($((GAP * 3))); commit;"; } \
  | psql_ >/dev/null &
s2=$!
sleep "$GAP"
out_b=$({ echo "begin;"; as_user "$MEMBER"; echo "insert into public.shot_links (shot_id, board_id) values ('$SHOT', '$BOARD'); commit;"; } | psql_ 2>&1 || true)
wait "$s2"
links_b=$(links "$BOARD" "$SHOT")
echo "case B post output: ${out_b//$'\n'/ | }"
echo "case B links to the board after: $links_b"
if [[ "$out_b" == *"row-level security"* && "$links_b" == 0 ]]; then echo "case B: PASS"; else echo "case B: FAIL"; fail=1; fi

exit "$fail"
