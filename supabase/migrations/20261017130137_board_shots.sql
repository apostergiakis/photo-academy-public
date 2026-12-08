-- B3 Board Shots (Blueprint 261016g, ADR 0036, DL-0048). A shot_links row now targets exactly one of an assignment, a
-- spin or a Board (board_id), optionally a Bingo cell of that Board (board_cell_id). Members of a Board read every Shot
-- linked to it, private or shared, hidden from Everyone or not.
-- Expand-only: production shot_links holds rows. Nothing is rewritten or deleted. Existing rows get board_id and
-- board_cell_id null, so they pass the widened one-target CHECK unchanged (adding it validates every row).
-- Deploy order: this migration ships before the app code that sends board links. Old code keeps working because
-- create_shot keeps its signature and accepts the earlier p_links shapes.
-- Locks: one transaction. The first alter table takes ACCESS EXCLUSIVE on shot_links until commit; the foreign keys
-- take SHARE ROW EXCLUSIVE on boards and board_cells (blocks their writes, not reads). lock_timeout makes it fail fast
-- and leave nothing applied rather than queue behind a long transaction. Safe to retry.
-- Rollback (fix forward): a later migration drops "shots: board members read", deletes the board links, drops
-- board_id, board_cell_id, their CHECK, unique index and index, restores the two-target CHECK, the S5 insert policy and
-- the S5 bodies of create_shot and enforce_link_limit, the B2 body of remove_board_member, and drops the two helpers.

select pg_catalog.set_config('lock_timeout', '5s', true);

-- ---------------------------------------------------------------------------------------------------------------
-- Shape.
-- A deleted Board (account delete or service-role cleanup; Boards are closed, never deleted by users) takes its links,
-- never the Shot.
alter table public.shot_links add column board_id uuid null references public.boards (id) on delete cascade;

-- The composite key makes a cell of another Board impossible (23503). MATCH SIMPLE: a null cell skips the check.
-- Cells die only with their Board, so the cascade never removes a link the board_id cascade would keep.
-- ponytail: no index on board_cell_id; the cell cascade runs only on a Board delete (at most 25 cells), so a scan is
-- fine at free-tier size. Add one if Board deletes become routine.
alter table public.shot_links add column board_cell_id uuid null;
alter table public.shot_links add constraint shot_links_board_cell_fkey
  foreign key (board_cell_id, board_id) references public.board_cells (id, board_id) on delete cascade;

-- Exactly one target. An element with two or none fails with 23514.
alter table public.shot_links drop constraint shot_links_one_target_check;
alter table public.shot_links add constraint shot_links_one_target_check
  check (pg_catalog.num_nonnulls(assignment_slug, spin_id, board_id) = 1);

-- A cell belongs to a Board link; without this an assignment link could carry a dangling cell (the FK skips it).
alter table public.shot_links add constraint shot_links_board_cell_needs_board_check
  check (board_cell_id is null or board_id is not null);

-- One link per Shot and Board, with or without a cell. Partial, so assignment and spin links cost no index space. It
-- is the on conflict arbiter for board links in create_shot.
create unique index shot_links_shot_id_board_id_key on public.shot_links (shot_id, board_id) where board_id is not null;

-- The board wall, the boards cascade and remove_board_member's delete all filter by board_id; the unique index above
-- leads with shot_id and cannot serve them.
create index shot_links_board_id_idx on public.shot_links (board_id) where board_id is not null;

-- The auth.users cascade on board_members; the primary key leads with board_id and cannot serve it.
create index board_members_user_id_idx on public.board_members (user_id);

-- Same column grants as the other columns: select and insert, no update (a link is never moved). Nothing for anon.
-- DL-0048: anyone who can read the Shot (owner, a member, Everyone for a shared Shot) sees the opaque board uuid.
grant select (board_id, board_cell_id), insert (board_id, board_cell_id) on public.shot_links to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Helpers. Security definer with an empty search_path: they read board_members and shot_links as the table owner,
-- independent of the caller's policies, so a shots policy can use them without recursing through
-- "shot_links: readers of the shot read" (the data-model recursion trap). auth.uid() is read inside; callers pass
-- only ids.

