-- E3 Everyone tab and reports (Blueprint 261016e, ADR 0032 amending ADR 0009). Additive only: one policy on shots and a
-- new table, nothing to backfill. The read policy and reports ship together so no Shot is visible to other users
-- before a way to hide it exists.

-- ---------------------------------------------------------------------------------------------------------------
-- A separate permissive policy widens reads without touching "shots: owner reads", so private stays exactly as it was.
-- It reads only shots columns: a subquery on shot_links would recurse through "shot_links: readers of the shot read",
-- which already follows this policy. anon holds no privilege on shots, so this is signed-in users only.
create policy "shots: everyone reads shared" on public.shots
  for select to authenticated
  using (is_shared and not is_hidden);

-- ---------------------------------------------------------------------------------------------------------------
-- Reports are write-only for users: the owner never learns who reported, and reporters cannot read reports back (G4).
-- Fixed reasons, not free text, so the report itself needs no moderation.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  shot_id uuid not null references public.shots (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text not null check (reason in ('off_topic', 'personal_or_private', 'offensive', 'other')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz null,
  resolution text null check (resolution in ('restored', 'removed'))
);

alter table public.reports enable row level security;

-- Only another user's Everyone Shot can be reported. The exists runs under the caller's RLS on shots, which is fine:
-- the Shot must be Everyone-readable anyway. No shots policy reads reports, so this cannot recurse.
create policy "reports: reporter inserts on Everyone shots" on public.reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.shots s
      where s.id = reports.shot_id
        and s.is_shared
        and not s.is_hidden
        and s.owner_id <> (select auth.uid())
    )
  );

-- reporter_id, created_at and the resolution columns are not insertable, so the default auth.uid() is the only source
-- of the reporter and nobody can pre-resolve or backdate a report. No select, update or delete for any user role;
-- E4 adds the admin's read through its own policy and RPC.
revoke all on public.reports from anon, authenticated, public;
grant insert (shot_id, reason) on public.reports to authenticated;

-- One open report per reporter per Shot; reporting again after a restore is allowed (G4). Leads with shot_id, so it
-- also serves E4's open-reports lookup per Shot.
-- ponytail: no plain FK indexes on shot_id / reporter_id; cascades scan a table of a few rows for a friends group.
-- Add them if reports grows past a few thousand rows.
create unique index reports_open_shot_id_reporter_id_key on public.reports (shot_id, reporter_id)
  where resolved_at is null;

-- ---------------------------------------------------------------------------------------------------------------
-- A report hides the Shot from Everyone at once, for every user. Security definer because users hold no update on
-- is_hidden (E1's column grant) and must never get one. Runs as the table owner, so neither the owner update policy
-- nor the column grant applies; shots has no update trigger. It takes nothing from the caller but NEW.shot_id, which
-- the insert policy has already checked.
create function private.hide_reported_shot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shots set is_hidden = true where id = new.shot_id;
  return null;
end;
$$;

-- Only the trigger calls it; a trigger fires regardless of the inserting role's execute privilege.
revoke execute on function private.hide_reported_shot() from public, anon, authenticated;

create trigger hide_reported_shot
  after insert on public.reports
  for each row execute function private.hide_reported_shot();
