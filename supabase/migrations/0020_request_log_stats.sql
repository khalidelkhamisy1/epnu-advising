-- 0020: step 16 (owner, 2026-11-13) - admin statistics and the semester advising report.
-- Threads are deleted 30 days after their last message (0014), so the numbers live in request_log: one small row per
-- request (no message text), filled by triggers and never purged. Admin reads it; nobody writes it directly.
-- Safe to run twice.

create table if not exists public.request_log (
  thread_id bigint primary key,                 -- no FK: the row outlives the thread
  student_id text not null,
  group_code text,
  kind text not null,
  courses text[] not null default '{}',
  created_at timestamptz not null,
  first_reply_at timestamptz,
  first_reply_by text,                          -- staff name of the first staff reply
  closed_at timestamptz
);
alter table public.request_log enable row level security;
create index if not exists request_log_created_idx on public.request_log (created_at);
revoke all on public.request_log from anon;
revoke insert, update, delete on public.request_log from authenticated;
drop policy if exists request_log_admin_read on public.request_log;
create policy request_log_admin_read on public.request_log for select to authenticated using (app_private.is_admin());

-- ------------------------------------------------------------------ triggers
create or replace function app_private.log_thread() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  if tg_op = 'INSERT' then
    insert into request_log (thread_id, student_id, group_code, kind, created_at)
      select new.id, new.student_id, s.group_code, coalesce(new.kind, 'question'), new.created_at
        from students s where s.id = new.student_id
    on conflict (thread_id) do nothing;
  elsif new.status = 'closed' and old.status <> 'closed' then
    update request_log set closed_at = now() where thread_id = new.id and closed_at is null;
  end if;
  return new;
end $$;

create or replace function app_private.log_course() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  update request_log set courses = courses || new.course
   where thread_id = new.thread_id and not (new.course = any (courses));
  return new;
end $$;

create or replace function app_private.log_reply() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
declare who text;
begin
  select p.staff_name into who from profiles p where p.user_id = new.sender and p.role in ('advisor', 'admin');
  if found then
    update request_log set first_reply_at = new.created_at, first_reply_by = who
     where thread_id = new.thread_id and first_reply_at is null;
  end if;
  return new;
end $$;
revoke all on function app_private.log_thread(), app_private.log_course(), app_private.log_reply()
  from public, anon, authenticated;

drop trigger if exists threads_log on public.threads;
create trigger threads_log after insert or update of status on public.threads
  for each row execute function app_private.log_thread();
drop trigger if exists absence_items_log on public.absence_items;
create trigger absence_items_log after insert on public.absence_items
  for each row execute function app_private.log_course();
drop trigger if exists regrade_items_log on public.regrade_items;
create trigger regrade_items_log after insert on public.regrade_items
  for each row execute function app_private.log_course();
drop trigger if exists messages_log on public.messages;
create trigger messages_log after insert on public.messages
  for each row execute function app_private.log_reply();

-- backfill what is still there
insert into public.request_log (thread_id, student_id, group_code, kind, courses, created_at, first_reply_at, first_reply_by, closed_at)
select t.id, t.student_id, s.group_code, coalesce(t.kind, 'question'),
       coalesce((select array_agg(distinct c) from (select course c from absence_items a where a.thread_id = t.id
                                                    union select course from regrade_items r where r.thread_id = t.id) x), '{}'),
       t.created_at, fr.created_at, fr.staff_name,
       case when t.status = 'closed' then t.updated_at end
  from threads t join students s on s.id = t.student_id
  left join lateral (select m.created_at, p.staff_name from messages m join profiles p on p.user_id = m.sender
                      where m.thread_id = t.id and p.role in ('advisor', 'admin') order by m.created_at limit 1) fr on true
on conflict (thread_id) do nothing;

-- ------------------------------------------------------------------ statistics (admin only)
create or replace function public.admin_stats(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as
$$
declare r jsonb;
begin
  if not app_private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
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
    'overdue_48h', (select count(*) from threads where status = 'open' and updated_at < now() - interval '48 hours'),
    'overdue_72h', (select count(*) from threads where status = 'open' and updated_at < now() - interval '72 hours'),
    'overdue_by_advisor', coalesce((select jsonb_agg(jsonb_build_object('staff', staff_name, 'n', n) order by n desc)
                 from (select ga.staff_name, count(distinct t.id) n from threads t join students s on s.id = t.student_id
                         join group_advisors ga on ga.group_code = s.group_code
                        where t.status = 'open' and t.updated_at < now() - interval '48 hours' group by 1) x), '[]')
  ) into r;
  return r;
end $$;
revoke all on function public.admin_stats(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_stats(timestamptz, timestamptz) to authenticated;
