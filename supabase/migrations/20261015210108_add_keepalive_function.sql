-- Keep-alive target (4.7): a daily Vercel cron calls this so the Supabase Free project counts as active and is not
-- paused. A table read the caller is not allowed to make fails with permission denied and rolls back, which may not
-- count as activity; a successful function call does. It reads no table and returns a constant, so it exposes
-- nothing. Owner approved the anon execute grant (strongest tier, 2026-10-15).

create function public.keepalive()
returns integer
language sql stable security invoker
set search_path = ''
as $$
  select 1;
$$;

comment on function public.keepalive() is
  'Keep-alive target for the daily Vercel cron. Returns 1, reads no table. Execute granted to anon only.';

-- Supabase default privileges grant execute on new public functions to anon, authenticated and service_role
-- directly, not only through public, so each is revoked by name. service_role keeps execute: it bypasses RLS and
-- grants anyway, and this function exposes nothing.
revoke execute on function public.keepalive() from public, anon, authenticated;
grant execute on function public.keepalive() to anon;
