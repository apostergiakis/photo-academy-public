-- Shots (L3, ADR 0020): one Shot per photo, owner-only in PRD 2; shared reads arrive in PRD 6 as an extra
-- permissive select policy on shots. R2 object keys are derived from (owner_id, id) and never stored, so no client
-- can point a row at another user's object. EXIF is typed nullable columns (DL-0014); no GPS column exists.
-- All three tables are new: additive only, nothing to backfill.

-- ---------------------------------------------------------------------------------------------------------------
-- upload_grants: one row per server-issued shot id (L4's sign route). Gates shot inserts and counts the hourly limit.
-- No FK to shots: the grant exists before the shot and outlives a deleted shot (hourly count, orphan sweep).
create table public.upload_grants (
  shot_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  issued_at timestamptz not null default now()
);

alter table public.upload_grants enable row level security;

create policy "upload_grants: owner reads" on public.upload_grants
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "upload_grants: owner inserts as self" on public.upload_grants
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- No update or delete policy and no grant: a grant is permanent so the hourly limit cannot be reset by deleting rows.
-- issued_at is not insertable, so the client cannot backdate it out of the hourly window.
revoke all on public.upload_grants from anon, authenticated;
grant select (shot_id, user_id, issued_at) on public.upload_grants to authenticated;
grant insert (shot_id, user_id) on public.upload_grants to authenticated;

-- The hourly limit below: count of the user's grants with issued_at in the last hour. Also serves the user cascade.
create index upload_grants_user_id_issued_at_idx on public.upload_grants (user_id, issued_at);

-- Hourly limit (spec §6): 60 grants per user per rolling hour, enforced here because a JWT can insert grants straight
-- through PostgREST; this also caps how fast a user can add rows to the 500 MB free tier.
-- Keep in sync with UPLOAD_URLS_PER_HOUR in src/domains/shots/domain/limits.ts.
-- Security definer: the count must be every grant of the user, independent of the caller's select policy.
-- The advisory lock serialises concurrent issuers for one user, so the limit is exact (no overshoot).
create function private.enforce_upload_grant_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

-- Only the trigger calls it; a trigger fires regardless of the inserting role's execute privilege.
revoke execute on function private.enforce_upload_grant_limit() from public, anon, authenticated;

-- Fires for every role, service role included (triggers are not RLS).
create trigger enforce_upload_grant_limit
  before insert on public.upload_grants
  for each row execute function private.enforce_upload_grant_limit();

-- ---------------------------------------------------------------------------------------------------------------
create table public.shots (
  id uuid primary key, -- server-issued, must match a grant of the owner (insert policy); no default on purpose
  owner_id uuid not null references auth.users (id) on delete cascade,
  taken_at timestamptz null,
  device_type text not null check (device_type in ('camera', 'phone')),
  -- Bounds mirror exifSchema: PostgREST inserts skip Zod, and the free tier is 500 MB. numeric(p,s) caps the size
  -- (oversize fails 22003); the NaN check is needed because Postgres orders NaN above every number, so NaN > 0.
  aperture numeric(5, 2) null check (aperture > 0 and aperture <> 'NaN'),
  shutter text null check (char_length(shutter) <= 64),
  iso int null check (iso > 0),
  focal_mm numeric(6, 2) null check (focal_mm > 0 and focal_mm <> 'NaN'),
  lens text null check (char_length(lens) <= 200),
  created_at timestamptz not null default now()
);

alter table public.shots enable row level security;

create policy "shots: owner reads" on public.shots
  for select to authenticated
  using (owner_id = (select auth.uid()));

-- The id must be one the server issued to this caller: closes inserting under a guessed or someone else's id.
create policy "shots: owner inserts as self with a grant" on public.shots
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.upload_grants g
      where g.shot_id = shots.id and g.user_id = (select auth.uid())
    )
  );

create policy "shots: owner deletes" on public.shots
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- No update policy and no update grant: a shot is immutable once posted.
revoke all on public.shots from anon, authenticated;
grant select (id, owner_id, taken_at, device_type, aperture, shutter, iso, focal_mm, lens, created_at)
  on public.shots to authenticated;
grant insert (id, owner_id, taken_at, device_type, aperture, shutter, iso, focal_mm, lens)
  on public.shots to authenticated;
grant delete on public.shots to authenticated;

-- My shots archive (newest first), the owner policy, the quota count and the user cascade.
create index shots_owner_id_created_at_idx on public.shots (owner_id, created_at desc);

-- ---------------------------------------------------------------------------------------------------------------
-- CHECK helper for shot_links.techniques: a CHECK cannot hold a subquery, and a regex over array_to_string would let
-- a lone '' or a NULL element through. Every element is a slug of at most 50 chars; the length test runs first, so a
-- 1 MB element is rejected without a regex pass. Pure and immutable; invoker (no definer needed, it reads no table).
create function private.valid_techniques(p_techniques text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.bool_and(
    t is not null and pg_catalog.char_length(t) <= 50 and t operator(pg_catalog.~) '^[a-z0-9]+(-[a-z0-9]+)*$'
  ), true)
  from pg_catalog.unnest(p_techniques) as t;
