-- E1 share toggle (Blueprint 261016e, DL-0035). Additive: two columns with defaults, so existing rows become private
-- and not hidden with no backfill. Nobody but the owner can read a shared Shot yet: the Everyone read policy is E3.

-- ---------------------------------------------------------------------------------------------------------------
-- Private by default (ADR 0009). is_hidden is set only by E3's report trigger and cleared only by E4's definer RPC.
alter table public.shots
  add column is_shared boolean not null default false,
  add column is_hidden boolean not null default false;

-- The column grant is the only gate on what an owner may change (R4): authenticated holds no table-level update, so
-- every other column, is_hidden included, answers 42501. Nothing for anon, which holds no privilege on shots.
grant select (is_shared, is_hidden) on public.shots to authenticated;
grant insert (is_shared) on public.shots to authenticated;
grant update (is_shared) on public.shots to authenticated;

create policy "shots: owner updates sharing" on public.shots
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------------------
-- create_shot gains p_is_shared. Dropped and recreated, not create or replace: a new argument list would leave the old
-- 9-argument overload callable beside it (PGRST203 for callers that omit p_is_shared).
-- Deploy order: this migration reaches production before the code that passes p_is_shared; old code keeps working
-- through the default.
drop function public.create_shot(uuid, text, timestamptz, numeric, text, int, numeric, text, jsonb);

-- Body unchanged except is_shared. On a retry, on conflict do nothing keeps the first is_shared value.
create function public.create_shot(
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

  insert into public.shot_links (shot_id, assignment_slug, techniques)
  select p_id, l.assignment_slug, coalesce(l.techniques, '{}')
  from jsonb_to_recordset(coalesce(p_links, '[]'::jsonb)) as l (assignment_slug text, techniques text[])
  on conflict (shot_id, assignment_slug) do nothing;
end;
$$;

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.create_shot(uuid, text, timestamptz, numeric, text, int, numeric, text, boolean, jsonb)
  from public, anon;
grant execute on function public.create_shot(uuid, text, timestamptz, numeric, text, int, numeric, text, boolean, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Cap-trigger hardening (Learn L3 LOW). BEFORE triggers run before the RLS with check, so a caller holding a foreign
-- id could tell 53400 (the victim is at a cap) from 42501. Once E3 exposes owner ids that is an oracle.
-- The early return fires only when the caller's role is authenticated (current_setting('role') keeps the caller's
-- SET ROLE inside a definer function) and the row belongs to someone else. Every insert policy on these tables
-- requires the row to be the caller's, so the early return always ends in 42501 and no row passes uncapped.
-- The owner's own rows and the service role (role service_role, auth.uid() null) still reach the caps.
-- Residual: a future security definer function inserting a foreign row under an authenticated session would bypass
-- RLS and so skip the cap. None exists; such a function must enforce its own limit.
-- create or replace keeps the trigger bindings and the execute revokes from the shots migration.

create or replace function private.enforce_upload_grant_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.current_setting('role', true) = 'authenticated' and new.user_id is distinct from auth.uid() then
    return new; -- RLS rejects it (42501)
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('upload_grants'), pg_catalog.hashtext(new.user_id::text));
  -- The row being inserted is not counted yet, so the 61st fails; earlier rows of the same statement are counted.
  if (
    select count(*) from public.upload_grants g
    where g.user_id = new.user_id and g.issued_at > pg_catalog.now() - interval '1 hour'
  ) >= 60 then
    raise exception 'upload grant limit exceeded: 60 per hour'
      using errcode = '53400';
  end if;
  return new;
end;
$$;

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
  -- An existing (shot_id, assignment_slug) adds no row (unique violation or on conflict do nothing), so a
  -- create_shot retry at 10 links must not hit the cap.
  if exists (
    select 1 from public.shot_links l where l.shot_id = new.shot_id and l.assignment_slug = new.assignment_slug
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

create or replace function private.enforce_shot_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.current_setting('role', true) = 'authenticated' and new.owner_id is distinct from auth.uid() then
    return new; -- RLS rejects it (42501)
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('shots'), pg_catalog.hashtext(new.owner_id::text));
  -- A retry of an existing id adds no row (unique violation or on conflict do nothing), so it must not hit the quota.
  if exists (select 1 from public.shots s where s.id = new.id) then
    return new;
  end if;
  if (select count(*) from public.shots s where s.owner_id = new.owner_id) >= 2000 then
    raise exception 'shot quota exceeded: 2000 shots per user'
      using errcode = '53400';
  end if;
  return new;
end;
$$;
