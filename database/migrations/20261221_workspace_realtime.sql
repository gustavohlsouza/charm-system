-- Run once in the Supabase SQL Editor to enable workspace change signals.
-- The application also refreshes periodically if Realtime is unavailable.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'salon_workspace'
     ) then
    alter publication supabase_realtime add table public.salon_workspace;
  end if;
end $$;