$$;

-- A CHECK runs with the inserting role's execute privilege, so the roles that insert links need it.
revoke execute on function private.valid_techniques(text[]) from public, anon;
grant execute on function private.valid_techniques(text[]) to authenticated, service_role;

create table public.shot_links (
  shot_id uuid not null references public.shots (id) on delete cascade,
  assignment_slug text not null check (assignment_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(assignment_slug) <= 100),
  -- Keep in sync with MAX_TECHNIQUES_PER_LINK in src/domains/shots/domain/limits.ts.
  techniques text[] not null default '{}' check (cardinality(techniques) <= 5 and private.valid_techniques(techniques)),
  -- Primary key = the Blueprint's unique (shot_id, assignment_slug), plus not null. Its index leads with shot_id, so it
  -- also serves the shot cascade and per-shot lookups; a separate shot_links(shot_id) index would duplicate it.
  primary key (shot_id, assignment_slug)
);

alter table public.shot_links enable row level security;

-- Visible whenever the shot is visible to the caller, so it widens with shots in PRD 6 without a rewrite.
-- PRD 5 trap: a shots policy that queries shot_links will recurse through this one; use a private definer helper then.
create policy "shot_links: readers of the shot read" on public.shot_links
  for select to authenticated
  using (exists (select 1 from public.shots s where s.id = shot_links.shot_id));

create policy "shot_links: shot owner inserts" on public.shot_links
  for insert to authenticated
  with check (exists (
    select 1 from public.shots s where s.id = shot_links.shot_id and s.owner_id = (select auth.uid())
  ));

create policy "shot_links: shot owner deletes" on public.shot_links
  for delete to authenticated
  using (exists (
    select 1 from public.shots s where s.id = shot_links.shot_id and s.owner_id = (select auth.uid())
  ));

-- No update policy and no update grant: relink = delete + insert.
revoke all on public.shot_links from anon, authenticated;
grant select (shot_id, assignment_slug, techniques), insert (shot_id, assignment_slug, techniques)
  on public.shot_links to authenticated;
grant delete on public.shot_links to authenticated;

-- Assignment and lesson walls filter by slug.
create index shot_links_assignment_slug_idx on public.shot_links (assignment_slug);

-- Link cap: 10 links per shot, so one shot cannot grow without bound on the 500 MB free tier.
-- Keep in sync with MAX_LINKS_PER_SHOT in src/domains/shots/domain/limits.ts.
-- Security definer: the count must be every link of the shot, independent of the caller's select policy. The
-- per-shot advisory lock makes the cap exact under concurrent inserts.
create function private.enforce_link_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

-- Only the trigger calls it; a trigger fires regardless of the inserting role's execute privilege.
revoke execute on function private.enforce_link_limit() from public, anon, authenticated;

-- Fires for every role, service role included (triggers are not RLS).
create trigger enforce_link_limit
  before insert on public.shot_links
  for each row execute function private.enforce_link_limit();

-- ---------------------------------------------------------------------------------------------------------------
-- Quota (spec §6): 2,000 shots per user, enforced here because a JWT can insert straight through PostgREST.
-- Keep in sync with MAX_SHOTS_PER_USER in src/domains/shots/domain/limits.ts.
-- Security definer: the count must be every row of the owner, not the rows the caller's select policy shows, so it
-- stays right when shots policies change (PRD 5/6). It reads only a count and takes nothing from the caller but NEW.
-- The per-owner advisory lock serialises concurrent inserts, so the cap is exact.
create function private.enforce_shot_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

-- Only the trigger calls it; a trigger fires regardless of the inserting role's execute privilege.
revoke execute on function private.enforce_shot_quota() from public, anon, authenticated;

-- Fires for every role, service role included (triggers are not RLS).
create trigger enforce_shot_quota
  before insert on public.shots
  for each row execute function private.enforce_shot_quota();

-- ---------------------------------------------------------------------------------------------------------------
-- L4's confirm route: the shot and its links in one transaction, idempotent on retry.
-- Security invoker: RLS, the grant gate and column privileges all apply to the caller. The owner is always the
-- session user, never a parameter.
create function public.create_shot(
  p_id uuid,
  p_device_type text,
  p_taken_at timestamptz,
  p_aperture numeric,
  p_shutter text,
  p_iso int,
  p_focal_mm numeric,
  p_lens text,
  p_links jsonb default '[]'
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.shots (id, owner_id, taken_at, device_type, aperture, shutter, iso, focal_mm, lens)
  values (p_id, (select auth.uid()), p_taken_at, p_device_type, p_aperture, p_shutter, p_iso, p_focal_mm, p_lens)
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
revoke execute on function public.create_shot(uuid, text, timestamptz, numeric, text, int, numeric, text, jsonb)
  from public, anon;
grant execute on function public.create_shot(uuid, text, timestamptz, numeric, text, int, numeric, text, jsonb)
  to authenticated;
