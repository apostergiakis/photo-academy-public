#!/usr/bin/env bash
# Race test for send_friend_request (F1 review): two members request each other at the same moment. Both see no row,
# both try to insert; the loser blocks on the primary key, then re-reads the winner's committed row and accepts it.
# Valid outcome set, derived from the SQL: exactly one `sent` and one `accepted`, and exactly one friendships row,
# `accepted`, with the winner as requester. Never two `sent` (a duplicate or a lost request), never two `accepted`, never
# an error.
#
# PostgREST cannot hold a transaction open, so this drives psql sessions in the local Supabase DB container, the same
# way tests/db/board-code-race.sh does. Local stack only; it creates throwaway auth.users rows and deletes them (cascade).
#
#   bash tests/db/friend-request-race.sh      # exit 0 = green, 1 = a case failed
#
# Case A is ordered by sleeps (the winner holds its insert uncommitted while the other session sends): the deterministic
# path through the conflict branch. Case B fires both sessions together N times with fresh users: the real race.
# ponytail: sleep-ordered, not lock-polled; widen GAP if a loaded machine ever flakes.
set -euo pipefail

DB=supabase_db_photo-academy
GAP=1
N=${N:-15}
psql_() { docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qtAX "$@"; }
uuid() { uuidgen | tr '[:upper:]' '[:lower:]'; }
as_user() { printf "set local role authenticated; select set_config('request.jwt.claims', '{\"sub\":\"%s\",\"role\":\"authenticated\"}', true);\n" "$1"; }
# One send in its own transaction as user $1 to username $2; prints the outcome or the error text.
send_as() { { echo "begin;"; as_user "$1"; echo "select public.send_friend_request('$2'); commit;"; } | psql_ 2>&1 | grep -v '^SET$\|^set_config\|^$\|^COMMIT$\|^BEGIN$\|^[{}"a-z_]*sub' || true; }

IDS=() fail=0
cleanup() { for id in "${IDS[@]}"; do echo "delete from auth.users where id = '$id';"; done | psql_ >/dev/null 2>&1 || true; }
trap cleanup EXIT
# make_user: sets globals U (id) and NAME (username).
make_user() {
  U=$(uuid); NAME="race_$(uuid | tr -d - | cut -c1-12)"; IDS+=("$U")
  psql_ -c "insert into auth.users (id, aud, role, email) values ('$U', 'authenticated', 'authenticated', '$NAME@users.invalid');" >/dev/null
}
rows_of() { psql_ -F' ' -c "select status, (requester_id = '$1')::int from public.friendships where user_low = least('$1'::uuid, '$2'::uuid) and user_high = greatest('$1'::uuid, '$2'::uuid);"; }

# Case A: A's insert is uncommitted when B sends. B must wait, then accept A's request.
make_user; A=$U; ANAME=$NAME; make_user; B=$U; BNAME=$NAME
{ echo "begin;"; as_user "$A"; echo "select public.send_friend_request('$BNAME'); select pg_sleep($((GAP * 3))); commit;"; } | psql_ >/tmp/friend-race-a.$$ 2>&1 &
s1=$!
sleep "$GAP"
out_b=$({ echo "begin;"; as_user "$B"; echo "select public.send_friend_request('$ANAME'); commit;"; } | psql_ 2>&1 || true)
wait "$s1"
out_a=$(cat /tmp/friend-race-a.$$); rm -f /tmp/friend-race-a.$$
state=$(rows_of "$A" "$B")
echo "case A: A -> [${out_a//$'\n'/ | }] B -> [${out_b//$'\n'/ | }] row: $state"
if [[ "$out_a" == *sent* && "$out_b" == *accepted* && "$state" == "accepted 1" ]]; then echo "case A: PASS"; else echo "case A: FAIL"; fail=1; fi

# Case B: both fire at once, N times with fresh users. Outcome set: {sent, accepted}, one accepted row.
bad=0
for ((i = 1; i <= N; i++)); do
  make_user; A=$U; ANAME=$NAME; make_user; B=$U; BNAME=$NAME
  send_as "$A" "$BNAME" >/tmp/friend-race-1.$$ &
  p1=$!
  send_as "$B" "$ANAME" >/tmp/friend-race-2.$$ &
  p2=$!
  wait "$p1" "$p2"
  outcomes=$(cat /tmp/friend-race-1.$$ /tmp/friend-race-2.$$ | tr -d ' ' | sort | tr '\n' ',')
  rm -f /tmp/friend-race-1.$$ /tmp/friend-race-2.$$
  rows=$(rows_of "$A" "$B" | tr '\n' ';')
  if [[ "$outcomes" != "accepted,sent," || ( "$rows" != "accepted 1;" && "$rows" != "accepted 0;" ) ]]; then
    echo "case B run $i: outcomes=[$outcomes] rows=[$rows]"; bad=$((bad + 1))
  fi
done
echo "case B: $bad of $N runs outside the valid outcome set"
if [[ "$bad" == 0 ]]; then echo "case B: PASS"; else echo "case B: FAIL"; fail=1; fi
exit "$fail"
