-- 0038 (owner, 2026-11-16): section / lab coordinators. A lecture absence goes to the course's lecture attendance
-- coordinator as before; a SECTION or LAB absence goes to the course's section coordinator(s) instead (fallback: the
-- lecture attendance coordinator when a course has none). The split below was reviewed by the owner: the course
-- coordinator when they teach that course's sections / labs, otherwise the TA with the most sessions; General
-- Microbiology has two (Somaya Belal, Kholoud Rakha). Lecture-only courses have no row and keep the lecture route.
-- Each TA reads only their own rows; only the admin writes (same rules as duty_coordination / duty_attendance).
-- Safe to run twice.

create table if not exists public.duty_sections (
  course text not null,
  staff_name text not null references public.staff(name) on update cascade on delete cascade,
  primary key (course, staff_name)
);
alter table public.duty_sections enable row level security;
create index if not exists duty_sections_staff_idx on public.duty_sections (staff_name);
revoke all on public.duty_sections from anon;
drop policy if exists duty_sections_read on public.duty_sections;
create policy duty_sections_read on public.duty_sections for select to authenticated
  using (staff_name = app_private.my_staff_name() or app_private.is_admin());
drop policy if exists duty_sections_admin on public.duty_sections;
create policy duty_sections_admin on public.duty_sections for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());

insert into public.duty_sections (course, staff_name)
select v.course, v.staff from (values
  ('Pharmaceutical Organic Chemistry I', 'Abdelrahman El Bahrawy'),
  ('Pharmaceutical Organic Chemistry III', 'Abdelrahman El Bahrawy'),
  ('Pharmaceutical Analytical Chemistry I', 'Norhan Alaa'),
  ('Medicinal Plants', 'Abdelaziz Farrag'),
  ('Biochemistry I', 'Raneem Adel'),
  ('Medical Microbiology', 'Somaya Belal'),
  ('Pharmaceutical Microbiology & Antimicrobials', 'Somaya Belal'),
  ('General Microbiology & Immunology', 'Somaya Belal'),
  ('General Microbiology & Immunology', 'Kholoud Rakha'),
  ('Medicinal Chemistry I', 'Tarek Alaa'),
  ('Medicinal Chemistry II', 'Asmaa Fawzy'),
  ('Pharmaceutical Dosage Forms I', 'Khaled El Khamisy'),
  ('Pharmaceutical Dosage Forms III', 'Merna Aboelnour'),
  ('Pharmacology I', 'Mohamed Salah'),
  ('Phytochemistry I', 'Menna Mohamed'),
  ('Pharmacognosy II', 'Omar El Saadany'),
  ('Scientific Writing & Communication Skills', 'Abdelrahman El Bahrawy'),
  ('Quality Control of Pharmaceuticals', 'Basmala Elkaref'),
  ('Physiology & Pathophysiology', 'Aya Mostafa'),
  ('Biopharmaceutics & Pharmacokinetics', 'Khaled El Khamisy'),
  ('Information Technology', 'Merna Tayel'),
  ('Food Analysis (Elective)', 'Sahar Salem'),
  ('Pharmacology III', 'Mohamed Salah'),
  ('First Aid & Basic Life Support', 'Hana El Sherif'),
  ('Community Pharmacy Practice', 'Menna Mohamed'),
  ('Hospital Pharmacy', 'Merna Tayel')
) v(course, staff)
where exists (select 1 from public.staff s where s.name = v.staff)          -- dev has no real staff: rows are skipped there
on conflict do nothing;

-- the new routing role
alter table public.thread_staff drop constraint if exists thread_staff_via_check;
alter table public.thread_staff add constraint thread_staff_via_check check (via in ('attendance', 'coordinator', 'section'));
alter table public.messages drop constraint if exists messages_sender_role_check;
alter table public.messages add constraint messages_sender_role_check
  check (sender_role is null or sender_role in ('advisor', 'coordinator', 'attendance', 'section', 'admin'));

-- absence: one conversation per course (0033); lecture rows -> lecture attendance coordinator, section / lab rows ->
-- section coordinator(s), or the lecture attendance coordinator when the course has none
create or replace function public.start_absence(p_items jsonb, p_body text)
returns bigint
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  sid text := app_private.my_student_id();
  c text;
  tid bigint;
  first_id bigint;
  has_lecture boolean;
  has_practical boolean;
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
    select bool_or(session_type = 'lecture'), bool_or(session_type <> 'lecture')
      into has_lecture, has_practical from absence_items where thread_id = tid;
    if has_practical and exists (select 1 from duty_sections ds where ds.course = c) then
      insert into thread_staff (thread_id, staff_name, via)
        select tid, ds.staff_name, 'section' from duty_sections ds where ds.course = c
      on conflict do nothing;
    elsif has_practical then
      has_lecture := true;                                   -- no section coordinator: the lecture route takes it
    end if;
    if has_lecture then
      insert into thread_staff (thread_id, staff_name, via)
        select distinct tid, da.staff_name, 'attendance' from duty_attendance da where c = any (da.lectures)
      on conflict do nothing;
    end if;
    insert into messages (thread_id, sender, body) values (tid, auth.uid(), btrim(p_body));
    first_id := coalesce(first_id, tid);
  end loop;
  return first_id;
end $$;
revoke all on function public.start_absence(jsonb, text) from public, anon;
grant execute on function public.start_absence(jsonb, text) to authenticated;

-- push title for a section coordinator's reply (body of 0030 otherwise unchanged)
create or replace function public.push_recipients(p_message_id bigint)
returns table (endpoint text, p256dh text, auth text, thread_id bigint, title text, body text)
language sql stable security definer set search_path = public, pg_temp as
$$
  with m as (
    select m.id, m.sender, m.sender_name, m.sender_role, t.id as tid, t.subject, t.student_id, t.routed, s.group_code,
           exists (select 1 from profiles p where p.user_id = m.sender and p.student_id = t.student_id) as from_student
      from messages m join threads t on t.id = m.thread_id join students s on s.id = t.student_id
     where m.id = p_message_id
  ), who as (
    select p.user_id from m join group_advisors ga on ga.group_code = m.group_code
      join profiles p on p.staff_name = ga.staff_name and p.role in ('advisor', 'admin')
     where m.from_student and not m.routed
    union
    select p.user_id from m join thread_staff ts on ts.thread_id = m.tid
      join profiles p on p.staff_name = ts.staff_name and p.role in ('advisor', 'admin')
     where m.from_student
    union
    select p.user_id from m join profiles p on p.student_id = m.student_id where not m.from_student
  )
  select ps.endpoint, ps.p256dh, ps.auth, m.tid,
         case when m.from_student then 'رسالة جديدة من طالب / New student message'
              when m.sender_role = 'coordinator' then 'رد من منسق المادة / Course coordinator reply'
              when m.sender_role = 'attendance' then 'رد من منسق الغياب / Attendance coordinator reply'
              when m.sender_role = 'section' then 'رد من منسق السكاشن / Section coordinator reply'
              when m.sender_role = 'advisor' then 'رد من المرشد / Advisor reply'
              else 'رد من إدارة البرنامج / Program reply' end,
         case when m.from_student or m.sender_name is null then m.subject else m.sender_name || ' · ' || m.subject end
    from m, who join push_subscriptions ps on ps.user_id = who.user_id
   where who.user_id <> m.sender
$$;
revoke all on function public.push_recipients(bigint) from public, anon, authenticated;
grant execute on function public.push_recipients(bigint) to service_role;
