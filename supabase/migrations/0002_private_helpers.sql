-- 0002: move RLS helper functions out of the API-exposed schema (Supabase security advisor lints 0028/0029).
-- Policies keep working: they reference functions by OID, not by name.
create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated;

alter function public.my_role() set schema app_private;
alter function public.is_admin() set schema app_private;
alter function public.my_student_id() set schema app_private;
alter function public.my_staff_name() set schema app_private;
alter function public.advises_group(text) set schema app_private;
alter function public.advises_student(text) set schema app_private;
alter function public.my_group() set schema app_private;

-- advises_student calls advises_group by name: re-point it to the new schema
create or replace function app_private.advises_student(sid text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from students s where s.id = sid and app_private.advises_group(s.group_code)) $$;

-- trigger function: never callable through the API
alter function public.touch_thread() set schema app_private;
revoke all on function app_private.touch_thread() from public, anon, authenticated;
