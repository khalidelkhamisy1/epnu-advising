-- 0001_init: core tables, helper functions, row level security.
-- Privacy model (CLAUDE.md, PERMISSIONS.md):
--   student  -> own row, own threads/messages, own group's announcements, own advisors' office hours, own bookings
--   advisor  -> students of the group(s) they advise, those students' threads, notes, bookings on own slots, own duties
--   admin    -> everything
--   national_id / phone live in student_private: admin only. anon: nothing.

-- ---------------------------------------------------------------- reference data
create table public.groups (
  code text primary key,                       -- AG-01 .. AG-14
  cohort text not null,
  number int not null,
  expected_count int not null
);
alter table public.groups enable row level security;

create table public.staff (
  name text primary key,                       -- canonical name (data/aliases.json)
  title text not null default 'Teaching Assistant',
  is_advisor boolean not null default false
);
alter table public.staff enable row level security;

create table public.group_advisors (
  group_code text not null references public.groups(code) on update cascade,
  staff_name text not null references public.staff(name) on update cascade,
  primary key (group_code, staff_name)
);
alter table public.group_advisors enable row level security;

create table public.students (
  id text primary key,                         -- university ID, e.g. 26311001
  name text,
  email text,
  cohort text not null,
  group_code text references public.groups(code) on update cascade,
  active boolean not null default true
);
alter table public.students enable row level security;
create index on public.students (group_code);

create table public.student_private (          -- admin only
  student_id text primary key references public.students(id) on delete cascade,
  national_id text,
  phone text
);
alter table public.student_private enable row level security;

-- one row per auth user
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('student', 'advisor', 'admin')),
  student_id text unique references public.students(id) on delete cascade,
  staff_name text unique references public.staff(name) on update cascade,
  must_choose_password boolean not null default true,
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  check ((role = 'student') = (student_id is not null))
);
alter table public.profiles enable row level security;

-- ---------------------------------------------------------------- helper functions (security definer, fixed search_path)
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from profiles where user_id = auth.uid() $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'admin' from profiles where user_id = auth.uid()), false) $$;

create or replace function public.my_student_id() returns text
language sql stable security definer set search_path = public as
$$ select student_id from profiles where user_id = auth.uid() $$;

create or replace function public.my_staff_name() returns text
language sql stable security definer set search_path = public as
$$ select staff_name from profiles where user_id = auth.uid() $$;

create or replace function public.advises_group(g text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from group_advisors ga
                  where ga.group_code = g and ga.staff_name = (select staff_name from profiles where user_id = auth.uid())) $$;

create or replace function public.advises_student(sid text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from students s where s.id = sid and public.advises_group(s.group_code)) $$;

create or replace function public.my_group() returns text
language sql stable security definer set search_path = public as
$$ select s.group_code from students s join profiles p on p.student_id = s.id where p.user_id = auth.uid() $$;

revoke all on function public.my_role, public.is_admin, public.my_student_id, public.my_staff_name,
  public.advises_group, public.advises_student, public.my_group from anon, public;
grant execute on function public.my_role, public.is_admin, public.my_student_id, public.my_staff_name,
  public.advises_group, public.advises_student, public.my_group to authenticated;

