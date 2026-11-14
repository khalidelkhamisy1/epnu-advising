-- 0028 (owner, 2026-11-14): "course problem" request (kind 'course_issue'). The student picks one registered course
-- and one problem:
--   missing_content  missing material: lecture or section, and its number
--   exam             a problem in an exam: the exam type; the reason goes in the message
--   explanation      a part not understood: lecture or section, and its number
--   activity         a question about the course activity (coursework); the question goes in the message
-- It reaches the group's advisors and the course coordinator(s), like an exam excuse. The row lives in regrade_items
-- (as every course kind), so reading rules, the request log and the CSV export already cover it.
-- Students write it only through start_course_issue. Safe to run twice.

alter table public.threads drop constraint if exists threads_kind_check;
alter table public.threads add constraint threads_kind_check
  check (kind in ('question', 'absence', 'regrade', 'exam_excuse', 'exam_clash', 'withdraw', 'support', 'course_issue'));

alter table public.regrade_items add column if not exists issue text;
alter table public.regrade_items add column if not exists session_type text;
alter table public.regrade_items add column if not exists session_no smallint;
alter table public.regrade_items drop constraint if exists regrade_items_issue_check;
alter table public.regrade_items add constraint regrade_items_issue_check
  check (issue is null or issue in ('missing_content', 'exam', 'explanation', 'activity'));
alter table public.regrade_items drop constraint if exists regrade_items_session_check;
alter table public.regrade_items add constraint regrade_items_session_check
  check ((session_type is null and session_no is null)
         or (session_type in ('lecture', 'section') and session_no between 1 and 30));

create or replace function public.start_course_issue(p_course text, p_issue text, p_session_type text, p_session_no int,
                                                     p_exam_type text, p_body text)
returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  tid bigint;
begin
  if sid is null then
    raise exception 'students only' using errcode = '42501';
  end if;
  if p_course is null or p_course not in (select app_private.my_course_names()) then
    raise exception 'course not registered' using errcode = '22023';
  end if;
  if p_issue is null or p_issue not in ('missing_content', 'exam', 'explanation', 'activity') then
    raise exception 'pick a problem' using errcode = '22023';
  end if;
  if p_issue = 'exam' then
    if p_exam_type is null or p_exam_type not in ('midterm', 'practical', 'final') then
      raise exception 'pick the exam type' using errcode = '22023';
    end if;
    p_session_type := null; p_session_no := null;
  elsif p_issue = 'activity' then
    p_session_type := null; p_session_no := null; p_exam_type := null;
  else
    if p_session_type is null or p_session_type not in ('lecture', 'section') or p_session_no is null
       or p_session_no not between 1 and 30 then
      raise exception 'pick lecture or section and its number' using errcode = '22023';
    end if;
    p_exam_type := null;
  end if;
  if p_body is null or length(btrim(p_body)) = 0 or length(p_body) > 5000 then
    raise exception 'message required' using errcode = '22023';
  end if;
  insert into threads (student_id, subject, kind) values (sid, 'مشكلة في مادة / Course problem', 'course_issue')
    returning id into tid;
  insert into regrade_items (thread_id, course, issue, session_type, session_no, exam_type)
    values (tid, p_course, p_issue, p_session_type, p_session_no, p_exam_type);
  insert into thread_staff (thread_id, staff_name, via)
    select distinct tid, dc.staff_name, 'coordinator' from duty_coordination dc where dc.course = p_course
    on conflict do nothing;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;
revoke all on function public.start_course_issue(text, text, text, int, text, text) from public, anon;
grant execute on function public.start_course_issue(text, text, text, int, text, text) to authenticated;

-- staff reminders (0027) name the request type when one request is late
create or replace function app_private.kind_ar(k text) returns text
language sql immutable set search_path = pg_temp as
$$ select case k when 'absence' then 'طلب غياب' when 'regrade' then 'طلب إعادة تصحيح' when 'exam_excuse' then 'عذر امتحان'
                 when 'exam_clash' then 'طلب تعارض امتحانات' when 'withdraw' then 'طلب انسحاب' when 'question' then 'سؤال'
                 when 'course_issue' then 'طلب مشكلة في مادة'
                 else 'طلب' end $$;
