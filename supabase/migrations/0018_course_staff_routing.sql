-- 0018: step 14 (owner, 2026-11-13).
-- 1. A student sees, for each registered course, its course coordinator and its attendance coordinator.
-- 2. An absence request also reaches the attendance coordinator(s) of its courses; a regrade request also reaches
--    the course coordinator(s). They read the conversation and reply; only the advisor / admin close it.
-- The staff involved are snapshotted in thread_staff when the request is sent. Safe to run twice.

-- duty names that did not match the course list
update public.duty_coordination set course = 'Community Pharmacy Practice' where course = 'Community Pharmacy';
update public.duty_coordination set course = 'Food Analysis (Elective)' where course = 'Food Analysis';
update public.duty_coordination set course = 'Presentation Skills (Elective)' where course = 'Presentation Skills';
update public.duty_attendance set lectures = array_replace(array_replace(array_replace(array_replace(lectures,
    'Community Pharmacy', 'Community Pharmacy Practice'), 'Food Analysis', 'Food Analysis (Elective)'),
    'Presentation Skills', 'Presentation Skills (Elective)'), 'General', 'General Microbiology & Immunology')
 where lectures && array['Community Pharmacy', 'Food Analysis', 'Presentation Skills', 'General'];

create table if not exists public.thread_staff (
  thread_id bigint not null references public.threads(id) on delete cascade,
  staff_name text not null references public.staff(name) on update cascade on delete cascade,
  via text not null check (via in ('attendance', 'coordinator')),
  primary key (thread_id, staff_name)
);
alter table public.thread_staff enable row level security;
create index if not exists thread_staff_staff_idx on public.thread_staff (staff_name);
revoke all on public.thread_staff from anon;
revoke insert, update, delete on public.thread_staff from authenticated;

create or replace function app_private.involved_in_thread(tid bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from thread_staff ts where ts.thread_id = tid and ts.staff_name = app_private.my_staff_name()) $$;
create or replace function app_private.involved_with_student(sid text) returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from thread_staff ts join threads t on t.id = ts.thread_id
                   where t.student_id = sid and ts.staff_name = app_private.my_staff_name()) $$;
revoke all on function app_private.involved_in_thread(bigint) from public, anon;
revoke all on function app_private.involved_with_student(text) from public, anon;
grant execute on function app_private.involved_in_thread(bigint) to authenticated;
grant execute on function app_private.involved_with_student(text) to authenticated;

drop policy if exists thread_staff_read on public.thread_staff;
create policy thread_staff_read on public.thread_staff for select to authenticated
  using (staff_name = app_private.my_staff_name() or app_private.is_admin());

-- the involved staff read the thread (messages and request rows follow the thread) and the student's row
drop policy if exists threads_read on public.threads;
create policy threads_read on public.threads for select to authenticated
  using (student_id = app_private.my_student_id() or app_private.advises_student(student_id) or app_private.is_admin()
         or app_private.involved_in_thread(id));
drop policy if exists students_read on public.students;
create policy students_read on public.students for select to authenticated
  using (id = app_private.my_student_id() or app_private.advises_group(group_code) or app_private.is_admin()
         or app_private.involved_with_student(id));

create or replace function public.mark_thread_read(p_thread_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  if not exists (select 1 from threads t where t.id = p_thread_id
                 and (t.student_id = app_private.my_student_id() or app_private.advises_student(t.student_id)
                      or app_private.is_admin() or app_private.involved_in_thread(t.id))) then
    raise exception 'not your thread' using errcode = '42501';
  end if;
  insert into thread_reads (user_id, thread_id, read_at) values (auth.uid(), p_thread_id, now())
  on conflict (user_id, thread_id) do update set read_at = excluded.read_at;
end $$;

-- the student's own courses with their coordinators (students cannot read the duty tables)
create or replace function public.my_course_staff()
returns table (course text, coordinator text, attendance text)
language sql stable security definer set search_path = public, pg_temp as
$$
  select c.name,
         (select dc.staff_name from duty_coordination dc where dc.course = c.name),
         (select string_agg(distinct da.staff_name, '، ') from duty_attendance da where c.name = any (da.lectures))
    from student_courses sc join courses c on c.id = sc.course_id
   where sc.student_id = app_private.my_student_id()
   order by c.name
$$;
revoke all on function public.my_course_staff() from public, anon;
grant execute on function public.my_course_staff() to authenticated;

-- absence: + attendance coordinators of its courses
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
  insert into thread_staff (thread_id, staff_name, via)
    select distinct tid, da.staff_name, 'attendance' from duty_attendance da
     where da.lectures && array(select e->>'course' from jsonb_array_elements(p_items) e)
    on conflict do nothing;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;

-- regrade: + course coordinators of its courses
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
  insert into thread_staff (thread_id, staff_name, via)
    select distinct tid, dc.staff_name, 'coordinator' from duty_coordination dc where dc.course = any (p_courses)
    on conflict do nothing;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;

-- push: a student's message also notifies the involved staff
create or replace function public.push_recipients(p_message_id bigint)
returns table (endpoint text, p256dh text, auth text, thread_id bigint, title text, body text)
language sql stable security definer set search_path = public, pg_temp as
$$
  with m as (
    select m.id, m.sender, t.id as tid, t.subject, t.student_id, s.group_code,
           exists (select 1 from profiles p where p.user_id = m.sender and p.student_id = t.student_id) as from_student
      from messages m join threads t on t.id = m.thread_id join students s on s.id = t.student_id
     where m.id = p_message_id
  ), who as (
    select p.user_id from m join group_advisors ga on ga.group_code = m.group_code
      join profiles p on p.staff_name = ga.staff_name and p.role in ('advisor', 'admin')
     where m.from_student
    union
    select p.user_id from m join thread_staff ts on ts.thread_id = m.tid
      join profiles p on p.staff_name = ts.staff_name and p.role in ('advisor', 'admin')
     where m.from_student
    union
    select p.user_id from m join profiles p on p.student_id = m.student_id where not m.from_student
  )
  select ps.endpoint, ps.p256dh, ps.auth, m.tid,
         case when m.from_student then 'رسالة جديدة من طالب / New student message'
              else 'رد جديد من المرشد / Advisor reply' end,
         m.subject
    from m, who join push_subscriptions ps on ps.user_id = who.user_id
   where who.user_id <> m.sender
$$;
revoke all on function public.push_recipients(bigint) from public, anon, authenticated;
grant execute on function public.push_recipients(bigint) to service_role;
