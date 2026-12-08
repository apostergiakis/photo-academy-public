-- Fix forward for 20261016054504_shots.sql: catalog slugs are `<course>/<stem>` (learning/server/catalog.ts), and a
-- capstone's Techniques are lesson slugs of the same shape, so the bare-stem CHECKs refused every real link.
-- Keep in sync with LINK_SLUG and MAX_LINK_SLUG_LENGTH in src/domains/shots/domain/limits.ts.
-- A bare stem is no longer valid, so re-adding the CHECKs fails if any row holds one; production holds none (uploads
-- were not live when this shipped).

-- Same signature, so the execute grants from the shots migration stay. The length cap is listed first, as before
-- (SQL does not promise evaluation order; the regex is linear, so a long element costs one scan at most).
create or replace function private.valid_techniques(p_techniques text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.bool_and(
    t is not null and pg_catalog.char_length(t) <= 100
      and t operator(pg_catalog.~) '^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$'
  ), true)
  from pg_catalog.unnest(p_techniques) as t;
$$;

alter table public.shot_links drop constraint shot_links_assignment_slug_check;
alter table public.shot_links add constraint shot_links_assignment_slug_check check (
  char_length(assignment_slug) <= 100 and assignment_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$'
);

-- Re-added (not just the function replaced) so existing rows are re-checked against the new rule.
alter table public.shot_links drop constraint shot_links_techniques_check;
alter table public.shot_links add constraint shot_links_techniques_check check (
  cardinality(techniques) <= 5 and private.valid_techniques(techniques)
);
