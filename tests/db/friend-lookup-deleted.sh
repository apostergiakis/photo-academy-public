#!/usr/bin/env bash
# send_friend_request must not find a user whose auth.users.deleted_at is set, even with the email intact
# (private.friend_target filters `deleted_at is null`). auth.admin.deleteUser(id, true) obfuscates the email as well, so
# a Vitest test through the API cannot isolate the filter; this does it with psql in the local Supabase DB container,
# like tests/db/*-race.sh. Local stack only; creates throwaway auth.users rows and deletes them at the end.
#
#   bash tests/db/friend-lookup-deleted.sh      # exit 0 = green, 1 = failed
set -euo pipefail

DB=supabase_db_photo-academy
psql_() { docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qtAX "$@"; }
uuid() { uuidgen | tr '[:upper:]' '[:lower:]'; }
as_user() { printf "set local role authenticated; select set_config('request.jwt.claims', '{\"sub\":\"%s\",\"role\":\"authenticated\"}', true);\n" "$1"; }

SENDER=$(uuid) LIVE=$(uuid) GONE=$(uuid) fail=0
SFX=$(uuid | tr -d - | cut -c1-10)
trap 'psql_ -c "delete from auth.users where id in ('"'$SENDER'"', '"'$LIVE'"', '"'$GONE'"');" >/dev/null' EXIT
psql_ -c "insert into auth.users (id, aud, role, email, deleted_at) values
  ('$SENDER', 'authenticated', 'authenticated', 'del_sender_$SFX@users.invalid', null),
  ('$LIVE', 'authenticated', 'authenticated', 'del_live_$SFX@users.invalid', null),
  ('$GONE', 'authenticated', 'authenticated', 'del_gone_$SFX@users.invalid', now());" >/dev/null

send() { { echo "begin;"; as_user "$SENDER"; echo "select public.send_friend_request('$1'); commit;"; } | psql_ 2>&1 | tail -n 1; }
live=$(send "del_live_$SFX")
gone=$(send "del_gone_$SFX")
echo "live user: $live; deleted user: $gone"
[[ "$live" == sent ]] && echo "live: PASS" || { echo "live: FAIL"; fail=1; }
[[ "$gone" == not_found ]] && echo "deleted: PASS" || { echo "deleted: FAIL"; fail=1; }
exit "$fail"
