-- Run against a disposable local Supabase database after applying the migration.
-- No existing project data or account identifiers are needed.
begin;
do $$
begin
  if has_table_privilege('anon', 'public.nexus_preferences', 'select')
     or has_any_column_privilege('anon', 'public.nexus_preferences', 'insert')
     or has_any_column_privilege('authenticated', 'public.nexus_preferences', 'update') is false
     or has_column_privilege('authenticated', 'public.nexus_preferences', 'user_id', 'update')
     then raise exception 'Unexpected privileges on preferences';
  end if;
end $$;
select set_config('test.owner', gen_random_uuid()::text, true);
select set_config('test.other', gen_random_uuid()::text, true);
insert into auth.users(id) values
  (current_setting('test.owner')::uuid), (current_setting('test.other')::uuid);
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.owner'), true);
insert into public.nexus_preferences (dark, font, reduced) values (true, 14, false);
select set_config('request.jwt.claim.sub', current_setting('test.other'), true);
do $$
begin
  if exists (select from public.nexus_preferences) then raise exception 'Read another account'; end if;
  update public.nexus_preferences set font = 15;
  if found then raise exception 'Edited another account'; end if;
  delete from public.nexus_preferences;
  if found then raise exception 'Deleted another account'; end if;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.owner'), true);
do $$
begin
  update public.nexus_preferences set font = 17, revision = 2 where revision = 1;
  if not found then raise exception 'Owner update failed'; end if;
  update public.nexus_preferences set font = 18, revision = 2 where revision = 1;
  if found then raise exception 'Stale update succeeded'; end if;
  delete from public.nexus_preferences where revision = 2 and font = 17;
  if not found then raise exception 'Owner delete failed'; end if;
end $$;
rollback;
