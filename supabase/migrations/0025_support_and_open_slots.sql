-- 0025 (owner, 2026-11-14)
-- 1. Psychological support request: kind 'support', the student's message only, routed to the group's advisors
--    (never to course staff). Created through start_support (threads.kind is not insertable by students).
-- 2. Office hours without a student limit: capacity null = open. New slots default to open; old slots keep their limit,
--    and the booking check still applies to a slot that has one. Safe to run twice.

alter table public.threads drop constraint if exists threads_kind_check;
alter table public.threads add constraint threads_kind_check
  check (kind in ('question', 'absence', 'regrade', 'exam_excuse', 'exam_clash', 'withdraw', 'support'));

create or replace function public.start_support(p_body text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  tid bigint;
begin
  if sid is null then
    raise exception 'students only' using errcode = '42501';
  end if;
  if p_body is null or length(btrim(p_body)) = 0 or length(p_body) > 5000 then
    raise exception 'message required' using errcode = '22023';
  end if;
  insert into threads (student_id, subject, kind) values (sid, 'دعم نفسي / Psychological support', 'support') returning id into tid;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;                       -- no thread_staff rows: only the group's advisors (and the admin) see it
end $$;
revoke all on function public.start_support(text) from public, anon;
grant execute on function public.start_support(text) to authenticated;

-- open office hours
alter table public.office_hours alter column capacity drop not null;
alter table public.office_hours alter column capacity drop default;
alter table public.office_hours drop constraint if exists office_hours_capacity_check;
alter table public.office_hours add constraint office_hours_capacity_check check (capacity is null or capacity between 1 and 50);

create or replace function app_private.check_capacity() returns trigger
language plpgsql security definer set search_path = public as
$$
declare cap int;
begin
  select capacity into cap from office_hours where id = new.slot_id for update;
  if cap is not null and (select count(*) from bookings where slot_id = new.slot_id) >= cap then
    raise exception 'slot is full' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function app_private.check_capacity() from public, anon, authenticated;

create or replace function app_private.guard_booked_slot() returns trigger
language plpgsql security definer set search_path = public as
$$
declare n int;
begin
  select count(*) into n from bookings where slot_id = old.id;
  if n > 0 and (new.starts_at <> old.starts_at or new.ends_at <> old.ends_at or new.staff_name <> old.staff_name
                or (new.capacity is not null and new.capacity < n)) then
    raise exception 'slot has % booking(s): cannot move it or lower capacity below that', n using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function app_private.guard_booked_slot() from public, anon, authenticated;
