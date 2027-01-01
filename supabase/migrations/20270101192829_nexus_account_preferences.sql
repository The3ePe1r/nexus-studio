-- Only UI preferences are synced. The database has no columns for projects or code.
create table public.nexus_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  dark boolean not null,
  reduced boolean not null,
  font smallint not null check (font between 12 and 22),
  revision integer not null default 1 check (revision > 0)
);
alter table public.nexus_preferences enable row level security;
revoke all on public.nexus_preferences from public, anon, authenticated;
grant select, delete on public.nexus_preferences to authenticated;
grant insert (dark, reduced, font), update (dark, reduced, font, revision)
  on public.nexus_preferences to authenticated;
create policy "Read own settings" on public.nexus_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Create own settings" on public.nexus_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Edit own settings" on public.nexus_preferences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Remove own settings" on public.nexus_preferences for delete to authenticated
  using ((select auth.uid()) = user_id);
