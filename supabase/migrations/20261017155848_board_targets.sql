-- B5 Targets, Blind Swap and member names (Blueprint 261016g, contract b5-contract.md incl. Rework R1, DL-0049).
-- board_prompts: the Board's pool snapshot, the only source of target text. board_swaps: who spins for whom on a
-- Blind Swap Board; each spinner reads only their own row (G4: who spun your target is never shown, not even to the
-- creator). set_member_target is the only writer of board_members targets, start_swap the only writer of board_swaps
-- and boards.swap_started_at. profiles.display_name is read by co-members only through board_member_names; profiles
-- stay owner-only.
-- Expand-only: two new tables, two new nullable columns (no default, no backfill, no row rewritten), new functions and
-- the B2 bodies of join_board / join_board_preview with the swap-started failure. Old app code keeps working.
-- Rollback (fix forward): a later migration drops set_board_pool, set_member_target, start_swap, board_member_names,
-- board_swaps, board_prompts and boards.swap_started_at, restores the B2 bodies of join_board and join_board_preview
-- and the B3 body of remove_board_member,
-- and drops profiles.display_name (contract step, a later PR once no code reads it).

select pg_catalog.set_config('lock_timeout', '5s', true);

-- ---------------------------------------------------------------------------------------------------------------
-- profiles.display_name (G5, Community E3b not built). The action trims; the CHECK rejects anything untrimmed, so the
-- database never stores a name the action would not produce. Mirrored in identity/domain/display-name.ts.
-- "You" and "Member N" are the labels the page renders for the viewer and for unnamed members, so nobody may claim
-- them (case-insensitive, as parseDisplayName).
alter table public.profiles add column display_name text null check (
  char_length(display_name) between 1 and 30
  and display_name !~ '[[:cntrl:]]'
  and display_name !~ '^\s|\s$'
  and display_name !~* '^(you|member( [0-9]+)?)$'
  -- Unicode format characters (soft hyphen, zero-width, bidi controls, BOM): the parser rejects \p{Cf}; this is the
  -- same rule for a direct PostgREST update.
  and display_name !~ '[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]'
);

-- The owner reads and edits their own (owner-only row policies). Co-members read it only via board_member_names.
grant select (display_name), update (display_name) on public.profiles to authenticated;

-- boards.swap_started_at: when the owner started the Blind Swap; set only by start_swap. Members read it through the
-- existing "boards: members read" policy and table-level select grant (a member reads only their own board_swaps row,
-- so the page needs it to show "swap started"). Not writable: boards grants update (closed_at) only. Also the
-- swap-started test in join_board / join_board_preview, so a member removed after the start (whose pairs cascade
-- away) does not reopen joining.
alter table public.boards add column swap_started_at timestamptz null;

-- ---------------------------------------------------------------------------------------------------------------
-- board_swaps: one row per member of a started Blind Swap. The composite keys tie both people to the Board's members,
-- so removing a member removes the pairs they are in.
create table public.board_swaps (
  board_id uuid not null references public.boards (id) on delete cascade,
  spinner_id uuid not null,
  member_id uuid not null,
  created_at timestamptz not null default now(),
  -- Serves the member cascade (board_id, member_id), set_member_target's spinner lookup and the "swap started" test.
  primary key (board_id, member_id),
  -- Each member spins exactly once; serves the spinner cascade.
  unique (board_id, spinner_id),
  check (spinner_id <> member_id),
  foreign key (board_id, spinner_id) references public.board_members (board_id, user_id) on delete cascade,
  foreign key (board_id, member_id) references public.board_members (board_id, user_id) on delete cascade
);

alter table public.board_swaps enable row level security;

create policy "board_swaps: spinner reads own" on public.board_swaps
  for select to authenticated
  using (spinner_id = (select auth.uid()));