-- The caller may link a Shot to this Board: a member of it, and the Board is open (DL-0046: closed or ended is not).
-- Volatile because of the row lock: FOR KEY SHARE on the caller's membership row makes a concurrent
-- remove_board_member wait for this insert to commit, so its link delete (which runs after the member delete) sees
-- the new link. Without it a post racing a removal could leave the removed member's Shot on the wall.
create function private.can_post_to_board(p_board_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from public.board_members m
  where m.board_id = p_board_id and m.user_id = (select auth.uid())
  for key share;
  return found and private.board_is_open(p_board_id);
end;
$$;

-- The caller is a member of some Board this Shot is linked to. Reading is membership only, never "open": members
-- keep reading a closed Board's Shots.
create function private.shot_on_my_board(p_shot_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shot_links l
    join public.board_members m on m.board_id = l.board_id
    where l.shot_id = p_shot_id and m.user_id = (select auth.uid())
  );
$$;

-- Policies run these as the querying role. Both are pinned in tests/db/board-rpcs.test.ts.
revoke execute on function private.can_post_to_board(uuid) from public, anon;
revoke execute on function private.shot_on_my_board(uuid) from public, anon;
grant execute on function private.can_post_to_board(uuid) to authenticated;
grant execute on function private.shot_on_my_board(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Board members read the Board's Shots (ADR 0036): private or shared, and is_hidden is ignored, so a report never
-- hides a Shot from its Board. A separate permissive policy; the owner, Everyone and admin policies are untouched.
-- Only the definer helper, no shot_links subquery, so shot_links' select policy (which reads shots) cannot recurse.
-- shot_notes, shot_pairs and reactions have owner-only or Everyone-only policies that never consult shot visibility
-- alone, so this policy opens none of them.
create policy "shots: board members read" on public.shots
  for select to authenticated
  using (private.shot_on_my_board(id));

-- ---------------------------------------------------------------------------------------------------------------
-- Insert policy: the S5 rule, plus a board link needs a Board the caller may post to. Lives in RLS, not only in
-- create_shot, because a JWT can insert straight through PostgREST. A Board the caller is not in, a closed or ended
-- one, or one that does not exist all answer 42501 before the foreign key, so nothing about other Boards leaks.
drop policy "shot_links: shot owner inserts" on public.shot_links;
create policy "shot_links: shot owner inserts" on public.shot_links
  for insert to authenticated
  with check (
    exists (
      select 1 from public.shots s where s.id = shot_links.shot_id and s.owner_id = (select auth.uid())
    )
    and (
      shot_links.spin_id is null
      or exists (
        select 1 from public.spins sp where sp.id = shot_links.spin_id and sp.owner_id = (select auth.uid())
      )
    )
    and (shot_links.board_id is null or private.can_post_to_board(shot_links.board_id))
  );

-- ---------------------------------------------------------------------------------------------------------------
-- Link cap: the S5 body, except "this row already exists" also compares board_id. Without it every board link would
-- match any assignment-less, spin-less row and skip the cap. The cell is not compared: the unique index is per
-- (shot_id, board_id), so a second link to the same Board adds no row whatever its cell. All kinds share the cap of 10.
create or replace function private.enforce_link_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A missing shot gives a null owner, which is foreign too: RLS (or the FK) rejects it.
  if pg_catalog.current_setting('role', true) = 'authenticated' and (
    select s.owner_id from public.shots s where s.id = new.shot_id
  ) is distinct from auth.uid() then
    return new; -- RLS rejects it (42501)
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('shot_links'), pg_catalog.hashtext(new.shot_id::text));
  -- An existing link to the same target adds no row (unique violation or on conflict do nothing), so a create_shot
  -- retry at 10 links must not hit the cap.
  if exists (
    select 1 from public.shot_links l
    where l.shot_id = new.shot_id
      and l.assignment_slug is not distinct from new.assignment_slug
      and l.spin_id is not distinct from new.spin_id
      and l.board_id is not distinct from new.board_id
  ) then
    return new;
  end if;
  -- Earlier rows of the same statement are counted, so a bulk insert of 11 fails as a whole.
  if (select count(*) from public.shot_links l where l.shot_id = new.shot_id) >= 10 then
    raise exception 'link limit exceeded: 10 links per shot'
      using errcode = '53400';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- create_shot: the same 10 arguments as S5, so create or replace keeps its execute grants and adds no overload.
-- p_links elements: {assignment_slug, techniques}, {spin_id} or {board_id, board_cell_id?}. Extra keys are ignored.
-- PB001: a board_id the caller may not post to (not a member, closed, ended or nonexistent). One fixed message with
-- no board detail, so it is not a membership oracle. The raise rolls back the Shot insert, so the client retries the
-- post without the board link (G9).
-- Routing: an element with a board_id and no spin_id goes to the board insert, carrying assignment_slug so an
-- assignment+board element fails the one-target CHECK (23514); a spin element carries board_id for the same reason.
-- A cell of another Board fails the composite foreign key (23503) after the PB001 check, which comes first.
create or replace function public.create_shot(
  p_id uuid,
  p_device_type text,
  p_taken_at timestamptz,
  p_aperture numeric,
  p_shutter text,
  p_iso int,
  p_focal_mm numeric,
  p_lens text,
  p_is_shared boolean default false,
  p_links jsonb default '[]'
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_links jsonb := coalesce(p_links, '[]'::jsonb);
begin
  insert into public.shots (id, owner_id, taken_at, device_type, aperture, shutter, iso, focal_mm, lens, is_shared)
  values (
    p_id, (select auth.uid()), p_taken_at, p_device_type, p_aperture, p_shutter, p_iso, p_focal_mm, p_lens,
    coalesce(p_is_shared, false)
  )
  on conflict (id) do nothing;

  -- On a conflict nothing was inserted, so do not trust the insert's with check alone: the shot must be the
  -- caller's before any link is added to it.
  if not exists (select 1 from public.shots s where s.id = p_id and s.owner_id = (select auth.uid())) then
    raise exception 'shot % is not owned by the caller', p_id using errcode = '42501';
  end if;

  -- Invoker: the spins select policy applies as well, so a foreign spin is invisible here.
  if exists (
    select 1 from pg_catalog.jsonb_to_recordset(v_links) as l (spin_id uuid)
    where l.spin_id is not null
      and not exists (
        select 1 from public.spins sp where sp.id = l.spin_id and sp.owner_id = (select auth.uid())
      )
  ) then
    raise exception 'spin not found or not yet synced' using errcode = 'SP001';
  end if;

  if exists (
    select 1 from pg_catalog.jsonb_to_recordset(v_links) as l (board_id uuid)
    where l.board_id is not null and not private.can_post_to_board(l.board_id)
  ) then
    raise exception 'board not open to this post' using errcode = 'PB001';
  end if;

  insert into public.shot_links (shot_id, assignment_slug, techniques, board_cell_id)
  select p_id, l.assignment_slug, coalesce(l.techniques, '{}'), l.board_cell_id
  from pg_catalog.jsonb_to_recordset(v_links)
    as l (assignment_slug text, techniques text[], spin_id uuid, board_id uuid, board_cell_id uuid)
  where l.spin_id is null and l.board_id is null
  on conflict (shot_id, assignment_slug) do nothing;

  insert into public.shot_links (shot_id, assignment_slug, techniques, spin_id, board_id)
  select p_id, l.assignment_slug, coalesce(l.techniques, '{}'), l.spin_id, l.board_id
  from pg_catalog.jsonb_to_recordset(v_links)
    as l (assignment_slug text, techniques text[], spin_id uuid, board_id uuid)
  where l.spin_id is not null
  on conflict (shot_id, spin_id) where spin_id is not null do nothing;

  insert into public.shot_links (shot_id, assignment_slug, techniques, board_id, board_cell_id)
  select p_id, l.assignment_slug, coalesce(l.techniques, '{}'), l.board_id, l.board_cell_id
  from pg_catalog.jsonb_to_recordset(v_links)
    as l (assignment_slug text, techniques text[], spin_id uuid, board_id uuid, board_cell_id uuid)
  where l.board_id is not null and l.spin_id is null
  on conflict (shot_id, board_id) where board_id is not null do nothing;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- remove_board_member: the B2 body plus G3/G12. The removed member's links to this Board are deleted in the same
-- transaction, for the owner's removal and for Leave alike, so their Shots leave the wall at once; the Shots and their
-- other links stay. The member row goes first: a concurrent post holds FOR KEY SHARE on it (can_post_to_board), so
-- this waits for that post to commit and the link delete, a new statement, then sees its link.
-- Same signature, so create or replace keeps the B2 execute grants.
create or replace function public.remove_board_member(p_board_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner uuid;
begin
  select b.owner_id into v_owner from public.boards b where b.id = p_board_id;
  if v_uid is null or not private.is_board_member(p_board_id) or (p_user_id is distinct from v_uid and v_owner <> v_uid) then
    raise exception 'not allowed to remove this member' using errcode = '42501';
  end if;
  if p_user_id = v_owner then
    raise exception 'board_owner_cannot_leave' using errcode = 'P0001';
  end if;
  delete from public.board_members m where m.board_id = p_board_id and m.user_id = p_user_id;
  delete from public.shot_links l
  using public.shots s
  where l.board_id = p_board_id and s.id = l.shot_id and s.owner_id = p_user_id;
  -- DL-0045: a member the owner removed still holds the link, so the owner's removal rotates the code exactly as
  -- regenerate_board_code does. Leave keeps the code, so a member who left can rejoin with the link they have.
  if p_user_id is distinct from v_uid then
    update public.board_codes c
    set code = pg_catalog.encode(extensions.gen_random_bytes(10), 'hex'), created_at = pg_catalog.now()
    where c.board_id = p_board_id;
  end if;
end;
$$;
