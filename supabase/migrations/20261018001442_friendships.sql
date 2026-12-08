-- F1 Friendships (Friends Blueprint 261017c, ADR 0038, DL-0052): one row per unordered pair of users, written and read
-- only through the definer RPCs below. No client ever holds another user's id: shots.owner_id is readable on shared
-- Shots, so an id handed to a friend would attribute their Everyone Shots (tests/db/friendships-rls.test.ts).
-- There is no username column: the username lives only in auth.users.email as <username>@users.invalid (ADR 0018,
-- 0019). Lookups are an exact equality on that email; what leaves a function is the derived username and
-- profiles.display_name, for rows that involve the caller only.
-- A decline is silent (DL-0052, G4): nothing the requester can call or read changes when the other side declines,
-- undoes a decline, or when the requester withdraws a declined request (withdrawn, below).
-- Expand-only: two new tables, new functions, no existing table or function changed, nothing to backfill.
-- Rollback (fix forward): a later migration drops the six RPCs, private.friend_target, private.are_friends,
-- public.private_table_privileges, private.friend_lookups and public.friendships (F3's callers of are_friends first).
-- Username rule mirrored in src/domains/identity/domain/username.ts (parseUsername); change both together.

select pg_catalog.set_config('lock_timeout', '5s', true);

-- ---------------------------------------------------------------------------------------------------------------
-- friendships: user_low < user_high makes the pair unordered, so "already friends", "pending either way" and the
-- mutual request are one primary-key lookup, and two opposite requests collide on the key instead of duplicating.
create table public.friendships (
  user_low uuid not null references auth.users (id) on delete cascade,
  user_high uuid not null references auth.users (id) on delete cascade,
  requester_id uuid not null,
  status text not null check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz null,
  -- The requester withdrew a request the other side had declined. Deleting it instead would let the requester ask
  -- again and re-notify the decliner (G4: repeats are ignored), so the row stays, hidden from both lists and counts.
  withdrawn boolean not null default false,
  primary key (user_low, user_high),
  check (user_low < user_high),
  check (requester_id in (user_low, user_high)),
  check (not withdrawn or status = 'declined')
);

-- The PK serves lookups by user_low; this serves the other side (my_friends, the count, the user_high cascade).
create index friendships_user_high_idx on public.friendships (user_high);

-- RLS on and deliberately no policy: a party's select policy would hand them the other user's id. Every operation
-- goes through the definer RPCs, which run as the owner. Supabase's default privileges grant anon and authenticated
-- directly, so revoke from them as well as public; service_role keeps its grants (tests read state back).
alter table public.friendships enable row level security;
revoke all on public.friendships from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- friend_lookups: one row per well-formed send_friend_request call, so a not_found answer counts toward the limit
-- (G1, 30 per hour). Holds no username. Purged after a day by the RPC (no cron): about 30 rows per active user-hour.
create table private.friend_lookups (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);

-- Serves the per-user count in the last hour.
create index friend_lookups_user_at_idx on private.friend_lookups (user_id, at);

alter table private.friend_lookups enable row level security;
revoke all on private.friend_lookups from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- friend_target: validates a typed username and returns that user's id, or null for no such user. The whitelist runs
-- on the trimmed input BEFORE lower-casing (as parseUsername): lower() maps lookalikes such as KELVIN SIGN to ASCII.
-- Raises 22023 (USERNAME_INVALID) without echoing the input. Only the RPCs below call it (as owner).
create function private.friend_target(p_username text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_name text := pg_catalog.btrim(p_username);
  v_id uuid;
begin
  if v_name is null or v_name !~ '^[A-Za-z0-9_]{3,20}$' then
    -- Upper case: the message must not contain the input, and a one-letter input such as "a" is in "username".
    raise exception 'USERNAME_INVALID' using errcode = '22023';
  end if;
  -- Equality on the derived email (never LIKE), served by auth's unique email index.
  select u.id into v_id
  from auth.users u
  where u.email = pg_catalog.lower(v_name) || '@users.invalid'
    and u.deleted_at is null;
  return v_id;
end;
$$;

revoke execute on function private.friend_target(text) from public, anon, authenticated;

-- are_friends: F3's board-invite RPC checks the friendship as owner; no user calls it.
create function private.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.user_low = least(a, b)
      and f.user_high = greatest(a, b)
      and f.status = 'accepted'
  );
$$;

revoke execute on function private.are_friends(uuid, uuid) from public, anon, authenticated;

-- check_pending_cap: at most 20 outgoing requests (53400), counted as the requester sees them: every row they see as
-- requested, i.e. pending or declined and not withdrawn. Counting pending alone would free a slot on a decline and
-- so reveal it (DL-0052). Runs on every path that creates or revives a requester row (insert, withdrawn resend,
-- decliner takeover), under send_friend_request's per-user lock, so two parallel sends cannot both pass it.
create function private.check_pending_cap(p_uid uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (
    select count(*) from public.friendships f
    where f.requester_id = p_uid and f.status in ('pending', 'declined') and not f.withdrawn
  ) >= 20 then
    raise exception 'friend request limit exceeded: 20 pending' using errcode = '53400';
  end if;
end;
$$;

revoke execute on function private.check_pending_cap(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- send_friend_request: the only call that looks up a username, so the only one rate limited.
create function public.send_friend_request(p_username text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target uuid;
  v_low uuid;
  v_high uuid;
  v_row public.friendships%rowtype;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- Malformed input raises here, before the lock and the log: it reached no lookup, so it does not count.
  v_target := private.friend_target(p_username);

  -- Serialises one user's lookups, so the count below and the pending cap cannot be raced by parallel calls.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('friend_lookups'), pg_catalog.hashtext(v_uid::text));
  -- ponytail: global purge on every call; the table is tiny (30 rows per active user-hour). Move to a cron if not.
  delete from private.friend_lookups l where l.at < pg_catalog.now() - interval '1 day';
  if (
    select count(*) from private.friend_lookups l
    where l.user_id = v_uid and l.at > pg_catalog.now() - interval '1 hour'
  ) >= 30 then
    -- The raise rolls back, so a refused call is not logged and does not extend the window.
    raise exception 'friend lookup limit exceeded: 30 per hour' using errcode = '53400';
  end if;
  insert into private.friend_lookups (user_id) values (v_uid);

  -- Returned, not raised, so the log row above commits.
  if v_target is null then
    return 'not_found';
  end if;
  if v_target = v_uid then
    return 'self';
  end if;

  v_low := least(v_uid, v_target);
  v_high := greatest(v_uid, v_target);

  -- Two passes at most: the insert can lose to the other user's simultaneous request (same key); the second pass
  -- reads their committed row and accepts it.
  for i in 1..2 loop
    select * into v_row from public.friendships f
    where f.user_low = v_low and f.user_high = v_high
    for update;

    if found then
      if v_row.status = 'accepted' then
        return 'already_friends';
      end if;
      if v_row.requester_id = v_uid then
        -- Our own declined request that we withdrew: it was hidden from our list, so asking again must look exactly
        -- like a new request to us ('sent', the cap, a fresh created_at as a delete + re-insert would give) while the
        -- decliner keeps seeing it declined (their since is responded_at), with no new incoming request (G4).
        if v_row.withdrawn then
          perform private.check_pending_cap(v_uid);
          update public.friendships f set withdrawn = false, created_at = pg_catalog.now()
          where f.user_low = v_low and f.user_high = v_high;
          return 'sent';
        end if;
        -- Our own pending request, or our request they declined (DL-0052: silent, a repeat changes nothing).
        return 'already_requested';
      end if;
      -- We declined them and they withdrew: no request stands, so ours is a new pending one, not an auto-accept.
      if v_row.withdrawn then
        perform private.check_pending_cap(v_uid);
        update public.friendships f
        set requester_id = v_uid, status = 'pending', withdrawn = false, responded_at = null,
          created_at = pg_catalog.now()
        where f.user_low = v_low and f.user_high = v_high;
        return 'sent';
      end if;
      -- They asked us (pending), or we declined them and now ask ourselves: either way, friends.
      update public.friendships f
      set status = 'accepted', responded_at = pg_catalog.now()
      where f.user_low = v_low and f.user_high = v_high;
      return 'accepted';
    end if;

    perform private.check_pending_cap(v_uid);

    insert into public.friendships (user_low, user_high, requester_id, status)
    values (v_low, v_high, v_uid, 'pending')
    on conflict (user_low, user_high) do nothing;
    if found then
      return 'sent';
    end if;
  end loop;

  -- Only if the conflicting row was deleted between the two passes (a pending request withdrawn at once): retry.
  raise exception 'friend_request_invalid' using errcode = 'P0001';
end;
$$;

-- respond_friend_request: only the addressee of a pending request. p_accept null is not an answer.
create function public.respond_friend_request(p_username text, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  v_target := private.friend_target(p_username);
  if v_target is null or p_accept is null then
    raise exception 'friend_request_invalid' using errcode = 'P0001';
  end if;
  -- requester_id = the other user means the caller is the addressee.
  update public.friendships f
  set status = case when p_accept then 'accepted' else 'declined' end, responded_at = pg_catalog.now()
  where f.user_low = least(v_uid, v_target)
    and f.user_high = greatest(v_uid, v_target)
    and f.requester_id = v_target
    and f.status = 'pending';
  if not found then
    raise exception 'friend_request_invalid' using errcode = 'P0001';
  end if;
end;
$$;

-- undo_decline: only the decliner (addressee of a declined row); puts the request back as incoming (G4).
create function public.undo_decline(p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  v_target := private.friend_target(p_username);
  if v_target is null then
    raise exception 'friend_request_invalid' using errcode = 'P0001';
  end if;
  update public.friendships f
  set status = 'pending', responded_at = null
  where f.user_low = least(v_uid, v_target)
    and f.user_high = greatest(v_uid, v_target)
    and f.requester_id = v_target
    and f.status = 'declined'
    and not f.withdrawn;
  if not found then
    raise exception 'friend_request_invalid' using errcode = 'P0001';
  end if;
end;
$$;

-- remove_friend: either party ends a friendship, or the requester withdraws their own request with the same empty
-- success whether it is pending (deleted) or declined (marked withdrawn, so a later send cannot re-notify the decliner):
-- a Withdraw that failed or differed on a declined row would reveal the silent decline (DL-0052). The addressee cannot
-- remove a request (they decline, or undo_decline a decline); a withdrawn row is removable by nobody.
-- F3 extends this to delete pending Board invites between the two.
create function public.remove_friend(p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  v_target := private.friend_target(p_username);
  if v_target is null then
    raise exception 'friend_request_invalid' using errcode = 'P0001';
  end if;
  delete from public.friendships f
  where f.user_low = least(v_uid, v_target)
    and f.user_high = greatest(v_uid, v_target)
    and (f.status = 'accepted' or (f.status = 'pending' and f.requester_id = v_uid));
  if found then
    return;
  end if;
  update public.friendships f
  set withdrawn = true
  where f.user_low = least(v_uid, v_target)
    and f.user_high = greatest(v_uid, v_target)
    and f.status = 'declined'
    and f.requester_id = v_uid
    and not f.withdrawn;
  if not found then
    raise exception 'friend_request_invalid' using errcode = 'P0001';
  end if;
end;
$$;

-- my_friends: the caller's relations only, as username + display name + state; never an id, an email or any other
-- profiles column. display_name only for friend and incoming: the sender of a request merely typed a username, and a
-- decline is silent. A declined row reads as requested to its requester (DL-0052), and the requester's since is
-- created_at for every row that is not a friendship, so a decline or an undo never changes their row. Withdrawn
-- rows are hidden from both sides.
create function public.my_friends()
returns table (username text, display_name text, state text, since timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pg_catalog.split_part(u.email, '@', 1),
    case when r.state in ('friend', 'incoming') then p.display_name end,
    r.state,
    r.since
  from (
    select
      case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end as other_id,
      case
        when f.status = 'accepted' then 'friend'
        when f.requester_id = (select auth.uid()) then 'requested'
        when f.status = 'pending' then 'incoming'
        else 'declined'
      end as state,
      case
        when f.status <> 'accepted' and f.requester_id = (select auth.uid()) then f.created_at
        else coalesce(f.responded_at, f.created_at)
      end as since
    from public.friendships f
    where (f.user_low = (select auth.uid()) or f.user_high = (select auth.uid()))
      and not f.withdrawn
  ) r
  join auth.users u on u.id = r.other_id
  left join public.profiles p on p.id = r.other_id
  -- "C": byte order, the same as a JS sort, whatever the database collation does with "_".
  order by r.state, pg_catalog.split_part(u.email, '@', 1) collate "C";
$$;

create function public.incoming_friend_request_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.friendships f
  where (f.user_low = (select auth.uid()) or f.user_high = (select auth.uid()))
    and f.requester_id <> (select auth.uid())
    and f.status = 'pending';
$$;

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.send_friend_request(text) from public, anon;
revoke execute on function public.respond_friend_request(text, boolean) from public, anon;
revoke execute on function public.undo_decline(text) from public, anon;
revoke execute on function public.remove_friend(text) from public, anon;
revoke execute on function public.my_friends() from public, anon;
revoke execute on function public.incoming_friend_request_count() from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.respond_friend_request(text, boolean) to authenticated;
grant execute on function public.undo_decline(text) to authenticated;
grant execute on function public.remove_friend(text) to authenticated;
grant execute on function public.my_friends() to authenticated;
grant execute on function public.incoming_friend_request_count() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Audit of the private schema's tables, the companion of private_function_privileges: PostgREST does not expose
-- private, so a client read fails whatever the grants are and proves nothing. Read by tests/db/friendships-rls.test.ts;
-- service role only. Reads the catalog, no table data.
create function public.private_table_privileges()
returns table (table_name text, anon_has_any boolean, authenticated_has_any boolean)
language sql
stable
set search_path = ''
as $$
  select
    c.relname::text,
    pg_catalog.has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger'),
    pg_catalog.has_table_privilege('authenticated', c.oid, 'select, insert, update, delete, truncate, references, trigger')
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relkind in ('r', 'p', 'v', 'm', 'f')
  order by 1;
$$;

revoke execute on function public.private_table_privileges() from public, anon, authenticated;
grant execute on function public.private_table_privileges() to service_role;
