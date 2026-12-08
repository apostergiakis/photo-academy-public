-- PRD 8 admin account reads (Blueprint 261019a 4.1, ADR 0040). Additive only: five functions, no table, policy or
-- grant change on any existing object. Every read for /admin/users goes through these, never the service role.
-- Each is security definer (it reads auth.users and other users' rows) and is therefore the whole authorisation
-- check: the is_admin gate is the first statement, before any argument is looked at, so a non-admin learns nothing.
-- plpgsql, not sql, so the gate can raise 42501 instead of returning an empty set (resolve_shot_reports shape).
-- Rollback (fix forward): a later migration drops the five functions; nothing else depends on them.

-- ---------------------------------------------------------------------------------------------------------------
-- The column list is the exposure boundary on auth.users: id, the username derived from email, and three
-- timestamps. Never the email itself, password hash, metadata or tokens. The username guard mirrors
-- board_member_names (20261018114707): any address not <u>@users.invalid gives null.
create function public.admin_accounts()
returns table (
  user_id uuid,
  username text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  banned_until timestamptz,
  is_admin boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'only an admin can list accounts' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    case when pg_catalog.split_part(u.email, '@', 2) = 'users.invalid' then pg_catalog.split_part(u.email, '@', 1) end,
    u.created_at,
    u.last_sign_in_at,
    u.banned_until,
    coalesce(p.is_admin, false)
  from auth.users u
  left join public.profiles p on p.id = u.id
  order by 2, u.id;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- The identity server refuses to ban, reset or delete an admin account; this is how it asks.
create function public.admin_target_is_admin(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'only an admin can check an account' using errcode = '42501';
  end if;

  return coalesce((select p.is_admin from public.profiles p where p.id = p_user_id), false);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- One grouped scan for the whole list instead of a count per row; owners with no Shot are absent (the app reads 0).
create function public.admin_shot_counts()
returns table (owner_id uuid, shot_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'only an admin can count Shots' using errcode = '42501';
  end if;

  return query
  select s.owner_id, pg_catalog.count(*)
  from public.shots s
  group by s.owner_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Shown in the delete confirmation: the Boards that go with the account (owner_id cascades).
create function public.admin_boards_created(p_user_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'only an admin can count Boards' using errcode = '42501';
  end if;

  return (select pg_catalog.count(*) from public.boards b where b.owner_id = p_user_id);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Every R2 object key a deleted account may have left: upload_grants covers Shots never confirmed, so the purge
-- before deleteUser misses no object (ADR 0040).
create function public.admin_upload_grant_ids(p_user_id uuid)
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
  select g.shot_id from public.upload_grants g where g.user_id = p_user_id;
end;
$$;

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.admin_accounts() from public, anon;
revoke execute on function public.admin_target_is_admin(uuid) from public, anon;
revoke execute on function public.admin_shot_counts() from public, anon;
revoke execute on function public.admin_boards_created(uuid) from public, anon;
revoke execute on function public.admin_upload_grant_ids(uuid) from public, anon;
grant execute on function public.admin_accounts() to authenticated;
grant execute on function public.admin_target_is_admin(uuid) to authenticated;
grant execute on function public.admin_shot_counts() to authenticated;
grant execute on function public.admin_boards_created(uuid) to authenticated;
grant execute on function public.admin_upload_grant_ids(uuid) to authenticated;
