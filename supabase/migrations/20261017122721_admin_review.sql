-- E4 admin review (Blueprint 261016e, ADR 0032). Additive only: a column with a constant default (metadata-only, no
-- table rewrite), two select policies and a function. Nothing to backfill: every existing account reads is_admin false.

-- ---------------------------------------------------------------------------------------------------------------
-- Admins are set by the owner of the project with the service role; there is no in-app way to become one.
-- Column privileges are per column (create_profiles), so is_admin is readable but never updatable by any user role:
-- the owner update policy covers the row, and this missing grant is what stops self-promotion (R4).
alter table public.profiles
  add column is_admin boolean not null default false;

grant select (is_admin) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Security definer so the shots and reports policies can read the caller's own profile without depending on the
-- profiles policies; it runs as the table owner, which bypasses RLS, so it cannot recurse. auth.uid() is null for
-- anon, so the lookup finds nothing and coalesce gives false.
-- No schema usage grant: policies are stored parsed, so the caller needs execute only, as with
-- private.valid_techniques and private.is_prompt_ref. The private schema stays closed to user roles.
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false);
$$;

revoke execute on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- The admin reads shared Shots, hidden ones included, to review them. Never a private Shot: making a Shot private
-- takes it out of review at once (ADR 0032). A separate permissive policy, so the owner and Everyone policies are
-- untouched. It reads only shots columns and the definer helper, so shot_links' "readers of the shot read" (which
-- follows shots policies) does not recurse.
create policy "shots: admin reads shared" on public.shots
  for select to authenticated
  using (is_shared and (select private.is_admin()));

-- ---------------------------------------------------------------------------------------------------------------
-- The admin reads a report only while its Shot is shared (session decision, narrower than the Blueprint), so a Shot
-- made private leaves the queue with its reports. The exists runs under the admin's RLS on shots, which already
-- lets the admin read shared Shots; no shots policy reads reports, so this cannot recurse.
create policy "reports: admin reads" on public.reports
  for select to authenticated
  using (
    (select private.is_admin())
    and exists (select 1 from public.shots s where s.id = reports.shot_id and s.is_shared)
  );

-- Never reporter_id (G4): the admin judges the Shot, not who reported it. Selecting or filtering on reporter_id
-- answers 42501. Still no update or delete for any user role; only resolve_shot_reports changes a report.
grant select (id, shot_id, reason, created_at, resolved_at, resolution) on public.reports to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- The first public security definer function (ADR 0032). Definer because users hold no update on shots.is_hidden
-- (E1's column grant) nor any update on reports, and must never get one. It is therefore the whole authorisation
-- check: the admin test comes first, so a non-admin learns nothing about the action or the Shot.
-- restored clears is_hidden; removed leaves the Shot hidden and stored (G1: off Everyone, non-destructive; the
-- owner keeps it). Only open reports on this Shot are resolved, so an earlier decision keeps its own record.
create function public.resolve_shot_reports(p_shot_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'only an admin can resolve reports' using errcode = '42501';
  end if;

  if p_action is null or p_action not in ('restored', 'removed') then
    raise exception 'action must be restored or removed' using errcode = '22023';
  end if;

  -- A private Shot is out of review: its open reports stay open and it stays hidden if it is shared again.
  if not exists (select 1 from public.shots s where s.id = p_shot_id and s.is_shared) then
    raise exception 'shot % is not shared', p_shot_id using errcode = 'P0002';
  end if;

  if p_action = 'restored' then
    update public.shots set is_hidden = false where id = p_shot_id;
  end if;

  update public.reports
  set resolved_at = pg_catalog.now(), resolution = p_action
  where shot_id = p_shot_id and resolved_at is null;
end;
$$;

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.resolve_shot_reports(uuid, text) from public, anon;
grant execute on function public.resolve_shot_reports(uuid, text) to authenticated;
