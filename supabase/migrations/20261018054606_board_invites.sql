-- F3 Board invites (Friends Blueprint 261017c, ADR 0038, DL-0053, contract f3-contract.md): the Board's creator invites
-- an accepted friend by username (G6); the friend accepts or declines. board_invites is written and read only through
-- the definer RPCs below: a select policy would hand the creator the invitee's user id (F1's rule, ADR 0038).
-- private.add_board_member holds the open, swap-started, 12-member and lock rules for both join paths (join_board by
-- the code, accept_board_invite); it returns false instead of raising so each caller keeps its own one error.
-- Lock order in every function that takes more than one: friendships -> board_codes -> boards -> board_members /
-- board_invites. Nothing takes them the other way round, so these functions cannot deadlock with each other.
-- Expand-only: one new table, new functions, and same-signature bodies of join_board and remove_friend (grants kept,
-- behaviour unchanged except that joining deletes a pending invite and unfriending deletes invites between the two).
-- Rollback (fix forward): a later migration restores the B5 body of join_board and the F1 body of remove_friend, then
-- drops the seven invite RPCs, private.add_board_member and public.board_invites.

select pg_catalog.set_config('lock_timeout', '5s', true);

-- ---------------------------------------------------------------------------------------------------------------
-- board_invites: one pending invite per (Board, invitee). Accepting, declining, cancelling, joining by the code and
-- unfriending delete the row; a closed Board or ended friendship only hides it (my_board_invites). At most 11 per
-- Board (invite_to_board): metadata only, a few rows per Board.
create table public.board_invites (
  board_id uuid not null references public.boards (id) on delete cascade,
  invitee_id uuid not null references auth.users (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Serves the per-Board cap count, the per-invite lookups and the Board cascade.
  primary key (board_id, invitee_id)
);

-- Serves my_board_invites, the count, remove_friend's delete and the invitee cascade.
create index board_invites_invitee_id_idx on public.board_invites (invitee_id);

-- RLS on and deliberately no policy (as friendships). Supabase's default privileges grant anon and authenticated
-- directly, so revoke from them as well as public; service_role keeps its grants (tests read state back).
alter table public.board_invites enable row level security;
revoke all on public.board_invites from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- add_board_member (DL-0053): makes p_user_id a member of an open Board whose swap has not started, under the Board
-- row lock that serialises joins for the 12-member cap and against start_swap (B5). true = a member now (already one
-- is fine), and any pending invite for that pair is gone; false = refused, nothing changed. No user calls it.
create function private.add_board_member(p_board_id uuid, p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_swap_started_at timestamptz;
begin
  -- A row lock that waited re-reads the newest row version, so a close or swap that commits first is seen here.
  select b.swap_started_at into v_swap_started_at from public.boards b where b.id = p_board_id for no key update;
  if not found or v_swap_started_at is not null or not private.board_is_open(p_board_id) then
    return false;
  end if;
  if not exists (select 1 from public.board_members m where m.board_id = p_board_id and m.user_id = p_user_id) then
    if (select count(*) from public.board_members m where m.board_id = p_board_id) >= 12 then
      return false;
    end if;
    insert into public.board_members (board_id, user_id) values (p_board_id, p_user_id);
  end if;
  delete from public.board_invites i where i.board_id = p_board_id and i.invitee_id = p_user_id;
  return true;
end;
$$;

revoke execute on function private.add_board_member(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- join_board: the B5 body with the Board-row part moved into add_board_member. Same signature and the same one
-- board_code_invalid for every failure (DL-0045), so create or replace keeps the B2 grants.
create or replace function public.join_board(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_board uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- FOR SHARE closes the race with a rotation (regenerate_board_code, the owner's remove_board_member): a rotation
  -- that has not committed makes this wait and then re-check the code against the new row, so a dead code finds
  -- nothing; a rotation that starts after this read waits for this join to commit, so the removal deletes the row
  -- this join kept. A plain read let a removed member's in-flight join re-insert them (tests/db/board-code-race.sh).
  select c.board_id into v_board from public.board_codes c where c.code = p_code for share;
  if v_board is null or not private.add_board_member(v_board, v_uid) then
    raise exception 'board_code_invalid' using errcode = 'P0001';
  end if;
  return v_board;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- invite_to_board: only the Board's creator (G6), only an accepted friend who is not a member, only while the Board is
-- open and its swap has not started, at most 11 pending per Board (with the creator that fills 12). Inviting again is
-- a no-op that keeps the first row. One board_invite_invalid for every refusal, never echoing the username.
create function public.invite_to_board(p_board_id uuid, p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target uuid;
  v_swap_started_at timestamptz;
begin
  if v_uid is null or not private.is_board_owner(p_board_id) then
    raise exception 'not the board owner' using errcode = '42501';
  end if;
  v_target := private.friend_target(p_username);
  if v_target is null then
    raise exception 'board_invite_invalid' using errcode = 'P0001';
  end if;
  -- FOR SHARE on the friendship: a remove_friend that commits first leaves no row here; one that starts later waits
  -- for this insert to commit and then deletes it. Self finds no row (user_low < user_high).
  perform 1 from public.friendships f
  where f.user_low = least(v_uid, v_target) and f.user_high = greatest(v_uid, v_target) and f.status = 'accepted'
  for share;
  if not found then
    raise exception 'board_invite_invalid' using errcode = 'P0001';
  end if;
  -- The Board row lock serialises invites per Board for the cap, and against close, start_swap and joins.
  select b.swap_started_at into v_swap_started_at from public.boards b where b.id = p_board_id for no key update;
  if v_swap_started_at is not null or not private.board_is_open(p_board_id)
    or exists (select 1 from public.board_members m where m.board_id = p_board_id and m.user_id = v_target) then
    raise exception 'board_invite_invalid' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.board_invites i where i.board_id = p_board_id and i.invitee_id = v_target) then
    return;
  end if;
  if (select count(*) from public.board_invites i where i.board_id = p_board_id) >= 11 then
    raise exception 'board_invite_invalid' using errcode = 'P0001';
  end if;
  insert into public.board_invites (board_id, invitee_id, inviter_id) values (p_board_id, v_target, v_uid);
end;
$$;

-- accept_board_invite: the invitee joins through add_board_member, so the open, swap and 12-member rules and the lock
-- are join_board's. Refused (nothing changes) when there is no invite, the inviter is no longer the creator or no
-- longer an accepted friend, or the helper says no. The creator never changes, so the friendship to check is the
-- caller's with the creator, which lets it be locked first (lock order: friendships, boards, board_invites).
create function public.accept_board_invite(p_board_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select b.owner_id into v_owner from public.boards b where b.id = p_board_id;
  if v_owner is null then
    raise exception 'board_invite_invalid' using errcode = 'P0001';
  end if;
  -- Closes the race with remove_friend, as in invite_to_board.
  perform 1 from public.friendships f
  where f.user_low = least(v_uid, v_owner) and f.user_high = greatest(v_uid, v_owner) and f.status = 'accepted'
  for share;
  if not found then
    raise exception 'board_invite_invalid' using errcode = 'P0001';
  end if;
  -- Board row before the invite row (the helper takes the same lock again, a no-op in this transaction); FOR UPDATE on
  -- the invite makes a concurrent decline or cancel either win (no row here) or wait for this accept.
  perform 1 from public.boards b where b.id = p_board_id for no key update;
  perform 1 from public.board_invites i
  where i.board_id = p_board_id and i.invitee_id = v_uid and i.inviter_id = v_owner
  for update;
  if not found or not private.add_board_member(p_board_id, v_uid) then
    raise exception 'board_invite_invalid' using errcode = 'P0001';
  end if;
  return p_board_id;
end;
$$;

-- decline_board_invite: the invitee deletes their own invite; no invite is a no-op success.
create function public.decline_board_invite(p_board_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.board_invites i where i.board_id = p_board_id and i.invitee_id = v_uid;
end;
$$;

-- cancel_board_invite: the creator deletes an invite; no invite or an unknown username is a no-op success, so the
-- answer says nothing about whether the username exists.
create function public.cancel_board_invite(p_board_id uuid, p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
begin
  if (select auth.uid()) is null or not private.is_board_owner(p_board_id) then
    raise exception 'not the board owner' using errcode = '42501';
  end if;
  v_target := private.friend_target(p_username);
  delete from public.board_invites i where i.board_id = p_board_id and i.invitee_id = v_target;
end;
$$;

-- board_invitable_friends: the creator's accepted friends who are not members, as username + display name + state
-- (invited / invitable); never an id. Empty unless the caller created the Board and it is open with no swap started.
-- display_name is already visible to a friend (my_friends).
create function public.board_invitable_friends(p_board_id uuid)
returns table (username text, display_name text, state text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pg_catalog.split_part(u.email, '@', 1),
    p.display_name,
    case
      when exists (select 1 from public.board_invites i where i.board_id = p_board_id and i.invitee_id = r.friend_id)
        then 'invited'
      else 'invitable'
    end
  from (
    select case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end as friend_id
    from public.friendships f
    where (f.user_low = (select auth.uid()) or f.user_high = (select auth.uid()))
      and f.status = 'accepted'
  ) r
  join auth.users u on u.id = r.friend_id
  left join public.profiles p on p.id = r.friend_id
  where private.is_board_owner(p_board_id)
    and private.board_is_open(p_board_id)
    and (select b.swap_started_at from public.boards b where b.id = p_board_id) is null
    and not exists (select 1 from public.board_members m where m.board_id = p_board_id and m.user_id = r.friend_id)
  -- "C": byte order, the same as a JS sort (as my_friends).
  order by pg_catalog.split_part(u.email, '@', 1) collate "C";
$$;

-- my_board_invites: the caller's invites that accept_board_invite could still honour (open Board, no swap, inviter is
-- the creator and still an accepted friend, caller not a member). A stale row stays hidden, not deleted. The invitee
-- sees the Board name and the inviter before joining (ADR 0038, like join_board_preview for a code holder).
create function public.my_board_invites()
returns table (
  board_id uuid, board_name text, inviter_username text, inviter_display_name text, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.name, pg_catalog.split_part(u.email, '@', 1), p.display_name, i.created_at
  from public.board_invites i
  join public.boards b on b.id = i.board_id
  join auth.users u on u.id = i.inviter_id
  left join public.profiles p on p.id = i.inviter_id
  where i.invitee_id = (select auth.uid())
    and i.inviter_id = b.owner_id
    and b.swap_started_at is null
    and private.board_is_open(b.id)
    and private.are_friends(i.inviter_id, i.invitee_id)
    and not exists (select 1 from public.board_members m where m.board_id = b.id and m.user_id = i.invitee_id)
  order by i.created_at desc;
$$;

-- The badge count: exactly the rows my_board_invites shows.
create function public.pending_board_invite_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.my_board_invites();
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- remove_friend: the F1 body (DL-0052 withdrawn branch unchanged) plus: ending an accepted friendship deletes the
-- Board invites between the two in both directions, after the friendship row (lock order friendships, board_invites).
-- Membership of a Board already joined stays. Same signature, so create or replace keeps the F1 grants.
create or replace function public.remove_friend(p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target uuid;
  v_status text;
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
    and (f.status = 'accepted' or (f.status = 'pending' and f.requester_id = v_uid))
  returning f.status into v_status;
  if found then
    if v_status = 'accepted' then
      delete from public.board_invites i
      where (i.inviter_id = v_uid and i.invitee_id = v_target)
        or (i.inviter_id = v_target and i.invitee_id = v_uid);
    end if;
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

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.invite_to_board(uuid, text) from public, anon;
revoke execute on function public.accept_board_invite(uuid) from public, anon;
revoke execute on function public.decline_board_invite(uuid) from public, anon;
revoke execute on function public.cancel_board_invite(uuid, text) from public, anon;
revoke execute on function public.board_invitable_friends(uuid) from public, anon;
revoke execute on function public.my_board_invites() from public, anon;
revoke execute on function public.pending_board_invite_count() from public, anon;
grant execute on function public.invite_to_board(uuid, text) to authenticated;
grant execute on function public.accept_board_invite(uuid) to authenticated;
grant execute on function public.decline_board_invite(uuid) to authenticated;
grant execute on function public.cancel_board_invite(uuid, text) to authenticated;
grant execute on function public.board_invitable_friends(uuid) to authenticated;
grant execute on function public.my_board_invites() to authenticated;
grant execute on function public.pending_board_invite_count() to authenticated;
