-- Share by default (E2): the learner's Me setting that pre-selects the upload sheet's share switch for assignment
-- destinations. Additive only. A constant default is metadata-only in Postgres 11+, so existing rows read false
-- without a table rewrite.
-- Private by default (ADR 0009): the column starts false, and it only seeds the switch in the UI. Nothing in the
-- database derives shots.is_shared from it; each Shot's sharing is still the explicit value the owner sends.

alter table public.profiles
  add column share_by_default boolean not null default false;

-- Row access is unchanged: "profiles: owner reads" and "profiles: owner updates" already limit both operations to
-- the owner's own row. Column privileges are per column (create_profiles), so the new column is unreadable and
-- read-only until granted here. Nothing is granted to anon.
grant select (share_by_default), update (share_by_default) on public.profiles to authenticated;
