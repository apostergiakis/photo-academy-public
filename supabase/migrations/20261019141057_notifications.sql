-- N1 Notifications (Blueprint 261019b, ADR 0041, DL-0052, DL-0058): AFTER triggers on friendships, board_invites and
-- shot_links write one notifications row per social event through private.raise_notification; cleanup triggers delete
-- rows that refer to a friendship, invite or Board membership that is gone. The actor is the acting session's
-- (select auth.uid()); a null uid (service role, admin, plain SQL) raises nothing. Recipients read their rows only
-- through my_notifications(), which returns names, never actor_id (ADR 0038: a client never holds another user's id).
-- push_subscriptions, notification_prefs and notification_board_mutes are read by the N2 dispatcher through the
-- service role (ADR 0041, the only permitted service-role reads of public tables), and by their owner.
-- Expand-only: four new public tables, one private table, new functions and triggers on existing tables; no existing
-- column, policy or function changes, nothing to backfill (no notifications exist for past events).
-- Rollback (fix forward): a later migration drops the six triggers, their functions, private.raise_notification,
-- my_notifications, mark_notifications_read, register_push_subscription, actor_username, the four tables and
-- private.board_push_windows.
-- Subscriptions are disposable.
-- Username rule mirrored from 20261018114707_board_member_usernames.sql (ADR 0039); change both together.

select pg_catalog.set_config('lock_timeout', '5s', true);

-- ---------------------------------------------------------------------------------------------------------------
-- push_subscriptions: one row per device that opted in. Endpoint and keys are device secrets: owner and service role
-- only. No client update: re-registering (same user: new keys; another user on a shared device: takeover) goes through
-- register_push_subscription. Bounds keep a row to metadata size; at most 10 per user (enforce_push_subscription_cap).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The N2 sender POSTs to this URL, so it is an SSRF target: https on one of the four browser push services only.
  -- The host must be followed directly by an optional :443 and a '/' (or the end), so userinfo ('allowed@victim'),
  -- prefix hosts ('allowed.evil'), other ports and a name in the path never match. Inline, not a helper: a CHECK
  -- runs with the writing role's execute privilege, and private helpers stay revoked from authenticated.
  endpoint text not null unique check (
    char_length(endpoint) <= 2048
    and endpoint !~ '[[:space:][:cntrl:]\\]'
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)(:443)?(/|$)'
  ),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  user_agent text null check (char_length(user_agent) <= 500),
  created_at timestamptz not null default now()
);

-- Serves the owner's reads, the dispatcher's per-recipient read and the auth.users cascade.
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: owner reads" on public.push_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "push_subscriptions: owner inserts" on public.push_subscriptions
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "push_subscriptions: owner deletes" on public.push_subscriptions
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Supabase's default privileges grant anon and authenticated directly. id and created_at are server-set.
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (user_id, endpoint, p256dh, auth, user_agent) on public.push_subscriptions to authenticated;

-- Cap: 10 per user, on every path that gives a user a row (direct insert, the RPC's insert, the RPC's takeover).
-- Always under the per-user lock, so parallel inserts cannot both pass at 9. The count leaves out the row's own
-- endpoint: re-registering an endpoint the user owns works at the cap (it ends as the upsert's update), while a takeover
-- counts the taker's other rows and so is refused at 10.
create function private.enforce_push_subscription_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('push_subscriptions'), pg_catalog.hashtext(new.user_id::text)
  );
  if (
    select count(*) from public.push_subscriptions s where s.user_id = new.user_id and s.endpoint <> new.endpoint
  ) >= 10 then
    raise exception 'push subscription limit exceeded: 10' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.enforce_push_subscription_cap() from public, anon, authenticated;

create trigger enforce_push_subscription_cap
  before insert or update of user_id on public.push_subscriptions
  for each row execute function private.enforce_push_subscription_cap();

-- register_push_subscription: the device's opt-in. Upsert by endpoint for the caller: the same user refreshes the
-- keys; another signed-in user on the same browser takes the row over, since the push service delivers to the device,
-- not the account. The table's CHECKs and the cap trigger apply exactly as for a direct insert.
create function public.register_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text
)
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
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, p_user_agent)
  on conflict (endpoint) do update
  set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
end;
$$;

