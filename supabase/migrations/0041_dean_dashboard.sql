-- 0041 (owner, 2026-11-16): step 18 (written as 0037 on its branch; renumbered after master's 0037-0040) - a read-only "dean" role and the dean dashboard (the admin sees it too).
-- The dean matches no existing policy (every policy checks student / advisor / admin), so by default he reads nothing.
-- What he may read is granted here, and only that:
--   * request_log (counts, no message text) and the student list (id, name, cohort, group; national ID and phone live
--     in student_private, which stays admin-only),
--   * dashboard functions below, each refusing anyone who is not dean or admin,
--   * whole conversations through dean_thread(), never a psychological-support one (owner, 2026-11-16).
-- He writes nothing: no table grant, no policy for insert / update / delete, and no function here writes.
-- No new table. Safe to run twice.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student', 'advisor', 'admin', 'dean'));

create or replace function app_private.is_dean() returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce((select role = 'dean' from profiles where user_id = auth.uid()), false) $$;
create or replace function app_private.is_dean_or_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce((select role in ('dean', 'admin') from profiles where user_id = auth.uid()), false) $$;
revoke all on function app_private.is_dean(), app_private.is_dean_or_admin() from public, anon;
grant execute on function app_private.is_dean(), app_private.is_dean_or_admin() to authenticated;   -- used inside policies

drop policy if exists request_log_dean_read on public.request_log;
create policy request_log_dean_read on public.request_log for select to authenticated using (app_private.is_dean());
drop policy if exists students_dean_read on public.students;
create policy students_dean_read on public.students for select to authenticated using (app_private.is_dean());

-- ------------------------------------------------------------------ overview: students, staff, requests now
create or replace function public.dean_overview() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as
$$
declare r jsonb;
begin
  if not app_private.is_dean_or_admin() then
    raise exception 'dean or admin only' using errcode = '42501';
  end if;
  with acc as (
    select s.id, s.cohort, s.group_code, s.active, p.user_id is not null has_login, u.last_sign_in_at
      from students s left join profiles p on p.student_id = s.id left join auth.users u on u.id = p.user_id
  )
  select jsonb_build_object(
    'students_active', (select count(*) from acc where active),
    'students_inactive', (select count(*) from acc where not active),
    'accounts', (select count(*) from acc where has_login and active),
    'signed_in', (select count(*) from acc where active and last_sign_in_at is not null),
    'active_7d', (select count(*) from acc where active and last_sign_in_at > now() - interval '7 days'),
    'with_courses', (select count(distinct sc.student_id) from student_courses sc join students s on s.id = sc.student_id and s.active),
    'by_cohort', coalesce((select jsonb_agg(jsonb_build_object('cohort', cohort, 'n', n, 'signed_in', si) order by cohort)
                 from (select cohort, count(*) n, count(*) filter (where last_sign_in_at is not null) si
                         from acc where active group by 1) x), '[]'),
    'by_group', coalesce((select jsonb_agg(jsonb_build_object('group', g.code, 'cohort', g.cohort, 'n', coalesce(x.n, 0),
                 'signed_in', coalesce(x.si, 0), 'advisors', coalesce(ad.names, '{}')) order by g.code)
                 from groups g
                 left join (select group_code, count(*) n, count(*) filter (where last_sign_in_at is not null) si
                              from acc where active group by 1) x on x.group_code = g.code
                 left join (select group_code, array_agg(staff_name order by staff_name) names from group_advisors group by 1) ad
                        on ad.group_code = g.code), '[]'),
    'staff_total', (select count(*) from staff),
    'advisors', (select count(distinct staff_name) from group_advisors),
    'staff_logins', (select count(*) from profiles where role in ('advisor', 'admin') and staff_name is not null),
    'staff_signed_in', (select count(*) from profiles p join auth.users u on u.id = p.user_id
                         where p.role in ('advisor', 'admin') and p.staff_name is not null and u.last_sign_in_at is not null),
    'groups', (select count(*) from groups),
    'open_now', (select count(*) from threads where status = 'open'),
    'overdue_48h', (select count(*) from threads where status = 'open' and waiting_since < now() - interval '48 hours')
  ) into r;
  return r;
end $$;
revoke all on function public.dean_overview() from public, anon;
grant execute on function public.dean_overview() to authenticated;

-- ------------------------------------------------------------------ per staff member, for a date range
create or replace function public.dean_staff(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as
$$
declare r jsonb;
begin
  if not app_private.is_dean_or_admin() then
    raise exception 'dean or admin only' using errcode = '42501';
  end if;
  with l as (select * from request_log where created_at >= p_from and created_at < p_to),
  grp as (select staff_name, array_agg(group_code order by group_code) groups from group_advisors group by 1),
  stu as (select ga.staff_name, count(distinct s.id) n from group_advisors ga join students s on s.group_code = ga.group_code and s.active group by 1),
  rec as (select ga.staff_name, count(distinct l.thread_id) n,
                 count(distinct l.thread_id) filter (where l.first_reply_at is not null and l.first_reply_at - l.created_at <= interval '48 hours') n48
            from l join group_advisors ga on ga.group_code = l.group_code group by 1),
  fr as (select first_reply_by staff_name, count(*) n, round(avg(extract(epoch from first_reply_at - created_at) / 3600)::numeric, 1) h
           from l where first_reply_by is not null group by 1),
  rep as (select x staff_name, count(*) n from l, unnest(l.repliers) x group by 1),
  opn as (select ga.staff_name, count(distinct t.id) o,
                 count(distinct t.id) filter (where t.waiting_since < now() - interval '48 hours') od
            from threads t join students s on s.id = t.student_id join group_advisors ga on ga.group_code = s.group_code
           where t.status = 'open' group by 1),
  oh as (select o.staff_name, count(distinct o.id) slots, count(b.id) booked
           from office_hours o left join bookings b on b.slot_id = o.id
          where o.starts_at >= p_from and o.starts_at < p_to group by 1),
  lastm as (select p.staff_name, max(m.created_at) t from messages m join profiles p on p.user_id = m.sender
             where p.staff_name is not null group by 1),
  login as (select p.staff_name, u.last_sign_in_at from profiles p join auth.users u on u.id = p.user_id where p.staff_name is not null)
  select coalesce(jsonb_agg(jsonb_build_object(
    'staff', s.name, 'is_advisor', s.is_advisor, 'groups', coalesce(grp.groups, '{}'), 'students', coalesce(stu.n, 0),
    'received', coalesce(rec.n, 0), 'answered_48h', coalesce(rec.n48, 0),
    'first_replies', coalesce(fr.n, 0), 'avg_first_reply_hours', fr.h, 'replied_in', coalesce(rep.n, 0),
    'open_now', coalesce(opn.o, 0), 'overdue_now', coalesce(opn.od, 0),
    'office_slots', coalesce(oh.slots, 0), 'office_booked', coalesce(oh.booked, 0),
    'last_reply_at', lastm.t, 'has_login', login.staff_name is not null, 'last_sign_in_at', login.last_sign_in_at
  ) order by s.name), '[]')
  into r
  from staff s
  left join grp on grp.staff_name = s.name left join stu on stu.staff_name = s.name left join rec on rec.staff_name = s.name
  left join fr on fr.staff_name = s.name left join rep on rep.staff_name = s.name left join opn on opn.staff_name = s.name
  left join oh on oh.staff_name = s.name left join lastm on lastm.staff_name = s.name left join login on login.staff_name = s.name;
  return r;
end $$;
revoke all on function public.dean_staff(timestamptz, timestamptz) from public, anon;
grant execute on function public.dean_staff(timestamptz, timestamptz) to authenticated;

-- ------------------------------------------------------------------ one staff member's conversations (no support)
create or replace function public.dean_staff_threads(p_staff text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as
$$
declare r jsonb;
begin
  if not app_private.is_dean_or_admin() then
    raise exception 'dean or admin only' using errcode = '42501';
  end if;
  with mine as (
    select t.id from threads t join students s on s.id = t.student_id join group_advisors ga on ga.group_code = s.group_code
     where ga.staff_name = p_staff
    union select ts.thread_id from thread_staff ts where ts.staff_name = p_staff
    union select m.thread_id from messages m join profiles p on p.user_id = m.sender where p.staff_name = p_staff
  )
  select coalesce(jsonb_agg(x order by x->>'updated_at' desc), '[]') into r from (
    select jsonb_build_object('id', t.id, 'subject', t.subject, 'kind', coalesce(t.kind, 'question'), 'status', t.status,
             'student_id', t.student_id, 'student_name', s.name, 'group', s.group_code,
             'created_at', t.created_at, 'updated_at', t.updated_at,
             'staff_msgs', (select count(*) from messages m join profiles p on p.user_id = m.sender
                             where m.thread_id = t.id and p.staff_name = p_staff),
             'first_staff_reply_at', (select min(m.created_at) from messages m join profiles p on p.user_id = m.sender
                                       where m.thread_id = t.id and p.staff_name = p_staff)) x
      from threads t join students s on s.id = t.student_id
     where t.id in (select id from mine) and coalesce(t.kind, 'question') <> 'support'
     order by t.updated_at desc limit 300) q;
  return r;
end $$;
revoke all on function public.dean_staff_threads(text) from public, anon;
grant execute on function public.dean_staff_threads(text) to authenticated;

-- ------------------------------------------------------------------ one conversation, read-only (no support)
create or replace function public.dean_thread(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as
$$
declare th record; r jsonb;
begin
  if not app_private.is_dean_or_admin() then
    raise exception 'dean or admin only' using errcode = '42501';
  end if;
  select t.*, s.name student_name, s.group_code into th from threads t join students s on s.id = t.student_id where t.id = p_id;
  if not found then return null; end if;
  if coalesce(th.kind, 'question') = 'support' then
    raise exception 'psychological support conversations are private' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'id', th.id, 'subject', th.subject, 'kind', coalesce(th.kind, 'question'), 'status', th.status,
    'student_id', th.student_id, 'student_name', th.student_name, 'group', th.group_code,
    'created_at', th.created_at, 'closed_at', th.closed_at, 'closed_by', th.closed_by,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'at', m.created_at, 'body', m.body,
                  'from_student', p.role = 'student', 'who', case when p.role = 'student' then th.student_name else m.sender_name end,
                  'role', m.sender_role) order by m.id)
                  from messages m left join profiles p on p.user_id = m.sender where m.thread_id = th.id), '[]')
  ) into r;
  return r;
