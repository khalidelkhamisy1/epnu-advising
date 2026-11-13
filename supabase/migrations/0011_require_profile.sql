-- 0011: the site is public. If Auth sign-up is on, a self-registered account (no profile row) is "authenticated"
-- and could read staff / groups / group_advisors. Only accounts that have a profile may read them.
create or replace function app_private.has_profile() returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from profiles p where p.user_id = auth.uid()) $$;
revoke all on function app_private.has_profile() from public, anon;
grant execute on function app_private.has_profile() to authenticated;

drop policy if exists groups_read on public.groups;
create policy groups_read on public.groups for select to authenticated using (app_private.has_profile());
drop policy if exists staff_read on public.staff;
create policy staff_read on public.staff for select to authenticated using (app_private.has_profile());
drop policy if exists group_advisors_read on public.group_advisors;
create policy group_advisors_read on public.group_advisors for select to authenticated using (app_private.has_profile());