revoke execute on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- notifications: written only by the definer triggers below; the recipient may only set read_at. actor_id is not
-- granted to authenticated at all, so neither `select actor_id` nor `select *` works from a client. Friend rows have
-- no subject column: friendships has a composite key, so a pair's rows are found by recipient + actor + kind.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('friend_request', 'friend_accepted', 'board_invite', 'board_shot')),
  actor_id uuid not null references auth.users (id) on delete cascade,
  board_id uuid null references public.boards (id) on delete cascade,
  -- board_shot only: the row lives as long as the Shot's link to that Board. The shot_links delete trigger removes it
  -- (unlink, and a Shot delete through the shot_links cascade) after keeping its push window (SA-M5); an ON DELETE
  -- CASCADE here could run first and erase the window, so the key is only a deferred safety net checked at commit.
  -- Not in the authenticated column grant: the recipient opens the Board, not the Shot.
  shot_id uuid null references public.shots (id) deferrable initially deferred,
  -- Set once at insert (DL-0058): false when a recent board_shot already carries the push for this recipient + Board.
  push_due boolean not null default true,
  -- The dispatcher's claim (ADR 0041 operation 1).
  pushed_at timestamptz null,
  read_at timestamptz null,
  created_at timestamptz not null default now(),
  check ((kind in ('board_invite', 'board_shot')) = (board_id is not null)),
  check ((kind = 'board_shot') = (shot_id is not null))
);

-- Serves my_notifications, the batching lookup (recipient + Board in the last 30 minutes), mark-all-read and the
-- recipient's auth.users cascade.
create index notifications_user_id_created_at_idx on public.notifications (user_id, created_at);
-- Serves the dispatcher's claim (actor_id = caller), the friend and Board cleanups by actor and the actor's cascade.
create index notifications_actor_id_idx on public.notifications (actor_id);
-- Serves the boards cascade and the leave-a-Board cleanup.
create index notifications_board_id_idx on public.notifications (board_id) where board_id is not null;
-- Serves the unlink cleanup and the shots foreign-key check.
create index notifications_shot_id_idx on public.notifications (shot_id) where shot_id is not null;

alter table public.notifications enable row level security;

create policy "notifications: recipient reads" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: recipient marks read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- No insert or delete grant: rows come from triggers and go with the event they refer to.
revoke all on public.notifications from public, anon, authenticated;
grant select (id, user_id, kind, board_id, push_due, pushed_at, read_at, created_at) on public.notifications
  to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- notification_prefs: one optional row per user; no row means every kind is on (G4).
create table public.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  friends boolean not null default true,
  board_invites boolean not null default true,
  board_shots boolean not null default true
);

alter table public.notification_prefs enable row level security;

create policy "notification_prefs: owner reads" on public.notification_prefs
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notification_prefs: owner inserts" on public.notification_prefs
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "notification_prefs: owner updates" on public.notification_prefs
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "notification_prefs: owner deletes" on public.notification_prefs
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.notification_prefs from public, anon, authenticated;
grant select, insert, delete on public.notification_prefs to authenticated;
-- user_id is not updatable: a row cannot be handed to another user.
grant update (friends, board_invites, board_shots) on public.notification_prefs to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- notification_board_mutes: a member silences one Board's pushes. Insert only for a Board the caller is in, so the
-- foreign key cannot be used to probe which Board ids exist. A mute outlives leaving the Board (harmless, tiny).
create table public.notification_board_mutes (
  user_id uuid not null references auth.users (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  -- Serves the owner's reads, the dispatcher's per-recipient read and the auth.users cascade.
  primary key (user_id, board_id)
);

-- The primary key leads with user_id and cannot serve the boards cascade.
create index notification_board_mutes_board_id_idx on public.notification_board_mutes (board_id);

alter table public.notification_board_mutes enable row level security;

create policy "notification_board_mutes: owner reads" on public.notification_board_mutes
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notification_board_mutes: member mutes" on public.notification_board_mutes
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_board_member(board_id));

create policy "notification_board_mutes: owner unmutes" on public.notification_board_mutes
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.notification_board_mutes from public, anon, authenticated;
grant select, insert, delete on public.notification_board_mutes to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- board_push_windows (SA-M5): when an unlink deletes a due board_shot row, its created_at is kept here, so the
-- 30-minute window it opened survives the row and unlink + repost cannot buy a second push. Written only on that
-- delete, so the normal flow reads nothing here. One row per (recipient, Board): metadata, bounded by memberships.
-- RLS on and no grants: only the definer functions below read or write it.
create table private.board_push_windows (
  user_id uuid not null references auth.users (id) on delete cascade,
  board_id uuid not null references public.boards (id) on delete cascade,
  due_at timestamptz not null,
  -- Serves raise_notification's lookup and the upsert, and the auth.users cascade.
  primary key (user_id, board_id)
);

-- The primary key leads with user_id and cannot serve the boards cascade.
create index board_push_windows_board_id_idx on private.board_push_windows (board_id);

alter table private.board_push_windows enable row level security;
revoke all on private.board_push_windows from public, anon, authenticated;

