-- 0023: exam excuse details (owner, 2026-11-13).
-- Each course row of an exam excuse gets the exam type (midterm / practical / final) and the exam date.
-- The request gets the reason: 'medical' (the form tells the student what the medical report must include, with the
-- official Republic-eagle stamp) or 'other' (the student writes the reason in the comment).
-- Students write these only through start_exam_excuse (no insert / update grant on the new columns). Safe to run twice.

alter table public.regrade_items add column if not exists exam_type text;
alter table public.regrade_items add column if not exists exam_date date;
alter table public.regrade_items drop constraint if exists regrade_items_exam_type_check;
alter table public.regrade_items add constraint regrade_items_exam_type_check
  check (exam_type is null or exam_type in ('midterm', 'practical', 'final'));

-- one row per (course, exam type): a student may miss the midterm and the practical of the same course
alter table public.regrade_items drop constraint if exists regrade_items_thread_id_course_key;
alter table public.regrade_items drop constraint if exists regrade_items_thread_course_type_key;
alter table public.regrade_items add constraint regrade_items_thread_course_type_key
  unique nulls not distinct (thread_id, course, exam_type);

alter table public.threads add column if not exists excuse_reason text;
alter table public.threads drop constraint if exists threads_excuse_reason_check;
alter table public.threads add constraint threads_excuse_reason_check
  check (excuse_reason is null or excuse_reason in ('medical', 'other'));

-- p_items: [{"course": "...", "exam_type": "midterm|practical|final", "exam_date": "YYYY-MM-DD"}, ...]
drop function if exists public.start_exam_excuse(jsonb, text, boolean, text);   -- an earlier dev draft had a pledge flag
create or replace function public.start_exam_excuse(p_items jsonb, p_reason text, p_body text)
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
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'send 1 to 20 courses' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e
              where coalesce(e->>'course', '') = ''
                 or coalesce(e->>'exam_type', '') not in ('midterm', 'practical', 'final')
                 or coalesce(e->>'exam_date', '') !~ '^\d{4}-\d{2}-\d{2}$') then
    raise exception 'each row needs a course, an exam type and a date' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e
              where (e->>'exam_date')::date not between current_date - 180 and current_date + 60) then
    raise exception 'exam date out of range' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_items)) <> (select count(distinct (e->>'course', e->>'exam_type')) from jsonb_array_elements(p_items) e) then
    raise exception 'a course and exam type is repeated' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where e->>'course' not in (select app_private.my_course_names())) then
    raise exception 'course not registered' using errcode = '22023';
  end if;
  if p_reason is null or p_reason not in ('medical', 'other') then
    raise exception 'pick a reason' using errcode = '22023';
  end if;
  if p_body is null or length(btrim(p_body)) = 0 then
    raise exception 'comment required' using errcode = '22023';
  end if;
  insert into threads (student_id, subject, kind, excuse_reason)
    values (sid, 'عذر امتحان / Exam excuse', 'exam_excuse', p_reason) returning id into tid;
  insert into regrade_items (thread_id, course, exam_type, exam_date)
    select tid, e->>'course', e->>'exam_type', (e->>'exam_date')::date from jsonb_array_elements(p_items) e;
  insert into thread_staff (thread_id, staff_name, via)
    select distinct tid, dc.staff_name, 'coordinator' from duty_coordination dc
     where dc.course in (select e->>'course' from jsonb_array_elements(p_items) e)
    on conflict do nothing;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;
revoke all on function public.start_exam_excuse(jsonb, text, text) from public, anon;
grant execute on function public.start_exam_excuse(jsonb, text, text) to authenticated;

-- exam excuses now go through start_exam_excuse only (the old path had no type, date or reason)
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
  if p_kind = 'regrade' then
    insert into thread_staff (thread_id, staff_name, via)
      select distinct tid, dc.staff_name, 'coordinator' from duty_coordination dc where dc.course = any (p_courses)
      on conflict do nothing;
  end if;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;
