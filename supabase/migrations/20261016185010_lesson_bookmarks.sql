-- N3 Lesson bookmarks (learning context). One row per user and catalog lesson the user saved for later, so the list
-- follows them from phone to laptop. Owner-only: a bookmark is private, no other user, board or anon reads it.
-- Unlike lesson_progress, a bookmark is not sticky: the owner may delete it (un-bookmark). There is still no update:
-- a toggle is insert or delete, and created_at is server-set only, so "newest first" cannot be forged.
-- Slugs use the catalog shape `<course>/<stem>` (DL-0018), the same CHECK as shot_links and lesson_progress; keep in
-- sync with LINK_SLUG and MAX_LINK_SLUG_LENGTH in src/domains/shots/domain/limits.ts. Rows whose lesson leaves the
-- catalog are ignored at render, not cascaded.
-- No extra index: the primary key (user_id, lesson_slug) serves the owner's select by user_id and the user cascade.

create table public.lesson_bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_slug text not null check (
    char_length(lesson_slug) <= 100 and lesson_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  created_at timestamptz not null default now(),
  primary key (user_id, lesson_slug)
);

alter table public.lesson_bookmarks enable row level security;

create policy "lesson_bookmarks: owner reads" on public.lesson_bookmarks
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "lesson_bookmarks: owner inserts as self" on public.lesson_bookmarks
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "lesson_bookmarks: owner deletes" on public.lesson_bookmarks
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- No update policy and no UPDATE privilege. created_at is not insertable. The app writes with ON CONFLICT DO NOTHING
-- (upsert ignoreDuplicates), which needs only INSERT, so a double tap leaves one row and the first created_at.
revoke all on public.lesson_bookmarks from anon, authenticated;
grant select (user_id, lesson_slug, created_at) on public.lesson_bookmarks to authenticated;
grant insert (user_id, lesson_slug) on public.lesson_bookmarks to authenticated;
grant delete on public.lesson_bookmarks to authenticated;
