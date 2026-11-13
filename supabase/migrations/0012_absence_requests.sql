-- 0012: step 9 - absence request. A student sends several (course, lecture/section/lab, week) rows plus a comment;
-- the advisor receives ONE thread. Rows are written only by start_absence (checks own year's courses).

-- course list per year (admin-managed; pre-filled from the lab schedule)
create table public.courses (
  id bigint generated always as identity primary key,
  cohort text not null check (length(btrim(cohort)) > 0),
  name text not null check (length(btrim(name)) between 1 and 200),
  unique (cohort, name)
);
alter table public.courses enable row level security;
create policy courses_read on public.courses for select to authenticated using (app_private.has_profile());
create policy courses_admin on public.courses for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());
revoke all on public.courses from anon;
insert into public.courses (cohort, name) select distinct cohort, course from public.duty_labs on conflict do nothing;

-- thread kind; not in the student's insert grant (0005), so only start_absence sets 'absence'
alter table public.threads add column kind text not null default 'question' check (kind in ('question', 'absence'));

-- the rows of one absence request; course is a text snapshot so removing a course keeps old requests readable
create table public.absence_items (
  id bigint generated always as identity primary key,
  thread_id bigint not null references public.threads(id) on delete cascade,
  course text not null check (length(btrim(course)) between 1 and 200),
  session_type text not null check (session_type in ('lecture', 'section', 'lab')),
  week smallint not null check (week between 1 and 15),
  unique (thread_id, course, session_type, week)
);
alter table public.absence_items enable row level security;
create index on public.absence_items (thread_id);
create policy absence_items_read on public.absence_items for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_id));   -- visible with the thread (threads RLS)
revoke all on public.absence_items from anon;
revoke insert, update, delete on public.absence_items from authenticated;

-- one transaction: thread + rows + comment, or nothing
create or replace function public.start_absence(p_items jsonb, p_body text) returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();      -- null for staff and for inactive students
  coh text;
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
  select cohort into coh from students where id = sid;
  if exists (select 1 from jsonb_array_elements(p_items) e
             where not exists (select 1 from courses c where c.cohort = coh and c.name = e->>'course')) then
    raise exception 'course not in your year' using errcode = '22023';
  end if;
  insert into threads (student_id, subject, kind) values (sid, 'غياب / Absence', 'absence') returning id into tid;
  insert into absence_items (thread_id, course, session_type, week)
    select distinct tid, e->>'course', e->>'type', (e->>'week')::smallint from jsonb_array_elements(p_items) e;
  insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
  return tid;
end $$;
revoke all on function public.start_absence(jsonb, text) from public, anon;
grant execute on function public.start_absence(jsonb, text) to authenticated;
