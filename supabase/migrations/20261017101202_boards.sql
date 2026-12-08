-- B2 Boards schema (PRD 5, ADR 0036): boards, their members, Board codes and Bingo cells. Board membership is a new
-- privacy boundary: every read goes through the private definer helpers below, so "a non-member sees nothing" is
-- one function's truth table. Prompts on a Board are snapshots (ref + text, ADR 0030, G1): no foreign key to
-- prompts, so members never read the creator's decks.
-- Closed is derived, never stored by a job (DL-0046): closed_at set, or ends_at reached.
-- All four tables are new: additive only, nothing to backfill. Rollback = a later migration that drops the RPCs,
-- helpers and tables (and revokes usage on private from authenticated if nothing else needs it).
-- Every bound is mirrored in src/domains/challenges/domain/limits.ts and boards.ts (validateBoardSettings); change
-- both together. tests/fixtures/board-settings.ts pins the two against each other.

-- Policy helpers below live in private; a policy runs them as the querying role, which needs schema usage plus a
-- per-function execute grant. Every private function revokes execute from authenticated unless a policy or a CHECK
-- needs it (pinned by tests/db/board-rpcs.test.ts through public.private_function_privileges()).
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- CHECK helper for boards.deck_refs: a CHECK cannot hold a subquery. Every element is a deck slug or a user deck
-- uuid (1-100 characters, free tier) and no deck appears twice. Pure, so invoker.
create function private.valid_deck_refs(p_refs text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.bool_and(d is not null and pg_catalog.char_length(d) between 1 and 100), false)
    and pg_catalog.count(distinct d) = pg_catalog.count(*)
  from pg_catalog.unnest(p_refs) as d;
$$;

-- A CHECK runs with the writing role's execute privilege, and an update re-checks every CHECK: the owner closing a
-- board (update closed_at) evaluates it as authenticated.
revoke execute on function private.valid_deck_refs(text[]) from public, anon;
grant execute on function private.valid_deck_refs(text[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- boards: one row per Board. The mode CHECKs mirror validateBoardSettings (B1).
create table public.boards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60 and name ~ '\S'),
  template text not null check (template in ('plain', 'weekly', 'bingo', 'blind_swap')),
  target_mode text not null check (target_mode in ('same', 'separate', 'grid')),
  assign_mode text null check (assign_mode in ('spin', 'creator', 'self', 'swap')),
  shared_target_ref text null check (private.is_prompt_ref(shared_target_ref)),
  shared_target_text text null check (char_length(shared_target_text) <= 120 and shared_target_text ~ '\S'),
  extra_credit_ref text null check (private.is_prompt_ref(extra_credit_ref)),
  extra_credit_text text null check (char_length(extra_credit_text) <= 120 and extra_credit_text ~ '\S'),
  deck_refs text[] not null check (cardinality(deck_refs) between 1 and 11 and private.valid_deck_refs(deck_refs)),
  -- Distinct Prompts across the chosen decks, counted by the create action (built-in decks are content, not rows).
  -- A creator who lies through PostgREST only affects their own board (Blueprint, accepted risk).
  pool_size int not null check (pool_size > 0),
  grid_size smallint null check (grid_size in (3, 5)),
  shots_required smallint not null default 3 check (shots_required between 1 and 10),
  -- Display only (G8); it never closes the board.
  timer_minutes int null check (timer_minutes between 5 and 1440),
  -- created_at is the server's now() at insert and is not writable by users, so both end-date bounds are CHECKs.
  ends_at timestamptz null check (ends_at > created_at and ends_at <= created_at + interval '31 days'),
  closed_at timestamptz null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(shared_target_ref, shared_target_text) in (0, 2)),
  check (num_nonnulls(extra_credit_ref, extra_credit_text) in (0, 2)),
  -- template -> target mode: plain = same | separate, weekly = any, bingo = grid, blind_swap = separate.
  check (
    (template = 'plain' and target_mode in ('same', 'separate'))
    or template = 'weekly'
    or (template = 'bingo' and target_mode = 'grid')
    or (template = 'blind_swap' and target_mode = 'separate')
  ),
  -- An assign mode exactly in separate mode; swap exactly on Blind Swap.
  check ((target_mode = 'separate') = (assign_mode is not null)),
  check ((assign_mode is not distinct from 'swap') = (template = 'blind_swap')),
  -- A shared target exactly in same mode; a grid size exactly in grid mode, with enough Prompts to fill it.
  check ((target_mode = 'same') = (shared_target_ref is not null)),
  check ((target_mode = 'grid') = (grid_size is not null)),
  check (grid_size is null or pool_size >= grid_size * grid_size),
  -- Extra credit is a Weekly twist.
  check (extra_credit_ref is null or template = 'weekly')
);

