-- 0005: second step-3 verifier REJECT (2026-11-11): INSERT allowed every column (forged status/timestamps).
-- Users may only supply the columns below; ids, status, timestamps, sender/author come from defaults.
revoke insert on public.threads from authenticated;
grant insert (student_id, subject) on public.threads to authenticated;

revoke insert on public.messages from authenticated;
grant insert (thread_id, body) on public.messages to authenticated;

revoke insert on public.announcements from authenticated;
grant insert (group_code, title, body) on public.announcements to authenticated;

revoke insert on public.student_notes from authenticated;
grant insert (student_id, body) on public.student_notes to authenticated;

revoke insert on public.bookings from authenticated;
grant insert (slot_id, student_id, note) on public.bookings to authenticated;

revoke insert on public.office_hours from authenticated;
grant insert (staff_name, starts_at, ends_at, location, capacity) on public.office_hours to authenticated;
