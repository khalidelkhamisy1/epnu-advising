-- 0031 (owner, 2026-11-14): a staff member can turn WhatsApp contact off and on.
-- Off: students (and other staff) no longer read the number at all (row hidden by RLS, not only in the page);
-- the number stays saved so turning it back on is one tap. The owner of the row and the admin always read it.
-- Safe to run twice.

alter table public.staff_contacts add column if not exists whatsapp_on boolean not null default true;

drop policy if exists staff_contacts_read on public.staff_contacts;
create policy staff_contacts_read on public.staff_contacts for select to authenticated
  using (app_private.has_profile()
         and (whatsapp_on or staff_name = app_private.my_staff_name() or app_private.is_admin()));

create or replace function public.set_my_whatsapp_on(p_on boolean) returns boolean
language plpgsql security definer set search_path = public, pg_temp as
$$
declare me text := app_private.my_staff_name();
begin
  if me is null then
    raise exception 'staff only' using errcode = '42501';
  end if;
  update staff_contacts set whatsapp_on = coalesce(p_on, true), updated_at = now() where staff_name = me;
  if not found then
    raise exception 'no number saved yet' using errcode = '22023';
  end if;
  return coalesce(p_on, true);
end $$;
revoke all on function public.set_my_whatsapp_on(boolean) from public, anon;
grant execute on function public.set_my_whatsapp_on(boolean) to authenticated;