-- ---------------------------------------------------------------- advising work
create table public.threads (
  id bigint generated always as identity primary key,
  student_id text not null references public.students(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 200),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.threads enable row level security;
create index on public.threads (student_id);

create table public.messages (
  id bigint generated always as identity primary key,
  thread_id bigint not null references public.threads(id) on delete cascade,
  sender uuid not null default auth.uid() references auth.users(id),
  body text not null check (length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
create index on public.messages (thread_id);

create table public.student_notes (            -- advisor-private notes; students never read them
  id bigint generated always as identity primary key,
  student_id text not null references public.students(id) on delete cascade,
  author uuid not null default auth.uid() references auth.users(id),
  body text not null check (length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
alter table public.student_notes enable row level security;

create table public.announcements (
  id bigint generated always as identity primary key,
  group_code text not null references public.groups(code) on update cascade,
  author uuid not null default auth.uid() references auth.users(id),
  title text not null check (length(title) between 1 and 200),
  body text not null check (length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;

create table public.office_hours (
  id bigint generated always as identity primary key,
  staff_name text not null references public.staff(name) on update cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  location text,
  capacity int not null default 1 check (capacity between 1 and 50)
);
alter table public.office_hours enable row level security;

create table public.bookings (
  id bigint generated always as identity primary key,
  slot_id bigint not null references public.office_hours(id) on delete cascade,
  student_id text not null references public.students(id) on delete cascade,
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (slot_id, student_id)
);
alter table public.bookings enable row level security;

-- ---------------------------------------------------------------- TA duties (from data/clean/duties.json)
create table public.duty_coordination (
  staff_name text not null references public.staff(name) on update cascade,
  course text not null,
  primary key (course)
);
alter table public.duty_coordination enable row level security;

create table public.duty_tutorials (
  id bigint generated always as identity primary key,
  staff_name text not null references public.staff(name) on update cascade,
  course text not null, day text not null, hours numeric not null
);
alter table public.duty_tutorials enable row level security;

create table public.duty_labs (
  id bigint generated always as identity primary key,
  staff_name text references public.staff(name) on update cascade,   -- null: no TA in the source
  cohort text not null, day text not null, time_slot text not null, lab text,
  course text not null, section text not null, student_range text, week text
);
alter table public.duty_labs enable row level security;

create table public.duty_attendance (
  id bigint generated always as identity primary key,
  staff_name text not null references public.staff(name) on update cascade,
  day text not null, lectures text[] not null, hours numeric not null
);
alter table public.duty_attendance enable row level security;

create table public.duty_summary (
  staff_name text primary key references public.staff(name) on update cascade,
  teaching_hours numeric, tutorial_hours numeric, lab_hours numeric, attendance_hours numeric,
  special text[] not null default '{}'
);
alter table public.duty_summary enable row level security;

-- ---------------------------------------------------------------- policies
-- reference data: any signed-in user (students need their advisors' names)
create policy groups_read on public.groups for select to authenticated using (auth.uid() is not null);
create policy staff_read on public.staff for select to authenticated using (auth.uid() is not null);
create policy group_advisors_read on public.group_advisors for select to authenticated using (auth.uid() is not null);
create policy groups_admin on public.groups for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy staff_admin on public.staff for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy group_advisors_admin on public.group_advisors for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- students
create policy students_read on public.students for select to authenticated
  using (id = public.my_student_id() or public.advises_group(group_code) or public.is_admin());
create policy students_admin on public.students for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- private data: admin only
create policy student_private_admin on public.student_private for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- profiles: own row; admin all. Users change their own row only through the functions below.
create policy profiles_read on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy profiles_admin on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- threads
create policy threads_read on public.threads for select to authenticated
  using (student_id = public.my_student_id() or public.advises_student(student_id) or public.is_admin());
create policy threads_student_insert on public.threads for insert to authenticated
  with check (student_id = public.my_student_id());
create policy threads_status on public.threads for update to authenticated
  using (student_id = public.my_student_id() or public.advises_student(student_id) or public.is_admin())
  with check (student_id = public.my_student_id() or public.advises_student(student_id) or public.is_admin());

-- messages: visible with the thread; sender is always the caller
create policy messages_read on public.messages for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender = auth.uid() and exists (select 1 from public.threads t where t.id = thread_id and t.status <> 'closed'));

-- advisor notes: advisors of the student's group and admin
create policy notes_rw on public.student_notes for all to authenticated
  using (public.advises_student(student_id) or public.is_admin())
  with check ((public.advises_student(student_id) and author = auth.uid()) or public.is_admin());

-- announcements: the group's students and advisors read; advisors post
create policy ann_read on public.announcements for select to authenticated
  using (group_code = public.my_group() or public.advises_group(group_code) or public.is_admin());
create policy ann_write on public.announcements for insert to authenticated
  with check ((public.advises_group(group_code) and author = auth.uid()) or public.is_admin());
create policy ann_delete on public.announcements for delete to authenticated
  using (author = auth.uid() or public.is_admin());

-- office hours: a student sees own advisors' slots; staff manage their own
create policy oh_read on public.office_hours for select to authenticated
  using (staff_name = public.my_staff_name() or public.is_admin()
         or exists (select 1 from public.group_advisors ga where ga.staff_name = office_hours.staff_name
                    and ga.group_code = public.my_group()));
create policy oh_write on public.office_hours for all to authenticated
  using (staff_name = public.my_staff_name() or public.is_admin())
  with check (staff_name = public.my_staff_name() or public.is_admin());

-- bookings: student books own advisors' slots; slot owner and admin see them
create policy bookings_read on public.bookings for select to authenticated
  using (student_id = public.my_student_id() or public.is_admin()
         or exists (select 1 from public.office_hours o where o.id = slot_id and o.staff_name = public.my_staff_name()));
create policy bookings_insert on public.bookings for insert to authenticated
  with check (student_id = public.my_student_id()
              and exists (select 1 from public.office_hours o join public.group_advisors ga on ga.staff_name = o.staff_name
                          where o.id = slot_id and ga.group_code = public.my_group() and o.starts_at > now()));
create policy bookings_delete on public.bookings for delete to authenticated
  using (student_id = public.my_student_id() or public.is_admin());

-- duties: own rows; admin all
create policy duty_coord_read on public.duty_coordination for select to authenticated using (staff_name = public.my_staff_name() or public.is_admin());
create policy duty_tut_read on public.duty_tutorials for select to authenticated using (staff_name = public.my_staff_name() or public.is_admin());
create policy duty_labs_read on public.duty_labs for select to authenticated using (staff_name = public.my_staff_name() or public.is_admin());
create policy duty_att_read on public.duty_attendance for select to authenticated using (staff_name = public.my_staff_name() or public.is_admin());
create policy duty_sum_read on public.duty_summary for select to authenticated using (staff_name = public.my_staff_name() or public.is_admin());
create policy duty_coord_admin on public.duty_coordination for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy duty_tut_admin on public.duty_tutorials for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy duty_labs_admin on public.duty_labs for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy duty_att_admin on public.duty_attendance for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy duty_sum_admin on public.duty_summary for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- user-callable functions
-- first login: keep or change password is done by Supabase Auth; this only clears the flag / sets language
create or replace function public.finish_first_login() returns void
language sql security definer set search_path = public as
$$ update profiles set must_choose_password = false where user_id = auth.uid() $$;

create or replace function public.set_lang(l text) returns void
language sql security definer set search_path = public as
$$ update profiles set lang = l where user_id = auth.uid() and l in ('ar', 'en') $$;

-- thread bookkeeping: a reply from staff marks the thread answered, a student message re-opens it
create or replace function public.touch_thread() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  update threads set updated_at = now(),
         status = case when (select role from profiles where user_id = new.sender) = 'student' then 'open' else 'answered' end
   where id = new.thread_id and status <> 'closed';
  return new;
end $$;
create trigger messages_touch after insert on public.messages for each row execute function public.touch_thread();

revoke all on function public.finish_first_login, public.set_lang from anon, public;
grant execute on function public.finish_first_login, public.set_lang to authenticated;

-- no table privileges for anonymous visitors
revoke all on all tables in schema public from anon;
