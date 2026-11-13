-- 0022: staff WhatsApp numbers (owner, 2026-11-13).
-- Every staff member enters their own WhatsApp number at sign-in (required); every signed-in user can read it, so
-- students get a wa.me link to message them. Owner decision: all students see all staff numbers.
-- This is the one exception to "no phone numbers outside admin": staff numbers given by the staff member themself.
-- Student phone numbers are not touched. Numbers are stored as Egyptian mobiles in international form: 201XXXXXXXXX.
-- Safe to run twice.

create table if not exists public.staff_contacts (
  staff_name text primary key references public.staff(name) on update cascade on delete cascade,
  whatsapp text not null check (whatsapp ~ '^201[0125][0-9]{8}$'),
  updated_at timestamptz not null default now()
);
alter table public.staff_contacts enable row level security;
revoke all on public.staff_contacts from anon;
revoke insert, update, delete on public.staff_contacts from authenticated;   -- writes only through set_my_whatsapp
grant select on public.staff_contacts to authenticated;
drop policy if exists staff_contacts_read on public.staff_contacts;
create policy staff_contacts_read on public.staff_contacts for select to authenticated using (app_private.has_profile());

-- accepts 01XXXXXXXXX, +201XXXXXXXXX, 00201XXXXXXXXX, with spaces or dashes, Western or Arabic-Indic digits
create or replace function public.set_my_whatsapp(p_number text) returns text
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  me text := app_private.my_staff_name();
  n text;
begin
  if me is null then
    raise exception 'staff only' using errcode = '42501';
  end if;
  n := regexp_replace(translate(coalesce(p_number, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g');
  if n ~ '^00' then n := substr(n, 3); end if;
  if n ~ '^01[0125][0-9]{8}$' then n := '2' || n; end if;
  if n !~ '^201[0125][0-9]{8}$' then
    raise exception 'not an Egyptian mobile number' using errcode = '22023';
  end if;
  insert into staff_contacts (staff_name, whatsapp) values (me, n)
    on conflict (staff_name) do update set whatsapp = excluded.whatsapp, updated_at = now();
  return n;
end $$;
revoke all on function public.set_my_whatsapp(text) from public, anon;
grant execute on function public.set_my_whatsapp(text) to authenticated;
