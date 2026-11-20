-- 0048 (owner, 2026-11-20): the group advisor (or admin) forwards a request to the right person: course coordinator,
-- lecture attendance coordinator or section / lab coordinator of a chosen course. Two uses: requests that waited too
-- long, and students who sent to the wrong place.
-- Owner's choices: the forward REPLACES whoever the request reached before (thread_staff rows go, the new person is the
-- only one); the overdue clock keeps running from when the student started waiting (waiting_since unchanged);
-- statistics count the request for the final assignee (request_log.assigned_to), not the group advisor.
-- The advisor keeps reading the thread (group rule) but gets no push or reminder for it (routed, forwarded).
-- Writes only through forward_thread(); the new columns have no column grant (threads update grant is status only, 0004).
-- Built on the live definitions of dean_staff / admin_stats (0041) and nudge_staff (0035). No new table. Safe to run twice.

alter table public.threads add column if not exists forwarded_to text;
alter table public.threads add column if not exists forwarded_via text;
alter table public.threads add column if not exists forwarded_by text;
alter table public.threads add column if not exists forwarded_at timestamptz;
alter table public.threads drop constraint if exists threads_forwarded_via_check;
alter table public.threads add constraint threads_forwarded_via_check
  check (forwarded_via is null or forwarded_via in ('coordinator', 'attendance', 'section'));
alter table public.request_log add column if not exists assigned_to text[];

-- who can receive a forward: every (course, role, staff) from the duty tables
create or replace function public.forward_options() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as
$$
declare r jsonb;
begin
  if coalesce(app_private.my_role(), '') not in ('advisor', 'admin') then
    raise exception 'staff only' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('course', course, 'via', via, 'staff', staff_name) order by course, via, staff_name), '[]')
    into r
    from (select dc.course, 'coordinator' via, dc.staff_name from duty_coordination dc
          union select c, 'attendance', da.staff_name from duty_attendance da, unnest(da.lectures) c
          union select ds.course, 'section', ds.staff_name from duty_sections ds) x;
  return r;
end $$;
revoke all on function public.forward_options() from public, anon;
grant execute on function public.forward_options() to authenticated;

create or replace function public.forward_thread(p_thread_id bigint, p_course text, p_via text, p_staff text) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
declare who text := coalesce(app_private.my_staff_name(), 'Admin');
begin
  if not exists (select 1 from threads t where t.id = p_thread_id and t.status <> 'closed'
                   and (app_private.is_admin() or app_private.advises_student(t.student_id))) then
    raise exception 'group advisor or admin only, open request only' using errcode = '42501';
  end if;
  if not exists (select 1 from duty_coordination dc where p_via = 'coordinator' and dc.course = p_course and dc.staff_name = p_staff
                 union all select 1 from duty_attendance da where p_via = 'attendance' and p_course = any (da.lectures) and da.staff_name = p_staff
                 union all select 1 from duty_sections ds where p_via = 'section' and ds.course = p_course and ds.staff_name = p_staff) then
    raise exception 'that person does not hold that duty for that course' using errcode = '22023';
  end if;
  delete from thread_staff where thread_id = p_thread_id;
  insert into thread_staff (thread_id, staff_name, via) values (p_thread_id, p_staff, p_via);
  update threads set routed = true, forwarded_to = p_staff, forwarded_via = p_via, forwarded_by = who, forwarded_at = now()
   where id = p_thread_id;
  update request_log set assigned_to = array[p_staff] where thread_id = p_thread_id;
end $$;
revoke all on function public.forward_thread(bigint, text, text, text) from public, anon;
grant execute on function public.forward_thread(bigint, text, text, text) to authenticated;

-- reminders: a forwarded request never counts for the group advisor (it does for the person it went to)
create or replace function app_private.nudge_staff(p_at timestamptz)
returns table (user_id uuid, staff_name text, first text, lang text, role text, off text[],
               n int, n24 int, n48 int, kind24 text)
language sql stable security definer set search_path = public, pg_temp as
$$
  with s as (
    select p.user_id, p.staff_name, split_part(btrim(p.staff_name), ' ', 1) first, p.lang, p.role,
           coalesce(np.off, '{}'::text[]) off
      from profiles p left join staff_nudge_prefs np on np.user_id = p.user_id
     where p.staff_name is not null and p.role in ('advisor', 'admin')
       and exists (select 1 from push_subscriptions ps where ps.user_id = p.user_id)
  ), w as (
    select s.user_id, t.id, t.waiting_since, coalesce(t.kind, 'question') kind
      from s join group_advisors ga on ga.staff_name = s.staff_name
      join students st on st.group_code = ga.group_code
      join threads t on t.student_id = st.id and t.status = 'open' and t.forwarded_at is null
                    and (not t.routed or t.waiting_since < p_at - interval '48 hours')
    union
    select s.user_id, t.id, t.waiting_since, coalesce(t.kind, 'question')
      from s join thread_staff ts on ts.staff_name = s.staff_name
      join threads t on t.id = ts.thread_id and t.status = 'open'
  )
  select s.user_id, s.staff_name, s.first, s.lang, s.role, s.off,
         count(w.id)::int,
         (count(w.id) filter (where w.waiting_since < p_at - interval '24 hours'))::int,
         (count(w.id) filter (where w.waiting_since < p_at - interval '48 hours'))::int,
         min(w.kind) filter (where w.waiting_since < p_at - interval '24 hours')
    from s left join w on w.user_id = s.user_id
   group by s.user_id, s.staff_name, s.first, s.lang, s.role, s.off
$$;
revoke all on function app_private.nudge_staff(timestamptz) from public, anon, authenticated;

-- dean / admin per-staff table: received and open / overdue count for the final assignee of a forwarded request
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
  rec as (select o.staff_name, count(distinct l.thread_id) n,
                 count(distinct l.thread_id) filter (where l.first_reply_at is not null and l.first_reply_at - l.created_at <= interval '48 hours') n48
            from l cross join lateral (
                   select unnest(l.assigned_to) staff_name where l.assigned_to is not null
                   union select ga.staff_name from group_advisors ga where l.assigned_to is null and ga.group_code = l.group_code) o
           group by 1),
  fr as (select first_reply_by staff_name, count(*) n, round(avg(extract(epoch from first_reply_at - created_at) / 3600)::numeric, 1) h
           from l where first_reply_by is not null group by 1),
  rep as (select x staff_name, count(*) n from l, unnest(l.repliers) x group by 1),
  opn as (select o.staff_name, count(distinct t.id) o,
                 count(distinct t.id) filter (where t.waiting_since < now() - interval '48 hours') od
            from threads t cross join lateral (
                   select ts.staff_name from thread_staff ts where t.forwarded_at is not null and ts.thread_id = t.id
                   union select ga.staff_name from students s join group_advisors ga on ga.group_code = s.group_code
                          where t.forwarded_at is null and s.id = t.student_id) o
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

-- admin statistics: overdue_by_advisor counts a forwarded request for the person it went to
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
                 from (select o.staff_name, count(distinct t.id) n
                         from threads t cross join lateral (
                                select ts.staff_name from thread_staff ts where t.forwarded_at is not null and ts.thread_id = t.id
                                union select ga.staff_name from students s join group_advisors ga on ga.group_code = s.group_code
                                       where t.forwarded_at is null and s.id = t.student_id) o
                        where t.status = 'open' and t.waiting_since < now() - interval '48 hours' group by 1) x), '[]')
  ) into r;
  return r;
end $$;
revoke all on function public.admin_stats(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_stats(timestamptz, timestamptz) to authenticated;
