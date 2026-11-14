-- 0029 (owner, 2026-11-14): a course problem (0028) about missing content or an explanation may name several
-- lectures or sections at once, like the absence weeks. session_no (one number) becomes session_nos (a list).
-- Requests already sent keep their number as a one-item list. Safe to run twice.

alter table public.regrade_items drop constraint if exists regrade_items_session_check;
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'regrade_items' and column_name = 'session_no') then
    alter table public.regrade_items alter column session_no type smallint[]
      using case when session_no is null then null else array[session_no] end;
    alter table public.regrade_items rename column session_no to session_nos;
  end if;
end $$;
alter table public.regrade_items add constraint regrade_items_session_check
  check ((session_type is null and session_nos is null)
         or (session_type in ('lecture', 'section') and cardinality(session_nos) between 1 and 30
             and 1 <= all (session_nos) and 30 >= all (session_nos)));

drop function if exists public.start_course_issue(text, text, text, int, text, text);
create or replace function public.start_course_issue(p_course text, p_issue text, p_session_type text, p_session_nos int[],
                                                     p_exam_type text, p_body text)
returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  tid bigint;
  nos smallint[];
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
    p_session_type := null;
  elsif p_issue = 'activity' then
    p_session_type := null; p_exam_type := null;
  else
    if p_session_type is null or p_session_type not in ('lecture', 'section')
       or coalesce(cardinality(p_session_nos), 0) not between 1 and 30
       or exists (select 1 from unnest(p_session_nos) x where x is null or x not between 1 and 30) then
      raise exception 'pick lecture or section and its numbers' using errcode = '22023';
    end if;
    select array_agg(distinct x::smallint order by x::smallint) into nos from unnest(p_session_nos) x;
    p_exam_type := null;
  end if;
  if p_body is null or length(btrim(p_body)) = 0 or length(p_body) > 5000 then
    raise exception 'message required' using errcode = '22023';
  end if;
  insert into threads (student_id, subject, kind) values (sid, 'مشكلة في مادة / Course problem', 'course_issue')
    returning id into tid;
  insert into regrade_items (thread_id, course, issue, session_type, session_nos, exam_type)
    values (tid, p_course, p_issue, p_session_type, nos, p_exam_type);
  insert into thread_staff (thread_id, staff_name, via)
    select distinct tid, dc.staff_name, 'coordinator' from duty_coordination dc where dc.course = p_course
    on conflict do nothing;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;
revoke all on function public.start_course_issue(text, text, text, int[], text, text) from public, anon;
grant execute on function public.start_course_issue(text, text, text, int[], text, text) to authenticated;
