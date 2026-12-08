-- Profiles: one row per account, created by a trigger on sign-up (4.4). Only gear_profile for now; further
-- columns land with the PRD that first uses them (DL-0009), each with its own column grant.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Format only (content slug shape, e.g. nikon-z30, phone); the allowlist of known slugs is the action's job.
  gear_profile text null check (gear_profile ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: owner reads" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: owner updates" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No insert or delete policy: rows are created by the sign-up trigger and removed by the auth.users cascade.

-- Fail closed: Supabase's default privileges grant everything to anon and authenticated. Revoke it all, then grant
-- back select and update per column, so every future column is unreadable and read-only until granted (R4).
revoke all on public.profiles from anon, authenticated;
grant select (id, gear_profile, created_at) on public.profiles to authenticated;
grant update (gear_profile) on public.profiles to authenticated;

-- Non-exposed schema for definer functions (not in config.toml api.schemas).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

-- Only the trigger calls it; the trigger fires regardless of the inserting role's execute privilege.
revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Backfill: accounts created before this migration (4.2 sign-ups) never fired the trigger and need a row to save gear.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;
