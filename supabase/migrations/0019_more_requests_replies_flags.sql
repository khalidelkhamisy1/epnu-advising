-- 0019: step 15 (owner, 2026-11-13).
-- 1. Three new request types with course rows (kept in regrade_items, which is "courses of a request"):
--    exam_excuse (also reaches the course coordinator, like regrade), exam_clash (2+ courses), withdraw.
--    Clash and withdrawal stay with the group's advisors.
-- 2. Saved replies: each staff member's own reply texts (built-in ones live in the web app).
-- 3. "Needs follow-up" flag on a student: the student's advisors and the admin only; the student never sees it.
-- Overdue requests need no schema (open + updated_at). Safe to run twice.

alter table public.threads drop constraint if exists threads_kind_check;
alter table public.threads add constraint threads_kind_check
  check (kind in ('question', 'absence', 'regrade', 'exam_excuse', 'exam_clash', 'withdraw'));

create or replace function public.start_course_request(p_kind text, p_courses text[], p_body text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  tid bigint;
  subj text;
begin
  if sid is null then
    raise exception 'students only' using errcode = '42501';
  end if;
  subj := case p_kind when 'regrade' then 'إعادة تصحيح ميدتيرم / Midterm regrade'
                      when 'exam_excuse' then 'عذر امتحان / Exam excuse'
                      when 'exam_clash' then 'تعارض امتحانات / Exam clash'
                      when 'withdraw' then 'سحب مادة / Course withdrawal' end;
  if subj is null then
    raise exception 'unknown request type' using errcode = '22023';
  end if;
  if p_courses is null or cardinality(p_courses) not between 1 and 20 or array_position(p_courses, null) is not null then
    raise exception 'send 1 to 20 courses' using errcode = '22023';
  end if;
  if p_kind = 'exam_clash' and (select count(distinct x) from unnest(p_courses) x) < 2 then
    raise exception 'a clash needs 2 courses' using errcode = '22023';
  end if;
  if p_body is null or length(btrim(p_body)) = 0 then
    raise exception 'comment required' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_courses) x(name) where x.name not in (select app_private.my_course_names())) then
    raise exception 'course not registered' using errcode = '22023';
  end if;
  insert into threads (student_id, subject, kind) values (sid, subj, p_kind) returning id into tid;
  insert into regrade_items (thread_id, course) select distinct tid, x.name from unnest(p_courses) x(name);
  if p_kind in ('regrade', 'exam_excuse') then
    insert into thread_staff (thread_id, staff_name, via)
      select distinct tid, dc.staff_name, 'coordinator' from duty_coordination dc where dc.course = any (p_courses)
      on conflict do nothing;
  end if;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;
revoke all on function public.start_course_request(text, text[], text) from public, anon;
grant execute on function public.start_course_request(text, text[], text) to authenticated;

-- ------------------------------------------------------------------ saved replies
create table if not exists public.reply_templates (
  id bigint generated always as identity primary key,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.reply_templates enable row level security;
create index if not exists reply_templates_owner_idx on public.reply_templates (owner);
revoke all on public.reply_templates from anon;
revoke update on public.reply_templates from authenticated;
grant select, insert, delete on public.reply_templates to authenticated;
drop policy if exists reply_templates_own on public.reply_templates;
create policy reply_templates_own on public.reply_templates for all to authenticated
  using (owner = auth.uid())
  with check (owner = auth.uid() and app_private.my_role() in ('advisor', 'admin'));

-- ------------------------------------------------------------------ follow-up flag
create table if not exists public.student_flags (
  student_id text primary key references public.students(id) on delete cascade,
  note text check (note is null or length(note) <= 500),
  flagged_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.student_flags enable row level security;
revoke all on public.student_flags from anon;
revoke update on public.student_flags from authenticated;
grant select, insert, delete on public.student_flags to authenticated;
drop policy if exists student_flags_rw on public.student_flags;
create policy student_flags_rw on public.student_flags for all to authenticated
  using (app_private.advises_student(student_id) or app_private.is_admin())
  with check ((app_private.advises_student(student_id) or app_private.is_admin()) and flagged_by = auth.uid());