alter table public.boards enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- board_members: who is on a Board. Targets are snapshots set by B5's set_member_target. No unique index on
-- target_ref: a repeat is allowed once the pool is exhausted (B5 enforces "no repeats while prompts remain").
create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  target_ref text null check (private.is_prompt_ref(target_ref)),
  target_text text null check (char_length(target_text) <= 120 and target_text ~ '\S'),
  modifier_ref text null check (private.is_prompt_ref(modifier_ref)),
  modifier_text text null check (char_length(modifier_text) <= 120 and modifier_text ~ '\S'),
  target_source text null check (target_source in ('spin', 'creator', 'self', 'swap')),
  joined_at timestamptz not null default now(),
  -- Serves is_board_member (board_id, user_id), the per-board member count and the board cascade.
  primary key (board_id, user_id),
  check (num_nonnulls(target_ref, target_text) in (0, 2)),
  check (num_nonnulls(modifier_ref, modifier_text) in (0, 2))
);

alter table public.board_members enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- board_codes: the join secret (DL-0045), in its own table because column grants are per role, not per user: a
-- code column on boards would be readable by every member. 80 CSPRNG bits as hex; only the RPCs below write it.
create table public.board_codes (
  board_id uuid primary key references public.boards (id) on delete cascade,
  -- The unique index serves join_board's lookup.
  code text not null unique check (code ~ '^[0-9a-f]{20}$'),
  created_at timestamptz not null default now()
);

alter table public.board_codes enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- board_cells: a Bingo card, written only by create_board. unique (id, board_id) is the target of B3's composite
-- foreign key from shot_links, so a link can never point at a cell of another board.
create table public.board_cells (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  position smallint not null check (position between 0 and 24),
  prompt_ref text not null check (private.is_prompt_ref(prompt_ref)),
  prompt_text text not null check (char_length(prompt_text) <= 120 and prompt_text ~ '\S'),
  -- Leads with board_id: serves the member read (in grid order) and the board cascade.
  unique (board_id, position),
  unique (board_id, prompt_ref),
  unique (id, board_id)
);

alter table public.board_cells enable row level security;

-- The open-board cap count in create_board and the user cascade.
create index boards_owner_id_idx on public.boards (owner_id);

-- ---------------------------------------------------------------------------------------------------------------
-- Membership helpers. Security definer so a board_members policy can ask about board_members without recursing,
-- and so the answer is every row, independent of the caller's select policy. auth.uid() is read inside; callers pass
-- only the board id.
create function private.is_board_member(p_board_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.board_members m
    where m.board_id = p_board_id and m.user_id = (select auth.uid())
  );
$$;

create function private.is_board_owner(p_board_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.boards b
    where b.id = p_board_id and b.owner_id = (select auth.uid())
  );
$$;

-- DL-0046: open = not closed by the creator and the end date (if any) not reached. B3's posting check reuses it.
create function private.board_is_open(p_board_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.boards b
    where b.id = p_board_id and b.closed_at is null and (b.ends_at is null or b.ends_at > pg_catalog.now())
  );
$$;

