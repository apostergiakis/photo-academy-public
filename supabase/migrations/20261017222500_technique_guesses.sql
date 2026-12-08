-- B8 Guess the Technique (Blueprint 261016g, PRD 5, DL-0047). A co-member guesses the technique of a tagged board Shot
-- once. Only the guesser reads a guess: no owner policy, so the Shot's owner sees no counts and no guessers. The
-- database never decides right or wrong; any well-formed lesson slug is stored and the UI compares it with the tags.
-- Additive only: one new table and one new helper, nothing rewritten. Rollback (fix forward): a later migration drops
-- public.technique_guesses and private.shot_guessable(uuid).

-- ---------------------------------------------------------------------------------------------------------------
-- The caller may guess this Shot: signed in, not its owner, a current member of a Board the Shot is linked to, and some
-- link of the Shot carries technique tags (the tags may sit on another link than the board one, e.g. an assignment).
-- Membership only, never "open": members keep guessing on a closed Board, as they keep reading it.
-- Security definer so the shot_links and board_members reads do not depend on the caller's select policies.
-- ponytail: no row lock against a concurrent remove_board_member (unlike can_post_to_board); a guess that commits in
-- the same instant as the removal is harmless, the removed member already read the Shot.
create function private.shot_guessable(p_shot_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1 from public.shots s
      where s.id = p_shot_id and s.owner_id is distinct from (select auth.uid())
    )
    and exists (
      select 1
      from public.shot_links l
      join public.board_members m on m.board_id = l.board_id
      where l.shot_id = p_shot_id and m.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.shot_links l
      where l.shot_id = p_shot_id and pg_catalog.cardinality(l.techniques) > 0
    );
$$;

-- The insert policy runs it as the querying role. Pinned in tests/db/board-rpcs.test.ts.
revoke execute on function private.shot_guessable(uuid) from public, anon;
grant execute on function private.shot_guessable(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- technique_guesses: one guess per member per Shot (the primary key), final once made (no update or delete).
-- technique is checked like shot_links.techniques (private.valid_techniques, already executable by authenticated).
create table public.technique_guesses (
  shot_id uuid not null references public.shots (id) on delete cascade,
  guesser_id uuid not null references auth.users (id) on delete cascade,
  technique text not null check (private.valid_techniques(array[technique])),
  created_at timestamptz not null default now(),
  -- Serves the guesser's per-Shot read, the one-guess rule and the Shot cascade.
  primary key (shot_id, guesser_id)
);

alter table public.technique_guesses enable row level security;

-- The auth.users cascade and the guesser's unfiltered read; the primary key leads with shot_id and cannot serve them.
create index technique_guesses_guesser_id_idx on public.technique_guesses (guesser_id);

create policy "technique_guesses: guesser reads own" on public.technique_guesses
  for select to authenticated
  using (guesser_id = (select auth.uid()));

create policy "technique_guesses: member guesses a guessable shot" on public.technique_guesses
  for insert to authenticated
  with check (guesser_id = (select auth.uid()) and private.shot_guessable(shot_id));

-- No update or delete policy, and no grant for either: a guess is final. Nothing for anon.
revoke all on public.technique_guesses from anon, authenticated;
grant select, insert on public.technique_guesses to authenticated;
