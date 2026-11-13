-- 0004: fixes from the step-3 verifier (REJECT 2026-11-11).
-- 1. threads: only the status column is updatable; a student may only close own thread (never reopen);
--    advisors/admin set any status. student_id, subject, timestamps are fixed after insert.
revoke update on public.threads from authenticated;
grant update (status) on public.threads to authenticated;
drop policy threads_status on public.threads;
create policy threads_student_close on public.threads for update to authenticated
  using (student_id = app_private.my_student_id())
  with check (student_id = app_private.my_student_id() and status = 'closed');
create policy threads_staff_status on public.threads for update to authenticated
  using (app_private.advises_student(student_id) or app_private.is_admin())
  with check (app_private.advises_student(student_id) or app_private.is_admin());

-- 2. advisor notes: co-advisors read each other's notes; only the author (or admin) edits/deletes
drop policy notes_rw on public.student_notes;
create policy notes_read on public.student_notes for select to authenticated
  using (app_private.advises_student(student_id) or app_private.is_admin());
create policy notes_insert on public.student_notes for insert to authenticated
  with check (app_private.advises_student(student_id) and author = auth.uid());
create policy notes_edit on public.student_notes for update to authenticated
  using (author = auth.uid() or app_private.is_admin())
  with check ((author = auth.uid() and app_private.advises_student(student_id)) or app_private.is_admin());
create policy notes_delete on public.student_notes for delete to authenticated
  using (author = auth.uid() or app_private.is_admin());
-- a column revoke does not narrow a table-level grant in Postgres: revoke the table grant, re-grant the column
revoke update on public.student_notes from authenticated;
grant update (body) on public.student_notes to authenticated;

-- 3. bookings: never above the slot capacity (checked under a row lock so two clicks cannot both win)
create or replace function app_private.check_capacity() returns trigger
language plpgsql security definer set search_path = public as
$$
declare cap int;
begin
  select capacity into cap from office_hours where id = new.slot_id for update;
  if (select count(*) from bookings where slot_id = new.slot_id) >= cap then
    raise exception 'slot is full' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function app_private.check_capacity() from public, anon, authenticated;
create trigger bookings_capacity before insert on public.bookings
  for each row execute function app_private.check_capacity();

-- 4. messages and announcements are never edited through the API (no update policy exists; make it explicit)
revoke update on public.messages from authenticated;
revoke update on public.announcements from authenticated;
