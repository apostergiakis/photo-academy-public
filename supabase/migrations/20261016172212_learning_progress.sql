-- L7 Progress (learning context). One row per user and catalog slug: a lesson the user marked read, an assignment
-- the user completed. Completion is sticky (DL-0013 in docs/planning/current/261015b_learn.md): once written, a row
-- is never updated or deleted by the user, so deleting a shot later does not un-complete an assignment, and the
-- timestamp records when it first happened. Only the user's own account deletion removes rows (on delete cascade).
-- Slugs use the catalog shape `<course>/<stem>`, the same CHECK as shot_links (20261016153628_widen_shot_link_slugs);
-- keep in sync with LINK_SLUG and MAX_LINK_SLUG_LENGTH in src/domains/shots/domain/limits.ts.
-- No extra index: the primary key (user_id, slug) serves the owner's select by user_id and the user cascade.

create table public.lesson_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_slug text not null check (
    char_length(lesson_slug) <= 100 and lesson_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  read_at timestamptz not null default now(),
  primary key (user_id, lesson_slug)
);

alter table public.lesson_progress enable row level security;

create policy "lesson_progress: owner reads" on public.lesson_progress
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "lesson_progress: owner inserts as self" on public.lesson_progress
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- No update or delete policy and no such privilege: read is sticky. read_at is not insertable, so it is always the
-- server time of the first write. The app writes with ON CONFLICT DO NOTHING, which needs only INSERT.
revoke all on public.lesson_progress from anon, authenticated;
grant select (user_id, lesson_slug, read_at) on public.lesson_progress to authenticated;
grant insert (user_id, lesson_slug) on public.lesson_progress to authenticated;

create table public.assignment_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  assignment_slug text not null check (
    char_length(assignment_slug) <= 100 and assignment_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  completed_at timestamptz not null default now(),
  primary key (user_id, assignment_slug)
);

alter table public.assignment_progress enable row level security;

create policy "assignment_progress: owner reads" on public.assignment_progress
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "assignment_progress: owner inserts as self" on public.assignment_progress
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Same as lesson_progress: completion is sticky (no update or delete), completed_at is server-set only.
-- The insert is not checked against the user's shot links here; the confirm route records it from the user's own
-- link counts. A user writing a row straight through PostgREST only marks their own progress, visible to no one else.
revoke all on public.assignment_progress from anon, authenticated;
grant select (user_id, assignment_slug, completed_at) on public.assignment_progress to authenticated;
grant insert (user_id, assignment_slug) on public.assignment_progress to authenticated;
