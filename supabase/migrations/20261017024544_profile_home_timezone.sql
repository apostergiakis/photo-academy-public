-- Home zone (S8): the learner's IANA time zone name, used to place golden and blue hour without device location.
-- Additive only. A nullable column with no default is metadata-only, so existing rows take null without a rewrite.
-- The database checks the shape only (Area/City or Area/Region/City, at most 64 characters); the list of real zones
-- is the server action's job.

alter table public.profiles
  add column home_timezone text null
    check (char_length(home_timezone) <= 64 and home_timezone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){1,2}$');

-- A zone name is the only location-like value stored for a user (no GPS, ADR 0006), so it stays owner-only.
-- Row access is unchanged: "profiles: owner reads" and "profiles: owner updates" already limit both operations to
-- the owner's own row. Column privileges are per column (create_profiles), so the new column is unreadable and
-- read-only until granted here. Nothing is granted to anon.
-- Any future shared read of profiles (PRD 5 member names) must go through a security_invoker view that omits this
-- column (spec §4), never a wider select policy on this table.
grant select (home_timezone), update (home_timezone) on public.profiles to authenticated;
