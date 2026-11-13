-- 0013: step 10 - a student's registered courses (chosen once after first login, editable) and the midterm regrade
-- request. Absence and regrade accept only the caller's registered courses. All writes go through functions.

create table public.student_courses (
  student_id text not null references public.students(id) on delete cascade,
  course_id bigint not null references public.courses(id) on delete cascade,
  primary key (student_id, course_id)
);
alter table public.student_courses enable row level security;
create index on public.student_courses (course_id);
create policy student_courses_read on public.student_courses for select to authenticated
  using (student_id = app_private.my_student_id() or app_private.advises_student(student_id) or app_private.is_admin());
revoke all on public.student_courses from anon;
revoke insert, update, delete on public.student_courses from authenticated;

-- replace the caller's whole course set in one transaction
create or replace function public.set_my_courses(p_course_ids bigint[]) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
declare sid text := app_private.my_student_id();
begin
  if sid is null then
    raise exception 'students only' using errcode = '42501';
  end if;
  if p_course_ids is null or cardinality(p_course_ids) not between 1 and 40 or array_position(p_course_ids, null) is not null then
    raise exception 'pick 1 to 40 courses' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_course_ids) x(id) where not exists (select 1 from courses c where c.id = x.id)) then
    raise exception 'unknown course' using errcode = '22023';
  end if;
  delete from student_courses where student_id = sid;
  insert into student_courses (student_id, course_id) select distinct sid, x.id from unnest(p_course_ids) x(id);
end $$;
revoke all on function public.set_my_courses(bigint[]) from public, anon;
grant execute on function public.set_my_courses(bigint[]) to authenticated;

-- names of the caller's registered courses (used by both request functions)
create or replace function app_private.my_course_names() returns setof text
language sql stable security definer set search_path = public, pg_temp as
$$ select c.name from student_courses sc join courses c on c.id = sc.course_id where sc.student_id = app_private.my_student_id() $$;
revoke all on function app_private.my_course_names() from public, anon;
grant execute on function app_private.my_course_names() to authenticated;

-- absence: registered courses instead of "own year" (0012)
create or replace function public.start_absence(p_items jsonb, p_body text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  tid bigint;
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
  insert into threads (student_id, subject, kind) values (sid, 'غياب / Absence', 'absence') returning id into tid;
  insert into absence_items (thread_id, course, session_type, week)
    select distinct tid, e->>'course', e->>'type', (e->>'week')::smallint from jsonb_array_elements(p_items) e;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;

-- midterm regrade request
alter table public.threads drop constraint threads_kind_check;
alter table public.threads add constraint threads_kind_check check (kind in ('question', 'absence', 'regrade'));

create table public.regrade_items (
  id bigint generated always as identity primary key,
  thread_id bigint not null references public.threads(id) on delete cascade,
  course text not null check (length(btrim(course)) between 1 and 200),
  unique (thread_id, course)
);
alter table public.regrade_items enable row level security;
create index on public.regrade_items (thread_id);
create policy regrade_items_read on public.regrade_items for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_id));   -- visible with the thread (threads RLS)
revoke all on public.regrade_items from anon;
revoke insert, update, delete on public.regrade_items from authenticated;

create or replace function public.start_regrade(p_courses text[], p_body text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  tid bigint;
begin
  if sid is null then
    raise exception 'students only' using errcode = '42501';
  end if;
  if p_courses is null or cardinality(p_courses) not between 1 and 20 then
    raise exception 'send 1 to 20 courses' using errcode = '22023';
  end if;
  if p_body is null or length(btrim(p_body)) = 0 then
    raise exception 'comment required' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_courses) x(name)
             where x.name is null or x.name not in (select app_private.my_course_names())) then
    raise exception 'course not registered' using errcode = '22023';
  end if;
  insert into threads (student_id, subject, kind)
    values (sid, 'إعادة تصحيح ميدتيرم / Midterm regrade', 'regrade') returning id into tid;
  insert into regrade_items (thread_id, course) select distinct tid, x.name from unnest(p_courses) x(name);
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;
revoke all on function public.start_regrade(text[], text) from public, anon;
grant execute on function public.start_regrade(text[], text) to authenticated;