-- No insert, update or delete policy: start_swap writes the pairs once.
revoke all on public.board_swaps from anon, authenticated;
grant select on public.board_swaps to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- board_prompts: the Board's pool snapshot (Rework R1, M1). Drawn targets come from it and a creator-set target must
-- be in it, so a target's text is never caller-supplied. Written once by set_board_pool, read by members.
-- Free tier: at most 2000 rows per Board (built-in pools are a few hundred), deleted with the Board.
create table public.board_prompts (
  board_id uuid not null references public.boards (id) on delete cascade,
  ref text not null check (private.is_prompt_ref(ref)),
  text text not null check (char_length(text) <= 120 and text ~ '\S'),
  -- Serves the member read, the draw, the creator's "ref in pool" lookup and the board cascade.
  primary key (board_id, ref)
);

alter table public.board_prompts enable row level security;

create policy "board_prompts: members read" on public.board_prompts
  for select to authenticated
  using (private.is_board_member(board_id));

-- No write policy: set_board_pool writes the snapshot once.
revoke all on public.board_prompts from anon, authenticated;
grant select on public.board_prompts to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Board row lock. set_board_pool, set_member_target, start_swap and join_board take FOR NO KEY UPDATE on the Board row,
-- so a join cannot slip in between start_swap's member read and its insert, joins stay serialised for the 12-member
-- cap, and two draws cannot pick the same free ref. NO KEY UPDATE does not block the FOR KEY SHARE that foreign key
-- inserts (board_members, shot_links) take on the same row.

