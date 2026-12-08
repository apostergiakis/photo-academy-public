-- E5 Reactions (Blueprint 261016e, DL-0037). Additive only: one new table, nothing to backfill. A Reaction is feedback
-- for the photographer alone: never counted for others, never named, never timed.

create table public.reactions (
  shot_id uuid not null references public.shots (id) on delete cascade,
  -- Defaulted and never insertable, so the session is the only source of the reactor.
  reactor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Keys come from content/reactions/prompts.md; the action checks membership, the DB checks only the shape so a new
  -- prompt needs no migration. Unknown keys are dropped when read.
  prompt_key text not null check (prompt_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(prompt_key) <= 50),
  created_at timestamptz not null default now(),
  -- One row per reactor per prompt: toggling twice is a 23505, not a second vote. Leads with shot_id, so it also serves
  -- the owner's per-Shot read and the "Feedback" marker lookup.
  -- ponytail: no separate index on reactor_id; its cascade and the reactor's own-row filter scan a table of a few rows
  -- for a friends group. Add one if reactions grows past a few thousand rows.
  primary key (shot_id, reactor_id, prompt_key)
);

alter table public.reactions enable row level security;

-- The reactor sees their own Reactions only while the Shot is on Everyone; unsharing or hiding takes them away too.
-- The exists runs under the caller's RLS on shots, which already requires shared and not hidden for another's Shot.
create policy "reactions: reactor reads own on Everyone shots" on public.reactions
  for select to authenticated
  using (
    reactor_id = (select auth.uid())
    and exists (
      select 1 from public.shots s
      where s.id = reactions.shot_id
        and s.is_shared
        and not s.is_hidden
    )
  );

-- The owner keeps every Reaction on their own Shot whatever its visibility. Only shot_id and prompt_key are granted,
-- so the owner learns which prompts, never who or when.
create policy "reactions: shot owner reads" on public.reactions
  for select to authenticated
  using (
    exists (
      select 1 from public.shots s
      where s.id = reactions.shot_id
        and s.owner_id = (select auth.uid())
    )
  );

-- Only another user's Everyone Shot can get a Reaction. No shots policy reads reactions, so this cannot recurse.
create policy "reactions: reactor inserts on Everyone shots" on public.reactions
  for insert to authenticated
  with check (
    reactor_id = (select auth.uid())
    and exists (
      select 1 from public.shots s
      where s.id = reactions.shot_id
        and s.is_shared
        and not s.is_hidden
        and s.owner_id <> (select auth.uid())
    )
  );

create policy "reactions: reactor deletes own" on public.reactions
  for delete to authenticated
  using (reactor_id = (select auth.uid()));

-- The column grant is what keeps reactors anonymous: policies may use reactor_id, but no client may select, filter on
-- or write it, nor created_at (a time would let the owner match a Reaction to a visit). No update: retract and react
-- again instead. Nothing for anon.
revoke all on public.reactions from anon, authenticated, public;
grant select (shot_id, prompt_key), insert (shot_id, prompt_key), delete on public.reactions to authenticated;
