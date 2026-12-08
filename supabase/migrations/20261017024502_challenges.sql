-- S3 Challenges schema (PRD 4 Spin, ADR 0030): user decks, their Prompts, and spins. All owner-only.
-- Built-in decks stay in content/decks/*.yml (G1): no rows here, so decks.owner_id is never null.
-- A spin stores a Prompt ref plus a text snapshot and no foreign key to prompts, so deleting a deck never touches
-- past spins and no cross-user deck policy is ever needed.
-- All three tables are new: additive only, nothing to backfill. Rollback = a later migration that drops them.
-- Every bound below is mirrored in src/domains/challenges/domain/limits.ts; change both together.

-- ---------------------------------------------------------------------------------------------------------------
-- CHECK helper for spins.prompt_ref / modifier_ref (ADR 0030): accepts exactly what parsePromptRef in
-- challenges/domain/decks.ts accepts — a user Prompt uuid (lowercase), or `<deck>/<key>` with deck = PROMPT_KEY and
-- not uuid-shaped, key = REF_KEY (a generated lesson key carries `--`) — capped at MAX_PROMPT_REF_LENGTH (200) for the
-- 500 MB free tier. A function because two columns (and PRD 5's board rows) share it. Pure, so invoker.
create function private.is_prompt_ref(p_ref text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.char_length(p_ref) <= 200 and (
    p_ref operator(pg_catalog.~) '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or (
      p_ref operator(pg_catalog.~) '^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-{1,2}[a-z0-9]+)*$'
      and p_ref operator(pg_catalog.!~) '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
    )
  );
$$;

-- A CHECK runs with the inserting role's execute privilege, so the roles that insert spins need it.
revoke execute on function private.is_prompt_ref(text) from public, anon;
grant execute on function private.is_prompt_ref(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- decks: a user's own prompt or modifier deck. copied_from names the built-in deck it was copied from (S9).
create table public.decks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('prompt', 'modifier')),
  -- A built-in deck slug (PROMPT_KEY, the content/decks file stem). Not a foreign key: built-ins are content.
  copied_from text null check (char_length(copied_from) <= 100 and copied_from ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now()
);

alter table public.decks enable row level security;

-- No decks policy reads prompts, so the prompts policies below (which read decks) cannot recurse.
create policy "decks: owner reads" on public.decks
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "decks: owner inserts as self" on public.decks
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "decks: owner renames" on public.decks
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "decks: owner deletes" on public.decks
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Only the name is editable (R4): owner_id, kind and copied_from are fixed once inserted; id and created_at are
-- server-set.
revoke all on public.decks from anon, authenticated;
grant select, delete on public.decks to authenticated;
grant insert (owner_id, name, kind, copied_from) on public.decks to authenticated;
grant update (name) on public.decks to authenticated;

-- The owner's deck list (oldest first), the owner policy, the per-owner cap count and the user cascade.
create index decks_owner_id_created_at_idx on public.decks (owner_id, created_at);

-- ---------------------------------------------------------------------------------------------------------------
-- prompts: the Prompts of a user deck. No owner_id: ownership is the deck's, read through decks.
create table public.prompts (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references public.decks (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 120),
  position int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.prompts enable row level security;

-- Each policy goes through decks (whose select policy also applies inside the subquery): only the deck owner.
create policy "prompts: deck owner reads" on public.prompts
  for select to authenticated
  using (exists (select 1 from public.decks d where d.id = prompts.deck_id and d.owner_id = (select auth.uid())));

create policy "prompts: deck owner inserts" on public.prompts
  for insert to authenticated
  with check (exists (select 1 from public.decks d where d.id = prompts.deck_id and d.owner_id = (select auth.uid())));

create policy "prompts: deck owner edits" on public.prompts
  for update to authenticated
  using (exists (select 1 from public.decks d where d.id = prompts.deck_id and d.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.decks d where d.id = prompts.deck_id and d.owner_id = (select auth.uid())));

create policy "prompts: deck owner deletes" on public.prompts
  for delete to authenticated
  using (exists (select 1 from public.decks d where d.id = prompts.deck_id and d.owner_id = (select auth.uid())));

-- Only text and position are editable (R4): deck_id is not, so a Prompt can never move to another deck (and the
-- per-deck cap below only has to watch inserts).
revoke all on public.prompts from anon, authenticated;
grant select, delete on public.prompts to authenticated;
grant insert (deck_id, text, position) on public.prompts to authenticated;
grant update (text, position) on public.prompts to authenticated;

-- A deck's Prompts in order, the policies' deck lookup, the per-deck cap count and the deck cascade.
create index prompts_deck_id_position_idx on public.prompts (deck_id, position);

-- ---------------------------------------------------------------------------------------------------------------
-- spins: one row per spin. The id is client-generated (offline queue, S4/S7) so a sync retry is
-- `on conflict (id) do nothing`; no default on purpose.
create table public.spins (
  id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  prompt_ref text not null check (private.is_prompt_ref(prompt_ref)),
  prompt_text text not null check (char_length(prompt_text) between 1 and 120),
  modifier_ref text null check (private.is_prompt_ref(modifier_ref)),
  modifier_text text null check (char_length(modifier_text) between 1 and 120),
  -- Device time of the spin; its window against server time is checked by the trigger below (a CHECK cannot use now()).
  spun_at timestamptz not null,
  timer_ends_at timestamptz null check (timer_ends_at > spun_at and timer_ends_at <= spun_at + interval '24 hours'),
  -- Server time; the hourly limit counts it, so it is not insertable.
  created_at timestamptz not null default now(),
  check (num_nonnulls(modifier_ref, modifier_text) in (0, 2))
);

alter table public.spins enable row level security;

create policy "spins: owner reads" on public.spins
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "spins: owner inserts as self" on public.spins
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- No update or delete policy and no grant: a spin is immutable (PRD 4 asks for neither edit nor delete).
-- An upsert with ignoreDuplicates (on conflict do nothing) needs insert only.
revoke all on public.spins from anon, authenticated;
grant select on public.spins to authenticated;
grant insert (id, owner_id, prompt_ref, prompt_text, modifier_ref, modifier_text, spun_at, timer_ends_at)
  on public.spins to authenticated;

-- Past spins (newest first), the owner policy and the user cascade.
create index spins_owner_id_spun_at_idx on public.spins (owner_id, spun_at desc);
-- The hourly limit counts by server created_at; spun_at is client time and could be backdated out of the window.
-- Without this the trigger scans the owner's whole spin history on every insert.
create index spins_owner_id_created_at_idx on public.spins (owner_id, created_at);

-- ---------------------------------------------------------------------------------------------------------------
-- Caps, enforced here because a JWT can insert straight through PostgREST; they also bound how fast one user can
-- fill the 500 MB free tier. Security definer: each count must be every row, independent of the caller's select
-- policy. The advisory lock serialises concurrent inserts for the same key, so each cap is exact (no overshoot).
-- Earlier rows of the same statement are counted, so an oversized bulk insert fails as a whole.

-- 50 decks per owner (MAX_DECKS_PER_OWNER).
create function private.enforce_deck_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('decks'), pg_catalog.hashtext(new.owner_id::text));
  if (select count(*) from public.decks d where d.owner_id = new.owner_id) >= 50 then
    raise exception 'deck limit exceeded: 50 decks per user'
      using errcode = '53400';
  end if;
  return new;
end;
$$;

-- 200 Prompts per deck (MAX_PROMPTS_PER_DECK). Locked per deck, the unit the cap counts: deck_id is not updatable, so
-- inserts are the only way in, and two decks of one owner never wait on each other.
create function private.enforce_prompt_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('prompts'), pg_catalog.hashtext(new.deck_id::text));
  if (select count(*) from public.prompts p where p.deck_id = new.deck_id) >= 200 then
    raise exception 'prompt limit exceeded: 200 prompts per deck'
      using errcode = '53400';
  end if;
  return new;
end;
$$;

-- 60 spins per owner per rolling hour (SPINS_PER_HOUR), and spun_at within 30 days back to 5 minutes ahead of server
-- time (SPUN_AT_MAX_PAST_DAYS, SPUN_AT_MAX_FUTURE_MINUTES; G7). The window is a check violation (23514), not a quota:
-- a queued spin outside it will never be accepted, so the client drops it instead of retrying.
create function private.enforce_spin_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('spins'), pg_catalog.hashtext(new.owner_id::text));
  -- A sync retry of a stored id adds no row (unique violation or on conflict do nothing), so it must not hit the
  -- window or the limit.
  if exists (select 1 from public.spins s where s.id = new.id) then
    return new;
  end if;
  if new.spun_at < pg_catalog.now() - interval '30 days' or new.spun_at > pg_catalog.now() + interval '5 minutes' then
    raise exception 'spun_at out of range: at most 30 days ago or 5 minutes ahead'
      using errcode = '23514';
  end if;
  if (
    select count(*) from public.spins s
    where s.owner_id = new.owner_id and s.created_at > pg_catalog.now() - interval '1 hour'
  ) >= 60 then
    raise exception 'spin limit exceeded: 60 per hour'
      using errcode = '53400';
  end if;
  return new;
end;
$$;

-- Only the triggers call them; a trigger fires regardless of the inserting role's execute privilege.
revoke execute on function private.enforce_deck_limit() from public, anon, authenticated;
revoke execute on function private.enforce_prompt_limit() from public, anon, authenticated;
revoke execute on function private.enforce_spin_rules() from public, anon, authenticated;

-- Fire for every role, service role included (triggers are not RLS).
create trigger enforce_deck_limit
  before insert on public.decks
  for each row execute function private.enforce_deck_limit();

create trigger enforce_prompt_limit
  before insert on public.prompts
  for each row execute function private.enforce_prompt_limit();

create trigger enforce_spin_rules
  before insert on public.spins
  for each row execute function private.enforce_spin_rules();
