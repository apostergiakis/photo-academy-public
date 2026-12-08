-- S5 Shots on a spin (Blueprint 261016d, gate G2 approved 2026-10-16). A shot_links row now targets exactly one of an
-- assignment (assignment_slug) or a spin (spin_id).
-- Expand-only: production shot_links holds rows. Nothing is rewritten or deleted. Existing rows keep their
-- assignment_slug and techniques and get spin_id null, so they already pass the new one-target CHECK.
-- Deploy order: this migration ships before the app code that sends spin links. Old code keeps working because
-- create_shot keeps its signature and the old p_links shape.
-- Locks: the file runs in one transaction. The first alter table takes an ACCESS EXCLUSIVE lock on shot_links, which
-- blocks reads and writes of shot_links until commit. The spin_id foreign key also takes SHARE ROW EXCLUSIVE on
-- spins, which blocks spin inserts but not reads. The CHECK, the unique constraint and the indexes each scan shot_links once; on
-- the free tier that is milliseconds. lock_timeout makes the migration fail fast and leave nothing applied, instead
-- of queueing behind a long transaction while every shot_links reader queues behind it. It is safe to retry.
-- Rollback (fix forward): a later migration deletes the spin links, then drops the policy change, spin_id, the
-- one-target CHECK and the new unique index, sets assignment_slug not null and restores the primary key and the E1
-- bodies of create_shot and enforce_link_limit.

-- The CLI runs a migration file as one implicit transaction: atomic, but LOCK TABLE and SET LOCAL are refused or
-- ignored there, so the lock comes from the first alter table and the timeout from set_config (local to the
-- transaction).
select pg_catalog.set_config('lock_timeout', '5s', true);

-- ---------------------------------------------------------------------------------------------------------------
-- Shape. The primary key cannot hold a null assignment_slug, so it becomes a plain unique constraint. Nulls are
-- distinct, so spin links (slug null) never collide with each other on it. It is still the on conflict arbiter
-- for assignment links. Its index leads with shot_id, so it still serves the shot cascade and per-shot lookups.
-- The slug format CHECK is not touched: a null slug passes it, and a non-null slug is checked as before.
alter table public.shot_links drop constraint shot_links_pkey;

-- Self-check, part 1: the row count, taken under the ACCESS EXCLUSIVE lock the alter above holds until commit, so
-- no concurrent write can change it. Part 2, at the end, aborts the migration if it differs.
select pg_catalog.set_config(
  'photo_academy.s5_links_before', (select pg_catalog.count(*)::text from public.shot_links), true
);

alter table public.shot_links alter column assignment_slug drop not null;
alter table public.shot_links add constraint shot_links_shot_id_assignment_slug_key unique (shot_id, assignment_slug);

-- Spins are immutable and have no delete policy, so the cascade runs only for an account delete or service-role
-- cleanup. A deleted spin takes its links, never the shot.
alter table public.shot_links add column spin_id uuid null references public.spins (id) on delete cascade;

-- Exactly one target. An element with both or neither fails here with 23514.
alter table public.shot_links add constraint shot_links_one_target_check
  check (pg_catalog.num_nonnulls(assignment_slug, spin_id) = 1);

-- One link per shot and spin. Partial, so the many assignment links (spin_id null) cost no index space. It is the
-- on conflict arbiter for spin links in create_shot.
create unique index shot_links_shot_id_spin_id_key on public.shot_links (shot_id, spin_id) where spin_id is not null;

-- The spin wall (shots linked to one spin) and the spins cascade both filter by spin_id. The unique index above
-- leads with shot_id, so it cannot serve them. Partial for the same free-tier reason.
create index shot_links_spin_id_idx on public.shot_links (spin_id) where spin_id is not null;

-- Same column grants as the other columns: select and insert, no update. Nothing for anon.
grant select (spin_id), insert (spin_id) on public.shot_links to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Insert policy: unchanged shot rule, plus a spin link must name one of the caller's own spins. The spin check lives
-- here in RLS, not only in create_shot, because a JWT can insert straight through PostgREST. A spin id that is not the
-- caller's or does not exist answers 42501 before the foreign key, so this check reveals nothing about other users'
-- spins. No recursion: the spins policies read only spins.
-- The select and delete policies are unchanged and stay correct: both go through the linked shot (owner-only today),
-- so a spin link is exactly as visible as its shot. No new read path is added.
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
  );

-- ---------------------------------------------------------------------------------------------------------------
-- Link cap: the E1 body, except that "this row already exists" compares the (assignment_slug, spin_id) pair. Comparing
-- only assignment_slug with `is not distinct from` would match every spin link (all have a null slug) and let any
-- new spin link skip the cap. Spin links and assignment links count toward the same cap of 10.
-- create or replace keeps the trigger binding and the execute revokes.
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
-- create_shot: the same 10 arguments, so create or replace keeps the E1 execute grants and adds no overload.
-- p_links elements are {assignment_slug, techniques} (the pre-S5 shape, still accepted) or {spin_id}.
-- SP001: a spin_id that is not one of the caller's spins. That covers both a spin of another user and a spin the
-- offline queue has not synced yet. The two look the same on purpose, so the error says nothing about other users'
-- spins, and confirm maps it to a retryable 503. The raise rolls back the shot insert too, so a retry starts clean.
-- Each kind is inserted with its own on conflict target, so a retry with the same payload is a no-op. An element with
-- both keys goes to the spin insert and an element with neither to the assignment insert; the one-target CHECK
-- rejects both (23514).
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

  insert into public.shot_links (shot_id, assignment_slug, techniques)
  select p_id, l.assignment_slug, coalesce(l.techniques, '{}')
  from pg_catalog.jsonb_to_recordset(v_links) as l (assignment_slug text, techniques text[], spin_id uuid)
  where l.spin_id is null
  on conflict (shot_id, assignment_slug) do nothing;

  insert into public.shot_links (shot_id, assignment_slug, techniques, spin_id)
  select p_id, l.assignment_slug, coalesce(l.techniques, '{}'), l.spin_id
  from pg_catalog.jsonb_to_recordset(v_links) as l (assignment_slug text, techniques text[], spin_id uuid)
  where l.spin_id is not null
  on conflict (shot_id, spin_id) where spin_id is not null do nothing;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Self-check, part 2: abort (and so roll back everything above) unless every row survived unchanged in number, every
-- row has exactly one target, and no row gained a spin_id.
do $$
begin
  if (select pg_catalog.count(*) from public.shot_links)
      <> pg_catalog.current_setting('photo_academy.s5_links_before')::bigint then
    raise exception 'S5 self-check: shot_links row count changed';
  end if;
  if exists (
    select 1 from public.shot_links l
    where pg_catalog.num_nonnulls(l.assignment_slug, l.spin_id) <> 1 or l.spin_id is not null
  ) then
    raise exception 'S5 self-check: a shot_links row has no single assignment target';
  end if;
end;
$$;
