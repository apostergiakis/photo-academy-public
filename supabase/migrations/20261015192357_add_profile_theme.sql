-- Appearance (4.5): the learner's accent and colour scheme, server-rendered from the profile row (DL-0009).
-- Additive only. A constant default is metadata-only in Postgres 11+, so existing rows take it without a rewrite.

alter table public.profiles
  add column theme_accent text not null default 'ink'
    check (theme_accent in ('ink', 'vermilion', 'cobalt')),
  add column theme_scheme text not null default 'system'
    check (theme_scheme in ('system', 'light', 'dark'));

-- Row access is unchanged: "profiles: owner reads" and "profiles: owner updates" already limit both operations to
-- the owner's own row. Column privileges are per column (create_profiles), so the new columns are unreadable and
-- read-only until granted here. Nothing is granted to anon.
grant select (theme_accent, theme_scheme), update (theme_accent, theme_scheme) on public.profiles to authenticated;
