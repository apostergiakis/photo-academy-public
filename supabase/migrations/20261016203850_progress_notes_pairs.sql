-- P1 Progress tables (shots context, PRD 7): a Self-critique per shot and Before/after pairs. Both are owner-only.
-- PRD 6 will widen who can read a shot (shared, board members). A note or a pair must stay owner-only after that, so
-- every select and delete policy reads the table's own owner_id and never public.shots (unlike shot_links, whose
-- read widens with shots on purpose). Same-owner is checked on the referenced shots only at insert, where it is safe:
-- shots.owner_id never changes (no update grant on shots).
-- Both tables are new: additive only, nothing to backfill. Rollback = a later migration that drops them.

-- ---------------------------------------------------------------------------------------------------------------
-- shot_notes: one Self-critique per shot. The primary key on shot_id serves the per-shot lookup and the shot cascade.
create table public.shot_notes (
  shot_id uuid primary key references public.shots (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- Keep in sync with the self-critique limit in the shots domain (P2). Bounded for the 500 MB free tier.
  self_critique text not null check (char_length(self_critique) between 1 and 280)
);

alter table public.shot_notes enable row level security;

create policy "shot_notes: owner reads" on public.shot_notes
  for select to authenticated
  using (owner_id = (select auth.uid()));

-- The shot must be the caller's: blocks a note on someone else's shot, even with owner_id set to the caller.
create policy "shot_notes: owner inserts on own shot" on public.shot_notes
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.shots s where s.id = shot_notes.shot_id and s.owner_id = (select auth.uid())
    )
  );

create policy "shot_notes: owner updates" on public.shot_notes
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.shots s where s.id = shot_notes.shot_id and s.owner_id = (select auth.uid())
    )
  );

create policy "shot_notes: owner deletes" on public.shot_notes
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Only the text is editable: shot_id and owner_id are fixed once inserted (R4).
revoke all on public.shot_notes from anon, authenticated;
grant select, delete on public.shot_notes to authenticated;
grant insert (shot_id, owner_id, self_critique) on public.shot_notes to authenticated;
grant update (self_critique) on public.shot_notes to authenticated;

-- No owner_id index: the owner reads notes by shot_id (primary key). The user cascade scans this table, which is
-- bounded by the 2,000-shot quota per user.
-- ponytail: add shot_notes (owner_id) if a query ever lists notes by owner.

-- ---------------------------------------------------------------------------------------------------------------
-- shot_pairs: a Before/after pair of two of the owner's shots. The server orders the pair by shot date (P3, G8).
create table public.shot_pairs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  before_shot_id uuid not null references public.shots (id) on delete cascade,
  after_shot_id uuid not null references public.shots (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (before_shot_id <> after_shot_id),
  -- G1: a newer shot has one "before"; an old shot may be the "before" of many. Also caps pairs at the 2,000-shot
  -- quota per user with no trigger, and its index serves the after_shot_id cascade.
  unique (after_shot_id)
);

alter table public.shot_pairs enable row level security;

create policy "shot_pairs: owner reads" on public.shot_pairs
  for select to authenticated
  using (owner_id = (select auth.uid()));

-- Both shots must be the caller's: a pair can never mix in another user's shot.
create policy "shot_pairs: owner inserts own shots" on public.shot_pairs
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.shots s where s.id = shot_pairs.before_shot_id and s.owner_id = (select auth.uid())
    )
    and exists (
      select 1 from public.shots s where s.id = shot_pairs.after_shot_id and s.owner_id = (select auth.uid())
    )
  );

create policy "shot_pairs: owner deletes" on public.shot_pairs
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- No update policy and no update grant: re-pairing = delete + insert. id and created_at are server-set only.
revoke all on public.shot_pairs from anon, authenticated;
grant select, delete on public.shot_pairs to authenticated;
grant insert (owner_id, before_shot_id, after_shot_id) on public.shot_pairs to authenticated;

-- The Pairs list on My shots (owner's pairs, newest first), the owner policy and the user cascade.
create index shot_pairs_owner_id_created_at_idx on public.shot_pairs (owner_id, created_at desc);
-- The before_shot_id cascade on shot delete, and "A year ago" hiding shots already reshot (G6).
create index shot_pairs_before_shot_id_idx on public.shot_pairs (before_shot_id);
