-- 0033 (owner, 2026-11-14): an absence request or an exam excuse that covers several courses becomes one conversation
-- per course, so each attendance / course coordinator sees only their own course and replies to and ends it alone.
-- The student still sends once (same form, same message); the subject names the course ("غياب: X / Absence: X").
-- Checks are unchanged from 0012 / 0023. Returns the first conversation's id (the page goes to the request list when
-- more than one was made). Both group advisors still see every conversation, as before. Safe to run twice.

create or replace function public.start_absence(p_items jsonb, p_body text)
returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  c text;
  tid bigint;
  first_id bigint;
begin
  if sid is null then
    raise exception 'students only' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'send 1 to 30 rows' using errcode = '22023';
  end if;
  if p_body is null or length(btrim(p_body)) = 0 then
    raise exception 'comment required' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e
             where e->>'course' is null or e->>'course' not in (select app_private.my_course_names())) then
    raise exception 'course not registered' using errcode = '22023';
  end if;
  for c in select distinct e->>'course' from jsonb_array_elements(p_items) e order by 1 loop
    insert into threads (student_id, subject, kind)
      values (sid, 'غياب: ' || c || ' / Absence: ' || c, 'absence') returning id into tid;
    insert into absence_items (thread_id, course, session_type, week)
      select distinct tid, e->>'course', e->>'type', (e->>'week')::smallint
        from jsonb_array_elements(p_items) e where e->>'course' = c;
    insert into thread_staff (thread_id, staff_name, via)
      select distinct tid, da.staff_name, 'attendance' from duty_attendance da where c = any (da.lectures)
    on conflict do nothing;
    insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
    first_id := coalesce(first_id, tid);
  end loop;
  return first_id;
end $$;
revoke all on function public.start_absence(jsonb, text) from public, anon;
grant execute on function public.start_absence(jsonb, text) to authenticated;

create or replace function public.start_exam_excuse(p_items jsonb, p_reason text, p_body text)
returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  c text;
  tid bigint;
  first_id bigint;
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
  for c in select distinct e->>'course' from jsonb_array_elements(p_items) e order by 1 loop
    insert into threads (student_id, subject, kind, excuse_reason)
      values (sid, 'عذر امتحان: ' || c || ' / Exam excuse: ' || c, 'exam_excuse', p_reason) returning id into tid;
    insert into regrade_items (thread_id, course, exam_type, exam_date)
      select tid, e->>'course', e->>'exam_type', (e->>'exam_date')::date
        from jsonb_array_elements(p_items) e where e->>'course' = c;
    insert into thread_staff (thread_id, staff_name, via)
      select distinct tid, dc.staff_name, 'coordinator' from duty_coordination dc where dc.course = c
    on conflict do nothing;
    insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
    first_id := coalesce(first_id, tid);
  end loop;
  return first_id;
end $$;
revoke all on function public.start_exam_excuse(jsonb, text, text) from public, anon;
grant execute on function public.start_exam_excuse(jsonb, text, text) to authenticated;