-- Policies run these as the querying role, so authenticated needs execute; anon has no policy on these tables.
revoke execute on function private.is_board_member(uuid) from public, anon;
revoke execute on function private.is_board_owner(uuid) from public, anon;
revoke execute on function private.board_is_open(uuid) from public, anon;
grant execute on function private.is_board_member(uuid) to authenticated;
grant execute on function private.is_board_owner(uuid) to authenticated;
grant execute on function private.board_is_open(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Policies and grants. Writes go through the definer RPCs below; the only direct write is the owner setting
-- closed_at on an open board.

create policy "boards: members read" on public.boards
  for select to authenticated
  using (private.is_board_member(id));

-- Close only: the row must be open before and closed after, so a closed board cannot be reopened.
create policy "boards: owner closes while open" on public.boards
  for update to authenticated
  using (owner_id = (select auth.uid()) and private.board_is_open(id))
  with check (owner_id = (select auth.uid()) and closed_at is not null);

-- No insert policy (create_board) and no delete policy (a board is closed, not deleted).
revoke all on public.boards from anon, authenticated;
grant select on public.boards to authenticated;
grant update (closed_at) on public.boards to authenticated;

create policy "board_members: members read" on public.board_members
  for select to authenticated
  using (private.is_board_member(board_id));

-- No insert (join_board), update (B5's set_member_target) or delete (remove_board_member) policy.
revoke all on public.board_members from anon, authenticated;
grant select on public.board_members to authenticated;

create policy "board_codes: owner reads" on public.board_codes
  for select to authenticated
  using (private.is_board_owner(board_id));

-- No write policy, not even for the owner: a chosen code would not be CSPRNG. regenerate_board_code is the only way.
revoke all on public.board_codes from anon, authenticated;
grant select on public.board_codes to authenticated;

create policy "board_cells: members read" on public.board_cells
  for select to authenticated
  using (private.is_board_member(board_id));

-- No write policy: create_board writes the card once.
revoke all on public.board_cells from anon, authenticated;
grant select on public.board_cells to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- The creator is the board's first member, for every insert path.
create function private.add_board_creator_as_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.board_members (board_id, user_id) values (new.id, new.owner_id);
  return new;
end;
$$;

-- Only the trigger calls it; a trigger fires regardless of the inserting role's execute privilege.
revoke execute on function private.add_board_creator_as_member() from public, anon, authenticated;

create trigger add_board_creator_as_member
  after insert on public.boards
  for each row execute function private.add_board_creator_as_member();

-- ---------------------------------------------------------------------------------------------------------------
-- RPCs. Each is security definer with an empty search_path, reads auth.uid() itself and takes no owner argument.
-- Errors: 42501 for "not allowed" (same for a board that does not exist), 23514 for bounds, 53400 for caps,
-- P0001 'board_code_invalid' for every join failure (DL-0045), P0001 'board_owner_cannot_leave'.

-- Creates a board, its code and (grid mode) its cells. p_settings keys are the snake_case columns; only the keys
-- listed in the record type are read, so id, owner_id, closed_at and created_at cannot be smuggled in.
-- p_cells is [{ ref, text }] in grid order; positions come from the array order.
create function public.create_board(p_settings jsonb, p_cells jsonb default '[]')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_board public.boards;
  v_cells jsonb := coalesce(p_cells, '[]'::jsonb);
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- 20 open boards per creator (G7, MAX_OPEN_BOARDS_PER_OWNER). The lock serialises one creator's inserts so the
  -- cap is exact.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('boards'), pg_catalog.hashtext(v_uid::text));
  if (
    select count(*) from public.boards b
    where b.owner_id = v_uid and b.closed_at is null and (b.ends_at is null or b.ends_at > pg_catalog.now())
  ) >= 20 then
    raise exception 'board limit exceeded: 20 open boards per user' using errcode = '53400';
  end if;

  insert into public.boards (
    owner_id, name, template, target_mode, assign_mode, shared_target_ref, shared_target_text, extra_credit_ref,
    extra_credit_text, deck_refs, pool_size, grid_size, shots_required, timer_minutes, ends_at
  )
  select
    v_uid, s.name, s.template, s.target_mode, s.assign_mode, s.shared_target_ref, s.shared_target_text,
    s.extra_credit_ref, s.extra_credit_text, s.deck_refs, s.pool_size, s.grid_size, coalesce(s.shots_required, 3),
    s.timer_minutes, s.ends_at
  from pg_catalog.jsonb_to_record(p_settings) as s (
    name text, template text, target_mode text, assign_mode text, shared_target_ref text, shared_target_text text,
    extra_credit_ref text, extra_credit_text text, deck_refs text[], pool_size int, grid_size smallint,
    shots_required smallint, timer_minutes int, ends_at timestamptz
  )
  returning * into v_board;

  -- A grid board gets exactly grid_size^2 cells (at most 25, G7); any other board gets none.
  if pg_catalog.jsonb_array_length(v_cells) <> coalesce(v_board.grid_size * v_board.grid_size, 0) then
    raise exception 'cells must fill the grid exactly' using errcode = '23514';
  end if;
  insert into public.board_cells (board_id, position, prompt_ref, prompt_text)
  select v_board.id, (c.ord - 1)::smallint, c.cell ->> 'ref', c.cell ->> 'text'
  from pg_catalog.jsonb_array_elements(v_cells) with ordinality as c (cell, ord);

  -- ponytail: an 80-bit collision fails the unique index and the creator retries; not worth a retry loop.
  insert into public.board_codes (board_id, code)
  values (v_board.id, pg_catalog.encode(extensions.gen_random_bytes(10), 'hex'));

  return v_board.id;
end;
$$;

-- What a code would let the caller join: the board id and name, or no row. A row only when join_board would succeed
-- for the caller, so a preview never tells "exists but closed or full" apart from "wrong code".
create function public.join_board_preview(p_code text)
returns table (board_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.name
  from public.board_codes c
  join public.boards b on b.id = c.board_id
  where c.code = p_code
    and (select auth.uid()) is not null
    and private.board_is_open(b.id)
    and (
      exists (select 1 from public.board_members m where m.board_id = b.id and m.user_id = (select auth.uid()))
      or (select count(*) from public.board_members m where m.board_id = b.id) < 12
    );
$$;

-- Joins the caller to the board the code belongs to; idempotent for a member. Every failure (wrong, regenerated,
-- closed, full) is the same error (DL-0045), checked before anything about the board is revealed.
-- The lookup is an index equality on an 80-bit random secret, so no constant-time compare is needed.
-- B5 adds "swap started" to the failures when board_swaps exists.
create function public.join_board(p_code text)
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
  if v_board is null then
    raise exception 'board_code_invalid' using errcode = 'P0001';
  end if;
  -- Serialises joins per board so the 12-member cap (G7, MAX_BOARD_MEMBERS) is exact.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('board_members'), pg_catalog.hashtext(v_board::text));
  if not private.board_is_open(v_board) then
    raise exception 'board_code_invalid' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.board_members m where m.board_id = v_board and m.user_id = v_uid) then
    return v_board;
  end if;
  if (select count(*) from public.board_members m where m.board_id = v_board) >= 12 then
    raise exception 'board_code_invalid' using errcode = 'P0001';
  end if;
  insert into public.board_members (board_id, user_id) values (v_board, v_uid);
  return v_board;
