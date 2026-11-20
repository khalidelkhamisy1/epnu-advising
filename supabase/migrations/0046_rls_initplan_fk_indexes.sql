-- 0046: speed only, no behaviour change (speed-kit audit 2026-11-20, Supabase performance advisor).
-- 1) RLS: auth.uid() -> (select auth.uid()) so Postgres computes it once per query, not once per row
--    (advisor lint auth_rls_initplan, 13 policies). Same conditions, same names, roles and commands.
-- 2) An index on each of the 14 foreign keys the advisor lists as unindexed (lint unindexed_foreign_keys).
--    Tables are small (tier S), so plain create index is fine; no new tables, no RLS change.

-- 1) RLS policies (definitions copied from pg_policies on 2026-11-20, only auth.uid() wrapped)
alter policy ann_delete on public.announcements
  using ((author = (select auth.uid())) or app_private.is_admin());
alter policy ann_write on public.announcements
  with check ((app_private.advises_group(group_code) and (author = (select auth.uid()))) or app_private.is_admin());

alter policy messages_insert on public.messages
  with check ((sender = (select auth.uid())) and exists (
    select 1 from public.threads t where t.id = messages.thread_id and t.status <> 'closed'));
alter policy messages_staff_delete_own on public.messages
  using ((sender = (select auth.uid())) and exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = any (array['advisor', 'admin'])));

alter policy profiles_read on public.profiles
  using ((user_id = (select auth.uid())) or app_private.is_admin());

alter policy push_subscriptions_read on public.push_subscriptions
  using (user_id = (select auth.uid()));

alter policy reply_templates_own on public.reply_templates
  using (owner = (select auth.uid()))
  with check ((owner = (select auth.uid())) and (app_private.my_role() = any (array['advisor', 'admin'])));

alter policy staff_nudge_prefs_own on public.staff_nudge_prefs
  using (user_id = (select auth.uid()));

alter policy student_flags_rw on public.student_flags
  using (app_private.advises_student(student_id) or app_private.is_admin())
  with check ((app_private.advises_student(student_id) or app_private.is_admin()) and (flagged_by = (select auth.uid())));

alter policy notes_delete on public.student_notes
  using ((author = (select auth.uid())) or app_private.is_admin());
alter policy notes_edit on public.student_notes
  using ((author = (select auth.uid())) or app_private.is_admin())
  with check (((author = (select auth.uid())) and app_private.advises_student(student_id)) or app_private.is_admin());
alter policy notes_insert on public.student_notes
  with check (app_private.advises_student(student_id) and (author = (select auth.uid())));

alter policy thread_reads_own on public.thread_reads
  using (user_id = (select auth.uid()));

-- 2) foreign-key indexes
create index if not exists announcements_author_idx on public.announcements (author);
create index if not exists announcements_group_code_idx on public.announcements (group_code);
create index if not exists bookings_student_id_idx on public.bookings (student_id);
create index if not exists duty_attendance_staff_name_idx on public.duty_attendance (staff_name);
create index if not exists duty_coordination_staff_name_idx on public.duty_coordination (staff_name);
create index if not exists duty_labs_staff_name_idx on public.duty_labs (staff_name);
create index if not exists duty_tutorials_staff_name_idx on public.duty_tutorials (staff_name);
create index if not exists group_advisors_staff_name_idx on public.group_advisors (staff_name);
create index if not exists messages_sender_idx on public.messages (sender);
create index if not exists office_hours_staff_name_idx on public.office_hours (staff_name);
create index if not exists student_flags_flagged_by_idx on public.student_flags (flagged_by);
create index if not exists student_notes_author_idx on public.student_notes (author);
create index if not exists student_notes_student_id_idx on public.student_notes (student_id);
create index if not exists threads_last_sender_idx on public.threads (last_sender);
