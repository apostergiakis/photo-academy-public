-- N3 push subscription hardening (Blueprint 261019b, ADR 0041): fixes forward 20261019141057_notifications.sql.
--  - DL-0065: Safari endpoints are on any subdomain of push.apple.com, not only web.push.apple.com.
--  - DL-0063: another user takes an endpoint over only with the stored p256dh and auth (the same browser holds the same
--    keys); a caller who merely knows an endpoint can no longer move someone's pushes to their own account.
--  - Owner decision: at the cap of 10, register_push_subscription evicts the caller's oldest instead of refusing, so a
--    user who reinstalls often is never locked out. A direct insert at the cap still raises 23514 (trigger unchanged).
-- Expand-only: the constraint only widens (every stored row passes the old, narrower rule), and the RPC keeps its
-- signature and grants. Rollback (fix forward): a later migration restores the 20261019141057 constraint (after
-- deleting rows on other push.apple.com subdomains) and that migration's register_push_subscription body.

select pg_catalog.set_config('lock_timeout', '5s', true);

-- ---------------------------------------------------------------------------------------------------------------
-- The N1 rule with Apple's clause widened to ([a-z0-9-]+\.)+push\.apple\.com: at least one label before it, so
-- push.apple.com.evil.example, evilpush.apple.com and userinfo still fail. Everything else is unchanged.
alter table public.push_subscriptions drop constraint push_subscriptions_endpoint_check;
alter table public.push_subscriptions add constraint push_subscriptions_endpoint_check check (
  char_length(endpoint) <= 2048
  and endpoint !~ '[[:space:][:cntrl:]\\]'
  and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)(:443)?(/|$)'
);

-- ---------------------------------------------------------------------------------------------------------------
-- register_push_subscription. Lock order: the caller's per-user advisory lock (the one enforce_push_subscription_cap
-- takes, re-entrant here), then the endpoint's row. Two callers fighting over one endpoint hold different advisory
-- locks and then queue on the same row, so there is no cycle. Any later error (the endpoint CHECK, the cap trigger)
-- rolls the eviction back with the rest. A concurrent first insert of the same new endpoint loses with 23505.
create or replace function public.register_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner uuid;
  v_p256dh text;
  v_auth text;
  v_exists boolean;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('push_subscriptions'), pg_catalog.hashtext(v_uid::text));

  select s.user_id, s.p256dh, s.auth into v_owner, v_p256dh, v_auth
  from public.push_subscriptions s where s.endpoint = p_endpoint
  for update;
  v_exists := found;

  -- Own endpoint: refresh the keys; it is not a new row, so nothing is evicted.
  if v_exists and v_owner = v_uid then
    update public.push_subscriptions s
    set p256dh = p_p256dh, auth = p_auth, user_agent = p_user_agent
    where s.endpoint = p_endpoint;
    return;
  end if;
  -- Someone else's endpoint: only the browser that holds its keys may take it over (DL-0063). One answer for any
  -- mismatch, and the owner's row is left as it was.
  if v_exists and (v_p256dh is distinct from p_p256dh or v_auth is distinct from p_auth) then
    raise exception 'push_subscription_invalid' using errcode = '42501';
  end if;

  -- A new row or a takeover adds one to the caller: keep their 9 newest, so they end at 10 at most.
  -- The outer user_id test is re-checked on the row's current version after a lock wait, so a row taken over
  -- meanwhile by another user is never evicted on the caller's behalf (SA-L1).
  delete from public.push_subscriptions s
  where s.user_id = v_uid
    and s.id in (
      select o.id from public.push_subscriptions o
      where o.user_id = v_uid
      order by o.created_at desc, o.id desc
      offset 9
    );

  if v_exists then
    update public.push_subscriptions s
    set user_id = v_uid, user_agent = p_user_agent
    where s.endpoint = p_endpoint;
  else
    insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
    values (v_uid, p_endpoint, p_p256dh, p_auth, p_user_agent);
  end if;
end;
$$;

-- create or replace keeps the grants; restated so this file reads on its own.
revoke execute on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;
