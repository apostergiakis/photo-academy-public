-- PRD 8 delete-account guards (Blueprint 261019a 4.4 rework, ADR 0040). Additive: one function replaced with the
-- same signature, one function added; no table, policy or grant change on any other object.
-- Both are security definer and therefore the whole authorisation check: the is_admin gate comes first.
-- Rollback (fix forward): a later migration drops admin_last_grant_at and restores the unordered body.

-- ---------------------------------------------------------------------------------------------------------------
-- Ordered by shot_id so the purge can page through the keys stably (PostgREST range paging needs a fixed order).
create or replace function public.admin_upload_grant_ids(p_user_id uuid)
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'only an admin can list upload grants' using errcode = '42501';
  end if;

  return query
  select g.shot_id from public.upload_grants g where g.user_id = p_user_id order by g.shot_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Newest upload grant of the account, so the delete flow can refuse while an upload may still be in flight.
-- Served by upload_grants_user_id_issued_at_idx; no new index. Null when the user has no grants.
create function public.admin_last_grant_at(p_user_id uuid)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'only an admin can read upload grants' using errcode = '42501';
  end if;

  return (select pg_catalog.max(g.issued_at) from public.upload_grants g where g.user_id = p_user_id);
end;
$$;

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.admin_upload_grant_ids(uuid) from public, anon;
revoke execute on function public.admin_last_grant_at(uuid) from public, anon;
grant execute on function public.admin_upload_grant_ids(uuid) to authenticated;
grant execute on function public.admin_last_grant_at(uuid) to authenticated;
