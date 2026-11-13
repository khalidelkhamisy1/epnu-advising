-- 0024: exam clash in cards (owner, 2026-11-13).
-- One clash request can hold several clash cards. Each card = two courses whose exams fall at the same time,
-- with the exam type (midterm / practical / final, like the exam excuse) and the date.
-- Each card is two regrade_items rows sharing clash_group (1, 2, ...). Written only through start_exam_clash;
-- the old course-request path no longer takes clashes. Safe to run twice.

alter table public.regrade_items add column if not exists clash_group smallint;
alter table public.regrade_items drop constraint if exists regrade_items_clash_group_check;
alter table public.regrade_items add constraint regrade_items_clash_group_check check (clash_group is null or clash_group between 1 and 10);

-- the same course may sit in two cards (it clashes with two others), so the card number joins the key
alter table public.regrade_items drop constraint if exists regrade_items_thread_course_type_key;
alter table public.regrade_items drop constraint if exists regrade_items_thread_group_course_type_key;
alter table public.regrade_items add constraint regrade_items_thread_group_course_type_key
  unique nulls not distinct (thread_id, clash_group, course, exam_type);

-- p_cards: [{"a": "...", "b": "...", "exam_type": "midterm|practical|final", "exam_date": "YYYY-MM-DD"}, ...]
create or replace function public.start_exam_clash(p_cards jsonb, p_body text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  tid bigint;
begin
  if sid is null then
    raise exception 'students only' using errcode = '42501';
  end if;
  if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards) not between 1 and 10 then
    raise exception 'send 1 to 10 clash cards' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_cards) e
              where coalesce(e->>'a', '') = '' or coalesce(e->>'b', '') = '' or e->>'a' = e->>'b'
                 or coalesce(e->>'exam_type', '') not in ('midterm', 'practical', 'final')
                 or coalesce(e->>'exam_date', '') !~ '^\d{4}-\d{2}-\d{2}$') then
    raise exception 'each card needs two different courses, an exam type and a date' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_cards) e
              where (e->>'exam_date')::date not between current_date - 180 and current_date + 180) then
    raise exception 'exam date out of range' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_cards)) <>
     (select count(distinct (least(e->>'a', e->>'b'), greatest(e->>'a', e->>'b'), e->>'exam_type', e->>'exam_date'))
        from jsonb_array_elements(p_cards) e) then
    raise exception 'a clash card is repeated' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_cards) e, lateral (values (e->>'a'), (e->>'b')) c(name)
              where c.name not in (select app_private.my_course_names())) then
    raise exception 'course not registered' using errcode = '22023';
  end if;
  if p_body is null or length(btrim(p_body)) = 0 then
    raise exception 'comment required' using errcode = '22023';
  end if;
  insert into threads (student_id, subject, kind) values (sid, 'تعارض امتحانات / Exam clash', 'exam_clash') returning id into tid;
  insert into regrade_items (thread_id, course, exam_type, exam_date, clash_group)
    select tid, c.name, e.v->>'exam_type', (e.v->>'exam_date')::date, e.n
      from jsonb_array_elements(p_cards) with ordinality e(v, n), lateral (values (e.v->>'a'), (e.v->>'b')) c(name);
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;                       -- clashes stay with the group's advisors (no course-staff routing), as before
end $$;
revoke all on function public.start_exam_clash(jsonb, text) from public, anon;
grant execute on function public.start_exam_clash(jsonb, text) to authenticated;

-- regrade (kept for old requests) and withdrawal still use the plain course list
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
                      when 'withdraw' then 'سحب مادة / Course withdrawal' end;
  if subj is null then
    raise exception 'unknown request type' using errcode = '22023';
  end if;
  if p_courses is null or cardinality(p_courses) not between 1 and 20 or array_position(p_courses, null) is not null then
    raise exception 'send 1 to 20 courses' using errcode = '22023';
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
