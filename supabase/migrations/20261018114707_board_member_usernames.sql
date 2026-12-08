-- board_member_names also returns each member's username (DL-0055), so a co-member with no display name shows as their
-- username instead of "Member N". The username is already shared with friends and in invites (ADR 0038). It lives only
-- in auth.users.email as <username>@users.invalid (ADR 0018); any other address gives null, so no real email or part
-- of one ever leaves auth. Same membership check, same grants and the empty search_path as the B5 body (DL-0049).
-- A return-type change needs drop + create; create or replace cannot do it.
-- Rollback (fix forward): a later migration drops it and re-creates the 20261017155848 body with its grants.

drop function public.board_member_names(uuid);

create function public.board_member_names(p_board_id uuid)
returns table (user_id uuid, username text, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.user_id,
    case when pg_catalog.split_part(u.email, '@', 2) = 'users.invalid' then pg_catalog.split_part(u.email, '@', 1) end,
    p.display_name
  from public.board_members m
  left join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where m.board_id = p_board_id and private.is_board_member(p_board_id)
  order by m.joined_at, m.user_id;
$$;

-- Supabase's default privileges grant execute to anon directly, so revoking from public alone is not enough.
revoke execute on function public.board_member_names(uuid) from public, anon;
grant execute on function public.board_member_names(uuid) to authenticated;