end $$;
revoke all on function public.dean_thread(bigint) from public, anon;
grant execute on function public.dean_thread(bigint) to authenticated;

-- ------------------------------------------------------------------ the existing statistics (0020 / 0035) for the dean too
create or replace function public.admin_stats(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as
$$
declare r jsonb;
begin
  if not app_private.is_dean_or_admin() then
    raise exception 'dean or admin only' using errcode = '42501';
  end if;
  with l as (select * from request_log where created_at >= p_from and created_at < p_to)
  select jsonb_build_object(
    'total', (select count(*) from l),
    'replied', (select count(*) from l where first_reply_at is not null),
    'avg_reply_hours', (select round(avg(extract(epoch from first_reply_at - created_at) / 3600)::numeric, 1) from l),
    'by_kind', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*) n from l group by kind) x), '{}'),
    'by_group', coalesce((select jsonb_agg(jsonb_build_object('group', g, 'n', n, 'avg_reply_hours', h) order by n desc)
                 from (select coalesce(group_code, '-') g, count(*) n,
                              round(avg(extract(epoch from first_reply_at - created_at) / 3600)::numeric, 1) h
                         from l group by 1) x), '[]'),
    'by_week', coalesce((select jsonb_agg(jsonb_build_object('week', w, 'n', n) order by w)
                 from (select to_char(date_trunc('week', created_at at time zone 'Africa/Cairo'), 'YYYY-MM-DD') w, count(*) n
                         from l group by 1) x), '[]'),
    'by_course', coalesce((select jsonb_agg(jsonb_build_object('course', c, 'kind', kind, 'n', n) order by n desc, c)
                 from (select unnest(courses) c, kind, count(*) n from l group by 1, 2) x), '[]'),
    'by_advisor', coalesce((select jsonb_agg(jsonb_build_object('staff', first_reply_by, 'n', n, 'avg_reply_hours', h) order by n desc)
                 from (select first_reply_by, count(*) n,
                              round(avg(extract(epoch from first_reply_at - created_at) / 3600)::numeric, 1) h
                         from l where first_reply_by is not null group by 1) x), '[]'),
    'open_now', (select count(*) from threads where status = 'open'),
    'overdue_48h', (select count(*) from threads where status = 'open' and waiting_since < now() - interval '48 hours'),
    'overdue_72h', (select count(*) from threads where status = 'open' and waiting_since < now() - interval '72 hours'),
    'overdue_by_advisor', coalesce((select jsonb_agg(jsonb_build_object('staff', staff_name, 'n', n) order by n desc)
                 from (select ga.staff_name, count(distinct t.id) n from threads t join students s on s.id = t.student_id
                         join group_advisors ga on ga.group_code = s.group_code
                        where t.status = 'open' and t.waiting_since < now() - interval '48 hours' group by 1) x), '[]')
  ) into r;
  return r;
end $$;
revoke all on function public.admin_stats(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_stats(timestamptz, timestamptz) to authenticated;