-- raise_notification: the one writer. Skips a null actor and the recipient's own actions. push_due (DL-0058): a
-- board_shot is not due when a due board_shot for the same recipient and Board was created in the last 30 minutes,
-- pushed or not, or when such a row was unlinked inside that window (board_push_windows); rows that were not due do
-- not extend the window. Two Shots at the same instant can both be due (accepted, ADR 0041). Called only by the
-- trigger functions below, which run as owner.
create function private.raise_notification(
  p_recipient uuid, p_kind text, p_actor uuid, p_board_id uuid default null, p_shot_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_actor is null or p_recipient is null or p_recipient = p_actor then
    return;
  end if;
  insert into public.notifications (user_id, kind, actor_id, board_id, shot_id, push_due)
  values (
    p_recipient, p_kind, p_actor, p_board_id, p_shot_id,
    p_kind <> 'board_shot' or not exists (
      select 1 from public.notifications n
      where n.user_id = p_recipient
        and n.board_id = p_board_id
        and n.kind = 'board_shot'
        and n.push_due
        and n.created_at > pg_catalog.now() - interval '30 minutes'
    ) and not exists (
      select 1 from private.board_push_windows w
      where w.user_id = p_recipient
        and w.board_id = p_board_id
        and w.due_at > pg_catalog.now() - interval '30 minutes'
    )
  );
end;
$$;

revoke execute on function private.raise_notification(uuid, text, uuid, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- friendships (DL-0052, every transition of 20261018001442_friendships.sql):
--   insert pending                         -> friend_request to the addressee
--   update, requester changes, pending     -> friend_request to the new addressee (the decliner asks after a withdraw)
--   update to accepted from another status -> friend_accepted to the requester (respond or the mutual send)
--   decline, undo_decline (declined -> pending, same requester), the withdrawn resend (stays declined) -> nothing
--   delete, or withdrawn becoming true     -> delete the pair's friend rows, both directions
create function private.notify_friendship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_low uuid;
  v_high uuid;
begin
  if tg_op = 'DELETE' then
    v_low := old.user_low;
    v_high := old.user_high;
  elsif tg_op = 'UPDATE' and new.withdrawn and not old.withdrawn then
    v_low := new.user_low;
    v_high := new.user_high;
  elsif new.status = 'pending' and (tg_op = 'INSERT' or new.requester_id <> old.requester_id) then
    perform private.raise_notification(
      case when new.requester_id = new.user_low then new.user_high else new.user_low end, 'friend_request', v_uid
    );
    return null;
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status <> 'accepted' then
    perform private.raise_notification(new.requester_id, 'friend_accepted', v_uid);
    return null;
  else
    return null;
  end if;
  delete from public.notifications n
  where n.kind in ('friend_request', 'friend_accepted')
    and ((n.user_id = v_low and n.actor_id = v_high) or (n.user_id = v_high and n.actor_id = v_low));
  return null;
end;
$$;

-- Only the triggers call these; a trigger fires regardless of the writing role's execute privilege.
revoke execute on function private.notify_friendship() from public, anon, authenticated;

create trigger notify_friendship
  after insert or update or delete on public.friendships
  for each row execute function private.notify_friendship();

-- ---------------------------------------------------------------------------------------------------------------
-- board_invites: an insert notifies the invitee; any delete (accept, decline, cancel, join by code, unfriend) removes
-- that invitee's row for that Board. Re-inviting is a no-op in invite_to_board, so it inserts nothing.
create function private.notify_board_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications n
    where n.kind = 'board_invite' and n.user_id = old.invitee_id and n.board_id = old.board_id;
  else
    perform private.raise_notification(new.invitee_id, 'board_invite', (select auth.uid()), new.board_id);
  end if;
  return null;
end;
$$;

revoke execute on function private.notify_board_invite() from public, anon, authenticated;

create trigger notify_board_invite
  after insert or delete on public.board_invites
  for each row execute function private.notify_board_invite();

-- ---------------------------------------------------------------------------------------------------------------
-- shot_links: a Board link notifies every other current member, through create_shot and through a direct insert
-- (the insert policy already requires the caller to own the Shot and be able to post to the Board). Removing the link
-- (unlink, Shot delete, Board delete) deletes the rows for that Shot and Board, so a relink raises a fresh row and
-- never a duplicate.
create function private.notify_board_shot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member uuid;
begin
  if tg_op = 'DELETE' then
    -- Keep the window of a due row before it goes (SA-M5). The joins skip a Board or recipient that is being deleted
    -- in this statement (the cascade fires this trigger), whose window would fail its foreign key and is moot anyway.
    insert into private.board_push_windows (user_id, board_id, due_at)
    select n.user_id, n.board_id, max(n.created_at)
    from public.notifications n
    join public.boards b on b.id = n.board_id
    join auth.users u on u.id = n.user_id
    where n.kind = 'board_shot' and n.shot_id = old.shot_id and n.board_id = old.board_id and n.push_due
    group by n.user_id, n.board_id
    on conflict (user_id, board_id) do update
    set due_at = greatest(private.board_push_windows.due_at, excluded.due_at);
    delete from public.notifications n
    where n.kind = 'board_shot' and n.shot_id = old.shot_id and n.board_id = old.board_id;
    return null;
  end if;
  if v_uid is null then
    return null;
  end if;
  for v_member in
    select m.user_id from public.board_members m where m.board_id = new.board_id and m.user_id <> v_uid
  loop
    perform private.raise_notification(v_member, 'board_shot', v_uid, new.board_id, new.shot_id);
  end loop;
  return null;
end;
$$;

revoke execute on function private.notify_board_shot() from public, anon, authenticated;

create trigger notify_board_shot
  after insert on public.shot_links
  for each row when (new.board_id is not null) execute function private.notify_board_shot();

create trigger clear_board_shot_notifications
  after delete on public.shot_links
  for each row when (old.board_id is not null) execute function private.notify_board_shot();

-- ---------------------------------------------------------------------------------------------------------------
-- board_members: leaving or being removed deletes that Board's rows where the leaver is recipient or actor.
create function private.clear_board_member_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Keep the windows of the due rows that go (SA-M5), as the shot_links cleanup does, so leave + rejoin cannot buy a
  -- second push for the leaver or for the co-members of a leaving poster. Same joins, same reason.
  insert into private.board_push_windows (user_id, board_id, due_at)
  select n.user_id, n.board_id, max(n.created_at)
  from public.notifications n
  join public.boards b on b.id = n.board_id
  join auth.users u on u.id = n.user_id
  where n.kind = 'board_shot' and n.board_id = old.board_id and n.push_due
    and (n.user_id = old.user_id or n.actor_id = old.user_id)
  group by n.user_id, n.board_id
  on conflict (user_id, board_id) do update
  set due_at = greatest(private.board_push_windows.due_at, excluded.due_at);
  delete from public.notifications n
  where n.board_id = old.board_id and (n.user_id = old.user_id or n.actor_id = old.user_id);
  return null;
end;
$$;

revoke execute on function private.clear_board_member_notifications() from public, anon, authenticated;

create trigger clear_board_member_notifications
  after delete on public.board_members
  for each row execute function private.clear_board_member_notifications();

-- ---------------------------------------------------------------------------------------------------------------
-- my_notifications: the caller's rows, newest first, with names instead of ids. actor_name: Display name, then
-- Username (the ADR 0039 users.invalid rule), then 'A member' (ADR 0041). target_path matches src/app/(app) routes.
create function public.my_notifications()
returns table (
  id uuid, kind text, actor_name text, board_name text, target_path text, read_at timestamptz, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    n.id,
    n.kind,
    coalesce(
      p.display_name,
      case when pg_catalog.split_part(u.email, '@', 2) = 'users.invalid' then pg_catalog.split_part(u.email, '@', 1) end,
      'A member'
    ),
    b.name,
    case n.kind
      when 'board_invite' then '/boards'
      when 'board_shot' then '/boards/' || n.board_id::text
      else '/friends'
    end,
    n.read_at,
    n.created_at
  from public.notifications n
  left join auth.users u on u.id = n.actor_id
  left join public.profiles p on p.id = n.actor_id
  left join public.boards b on b.id = n.board_id
  where n.user_id = (select auth.uid())
  order by n.created_at desc, n.id;
$$;

-- mark_notifications_read: one of the caller's rows, or all of them when p_id is null. Invoker: the table's update
-- (read_at) grant and recipient policy already confine it, so a foreign id matches nothing. Keeps the first read time.
create function public.mark_notifications_read(p_id uuid default null)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.notifications n
  set read_at = pg_catalog.now()
  where n.user_id = (select auth.uid())
    and n.read_at is null
    and (p_id is null or n.id = p_id);
$$;

-- actor_username: for the N2 dispatcher's payload only (ADR 0041 operation 3); service role only.
create function public.actor_username(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when pg_catalog.split_part(u.email, '@', 2) = 'users.invalid' then pg_catalog.split_part(u.email, '@', 1) end
  from auth.users u
  where u.id = p_user_id;
$$;

-- Supabase's default privileges grant execute to anon and authenticated directly, so revoke from them by name.
revoke execute on function public.my_notifications() from public, anon;
revoke execute on function public.mark_notifications_read(uuid) from public, anon;
revoke execute on function public.actor_username(uuid) from public, anon, authenticated;
grant execute on function public.my_notifications() to authenticated;
grant execute on function public.mark_notifications_read(uuid) to authenticated;
grant execute on function public.actor_username(uuid) to service_role;