end;
$$;

-- The owner replaces the code; the old one stops working at once.
create function public.regenerate_board_code(p_board_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not private.is_board_owner(p_board_id) then
    raise exception 'not the board owner' using errcode = '42501';
  end if;
  update public.board_codes c
  set code = pg_catalog.encode(extensions.gen_random_bytes(10), 'hex'), created_at = pg_catalog.now()
  where c.board_id = p_board_id
  returning c.code into v_code;
  return v_code;
end;
$$;

-- The owner removes another member, or a member removes themselves (Leave, G12). The creator cannot leave.
create function public.remove_board_member(p_board_id uuid, p_user_id uuid)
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
  -- B3 (G3, G12): when shot_links.board_id exists, delete the removed member's links to this board here, in the same
  -- transaction, so their Shots leave the wall with them.
  delete from public.board_members m where m.board_id = p_board_id and m.user_id = p_user_id;
  -- DL-0045: a member the owner removed still holds the link, so the owner's removal rotates the code exactly as
  -- regenerate_board_code does. Leave keeps the code, so a member who left can rejoin with the link they have.
  if p_user_id is distinct from v_uid then
    update public.board_codes c
    set code = pg_catalog.encode(extensions.gen_random_bytes(10), 'hex'), created_at = pg_catalog.now()
    where c.board_id = p_board_id;
  end if;
end;
$$;

-- The owner closes the board; closing again keeps the first closed_at.
create function public.close_board(p_board_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_board_owner(p_board_id) then
    raise exception 'not the board owner' using errcode = '42501';
  end if;
  update public.boards b set closed_at = coalesce(b.closed_at, pg_catalog.now()) where b.id = p_board_id;
end;
$$;

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.create_board(jsonb, jsonb) from public, anon;
revoke execute on function public.join_board_preview(text) from public, anon;
revoke execute on function public.join_board(text) from public, anon;
revoke execute on function public.regenerate_board_code(uuid) from public, anon;
revoke execute on function public.remove_board_member(uuid, uuid) from public, anon;
revoke execute on function public.close_board(uuid) from public, anon;
grant execute on function public.create_board(jsonb, jsonb) to authenticated;
grant execute on function public.join_board_preview(text) to authenticated;
grant execute on function public.join_board(text) to authenticated;
grant execute on function public.regenerate_board_code(uuid) to authenticated;
grant execute on function public.remove_board_member(uuid, uuid) to authenticated;
grant execute on function public.close_board(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Audit of the private schema now that authenticated has usage on it: which functions each API role can execute.
-- Read by tests/db/board-rpcs.test.ts to prove no trigger function is executable; service role only. Reads the
-- catalog, no table data.
create function public.private_function_privileges()
returns table (function_name text, is_trigger boolean, authenticated_can_execute boolean, anon_can_execute boolean)
language sql
stable
set search_path = ''
as $$
  select
    p.proname::text,
    p.prorettype = 'pg_catalog.trigger'::pg_catalog.regtype,
    pg_catalog.has_function_privilege('authenticated', p.oid, 'execute'),
    pg_catalog.has_function_privilege('anon', p.oid, 'execute')
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private'
  order by 1;
$$;

revoke execute on function public.private_function_privileges() from public, anon, authenticated;
grant execute on function public.private_function_privileges() to service_role;