-- The owner snapshots the Board's pool once: p_prompts = [{"ref", "text"}], 1..2000, distinct refs, the board_members
-- ref/text CHECKs. Sets boards.pool_size to the count. 42501 not the owner or the Board is not open (closed or ended,
-- as set_member_target); P0001 pool_set if a pool exists; 23514 bad input. createBoardAction calls it right after create_board with the resolved built-in pool.
create function public.set_board_pool(p_board_id uuid, p_prompts jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if (select auth.uid()) is null or not private.is_board_owner(p_board_id) then
    raise exception 'not the board owner' using errcode = '42501';
  end if;
  perform 1 from public.boards b where b.id = p_board_id for no key update;
  if not private.board_is_open(p_board_id) then
    raise exception 'not the board owner' using errcode = '42501';
  end if;
  if exists (select 1 from public.board_prompts p where p.board_id = p_board_id) then
    raise exception 'pool_set' using errcode = 'P0001';
  end if;
  if p_prompts is null or pg_catalog.jsonb_typeof(p_prompts) <> 'array' then
    raise exception 'prompts must be an array of {ref, text}' using errcode = '23514';
  end if;
  v_count := pg_catalog.jsonb_array_length(p_prompts);
  if v_count not between 1 and 2000 or not (
    select pg_catalog.bool_and(
        pg_catalog.jsonb_typeof(e) = 'object' and e ->> 'ref' is not null and e ->> 'text' is not null
      )
      and pg_catalog.count(distinct e ->> 'ref') = pg_catalog.count(*)
    from pg_catalog.jsonb_array_elements(p_prompts) e
  ) then
    raise exception 'prompts must be 1 to 2000 {ref, text} with distinct refs' using errcode = '23514';
  end if;
  insert into public.board_prompts (board_id, ref, text)
  select p_board_id, e ->> 'ref', e ->> 'text' from pg_catalog.jsonb_array_elements(p_prompts) e;
  update public.boards b set pool_size = v_count where b.id = p_board_id;
end;
$$;

-- Sets one member's target from the pool snapshot. p_ref is the creator's pick (creator mode) and must be null for
-- drawn sources (spin, self, swap), where this function draws. Errors per the B5 contract (Rework R1):
-- 42501 not signed in, caller not a member, Board not open (closed or ended), not separate mode, p_source not the
--   Board's assign mode, p_member_id not a member, or the source rule does not allow the caller (one error for all);
-- P0001 target_locked: owner rule (creator, spin by the owner) once the member has a board Shot; member rule (self,
--   swap, spin by the member) once the member has a target;
-- P0001 pool_empty: drawn source and the Board has no pool snapshot;
-- 23514 creator ref not in the pool, or any ref on a drawn source.
create function public.set_member_target(p_board_id uuid, p_member_id uuid, p_source text, p_ref text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_board public.boards;
  v_current text;
  v_allowed boolean;
  v_ref text;
  v_text text;
begin
  if v_uid is null or not private.is_board_member(p_board_id) then
    raise exception 'not allowed to set this target' using errcode = '42501';
  end if;
  select b.* into v_board from public.boards b where b.id = p_board_id for no key update;
  if not private.board_is_open(p_board_id)
    or v_board.target_mode <> 'separate'
    or p_source is distinct from v_board.assign_mode then
    raise exception 'not allowed to set this target' using errcode = '42501';
  end if;
  select m.target_ref into v_current
  from public.board_members m where m.board_id = p_board_id and m.user_id = p_member_id;
  if not found then
    raise exception 'not allowed to set this target' using errcode = '42501';
  end if;

  v_allowed := case p_source
    when 'creator' then v_board.owner_id = v_uid
    when 'spin' then v_board.owner_id = v_uid or v_uid = p_member_id
    when 'self' then v_uid = p_member_id
    when 'swap' then exists (
      select 1 from public.board_swaps s
      where s.board_id = p_board_id and s.member_id = p_member_id and s.spinner_id = v_uid
    )
    else false
  end;
  if not v_allowed then
    raise exception 'not allowed to set this target' using errcode = '42501';
  end if;

  if p_source = 'creator' or (p_source = 'spin' and v_board.owner_id = v_uid) then
    -- ponytail: a first board Shot committing in parallel with this edit can slip past; posting does not take the
    -- board lock. The edit lands a moment before the Shot, which is the same outcome as editing just before posting.
    if exists (
      select 1 from public.shot_links l join public.shots s on s.id = l.shot_id
      where l.board_id = p_board_id and s.owner_id = p_member_id
    ) then
      raise exception 'target_locked' using errcode = 'P0001';
    end if;
  elsif v_current is not null then
    raise exception 'target_locked' using errcode = 'P0001';
  end if;

  if p_source = 'creator' then
    select p.ref, p.text into v_ref, v_text
    from public.board_prompts p where p.board_id = p_board_id and p.ref = p_ref;
    if not found then
      raise exception 'target must be a prompt in the board pool' using errcode = '23514';
    end if;
  else
    if p_ref is not null then
      raise exception 'a drawn target is chosen by the board, not the caller' using errcode = '23514';
    end if;
    -- D6: no repeats while prompts remain. Refs no OTHER member holds sort first; a random one of them wins, and once
    -- every ref is held any ref can repeat. random() is enough: the draw is a game, not a secret.
    select p.ref, p.text into v_ref, v_text
    from public.board_prompts p
    where p.board_id = p_board_id
    order by exists (
      select 1 from public.board_members m
      where m.board_id = p_board_id and m.user_id <> p_member_id and m.target_ref = p.ref
    ), pg_catalog.random()
    limit 1;
    if not found then
      raise exception 'pool_empty' using errcode = 'P0001';
    end if;
  end if;

  update public.board_members m
  set target_ref = v_ref, target_text = v_text, target_source = p_source
  where m.board_id = p_board_id and m.user_id = p_member_id;
end;
$$;

-- Starts a Blind Swap: shuffles the current members and pairs each with the next in the cycle, so nobody spins for
-- themselves and the caller never chooses the pairs (Rework R1, M2). 42501 unless the owner of an open blind_swap
-- Board; P0001 swap_started once swap_started_at is set; 23514 with fewer than 2 members. Joining closes once
-- swap_started_at is set.
create function public.start_swap(p_board_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_board public.boards;
begin
  if (select auth.uid()) is null or not private.is_board_owner(p_board_id) then
    raise exception 'not the board owner' using errcode = '42501';
  end if;
  select b.* into v_board from public.boards b where b.id = p_board_id for no key update;
  if v_board.template <> 'blind_swap' or not private.board_is_open(p_board_id) then
    raise exception 'not a Blind Swap board open to start' using errcode = '42501';
  end if;
  if v_board.swap_started_at is not null then
    raise exception 'swap_started' using errcode = 'P0001';
  end if;
  if (select pg_catalog.count(*) from public.board_members m where m.board_id = p_board_id) < 2 then
    raise exception 'a swap needs at least 2 members' using errcode = '23514';
  end if;

  -- gen_random_uuid is a CSPRNG, so the order (and the pairing) is not predictable from join order.
  with shuffled as materialized (
    select m.user_id,
      pg_catalog.row_number() over (order by pg_catalog.gen_random_uuid()) as pos,
      pg_catalog.count(*) over () as n
    from public.board_members m
    where m.board_id = p_board_id
  )
  insert into public.board_swaps (board_id, spinner_id, member_id)
  select p_board_id, s.user_id, nxt.user_id
  from shuffled s join shuffled nxt on nxt.pos = s.pos % s.n + 1;

  update public.boards b set swap_started_at = pg_catalog.now() where b.id = p_board_id;
end;
$$;

-- Names of the Board's members for a co-member, in join order (the UI numbers "Member N" from it, D7); no row for
-- anyone else. Only user_id and display_name leave profiles (DL-0049). Definer because profiles are owner-only.
create function public.board_member_names(p_board_id uuid)
returns table (user_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, p.display_name
  from public.board_members m
  left join public.profiles p on p.id = m.user_id
  where m.board_id = p_board_id and private.is_board_member(p_board_id)
  order by m.joined_at, m.user_id;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- join_board_preview: the B2 body plus "swap started" (no row, exactly like a wrong code). Same signature, so
-- create or replace keeps the B2 grants.
create or replace function public.join_board_preview(p_code text)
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
    and b.swap_started_at is null
    and (
      exists (select 1 from public.board_members m where m.board_id = b.id and m.user_id = (select auth.uid()))
      or (select count(*) from public.board_members m where m.board_id = b.id) < 12
    );
$$;

-- join_board: the B2 body plus "swap started" (same board_code_invalid, DL-0045). The per-board advisory lock is
-- replaced by the Board row lock, which serialises joins for the cap exactly as before and also against start_swap.
create or replace function public.join_board(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_board uuid;
  v_swap_started_at timestamptz;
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
  -- Serialises joins per Board (12-member cap, G7) and against start_swap: a swap that commits first is seen here,
  -- because a row lock that waited re-reads the newest row version.
  select b.swap_started_at into v_swap_started_at from public.boards b where b.id = v_board for no key update;
  if not private.board_is_open(v_board) or v_swap_started_at is not null then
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

-- remove_board_member: the B3 body (member row, then their board links, then B2's code rotation on the owner's
-- removal) plus "swap started": on an open Board whose swap has started the pairs are fixed, so removing a member or
-- leaving raises P0001 swap_started and changes nothing (a closed or ended Board allows it again). The Board row lock
-- serialises it with start_swap, so a removal cannot land between the swap's member read and its insert.
-- Lock order is board_codes, then boards, as join_board takes them: the owner's removal (which rotates the code) locks
-- the code row first, so it cannot hold the Board row while waiting on a join's FOR SHARE that waits on the Board row.
-- Leave never touches the code row. Same signature, so create or replace keeps the B2 execute grants.
create or replace function public.remove_board_member(p_board_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_board public.boards;
begin
  if p_user_id is distinct from v_uid then
    perform 1 from public.board_codes c where c.board_id = p_board_id for no key update;
  end if;
  select b.* into v_board from public.boards b where b.id = p_board_id for no key update;
  if v_uid is null or not private.is_board_member(p_board_id)
    or (p_user_id is distinct from v_uid and v_board.owner_id <> v_uid) then
    raise exception 'not allowed to remove this member' using errcode = '42501';
  end if;
  if p_user_id = v_board.owner_id then
    raise exception 'board_owner_cannot_leave' using errcode = 'P0001';
  end if;
  if v_board.swap_started_at is not null and private.board_is_open(p_board_id) then
    raise exception 'swap_started' using errcode = 'P0001';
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

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.set_board_pool(uuid, jsonb) from public, anon;
revoke execute on function public.set_member_target(uuid, uuid, text, text) from public, anon;
revoke execute on function public.start_swap(uuid) from public, anon;
revoke execute on function public.board_member_names(uuid) from public, anon;
grant execute on function public.set_board_pool(uuid, jsonb) to authenticated;
grant execute on function public.set_member_target(uuid, uuid, text, text) to authenticated;
grant execute on function public.start_swap(uuid) to authenticated;
grant execute on function public.board_member_names(uuid) to authenticated;
