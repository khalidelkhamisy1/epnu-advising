-- 0008 (step 6): office hours.
-- 1. A slot that already has bookings cannot be moved (time, owner) or shrunk below its bookings
--    (step-3 verifier note). Deleting the slot is still allowed (the UI asks first).
create or replace function app_private.guard_booked_slot() returns trigger
language plpgsql security definer set search_path = public as
$$
declare n int;
begin
  select count(*) into n from bookings where slot_id = old.id;
  if n > 0 and (new.starts_at <> old.starts_at or new.ends_at <> old.ends_at or new.staff_name <> old.staff_name
                or new.capacity < n) then
    raise exception 'slot has % booking(s): cannot move it or lower capacity below that', n using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function app_private.guard_booked_slot() from public, anon, authenticated;
create trigger office_hours_guard before update on public.office_hours
  for each row execute function app_private.guard_booked_slot();

-- 2. How full each visible slot is. Students cannot read other students' bookings (RLS), so this returns
--    counts only, and only for slots the caller may see: own advisors' slots, or own slots for staff.
create or replace function public.slot_availability()
returns table (slot_id bigint, booked bigint)
language sql stable security definer set search_path = public as
$$
  select o.id, count(b.id)
  from office_hours o left join bookings b on b.slot_id = o.id
  where o.staff_name = app_private.my_staff_name()
     or app_private.is_admin()
     or o.staff_name in (select ga.staff_name from group_advisors ga where ga.group_code = app_private.my_group())
  group by o.id
$$;
revoke all on function public.slot_availability() from public, anon;
grant execute on function public.slot_availability() to authenticated;
