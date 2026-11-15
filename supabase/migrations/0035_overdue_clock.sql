-- 0035 (owner, 2026-11-14): verifier follow-up S1 from step 15. "Overdue" counted from threads.updated_at, which
-- moves on every message, so a student's "any news?" reset the 48 h / 72 h clock. Now the clock is
-- threads.waiting_since = when the student started waiting for a staff reply:
--   * set when the thread becomes open (new request, a student writes after a staff reply, a reopen),
--   * kept while it stays open (student follow-ups do not move it),
--   * cleared when it is answered or closed (a BEFORE trigger on threads, so every path follows the same rule),
--   * after a staff reply is deleted (untouch_thread) it goes back to the first student message after the last
--     remaining staff message.
-- updated_at keeps its jobs (sort order, unread marks, 30-day cleanup). Nobody can write waiting_since directly
-- (no column grant). No new table. Safe to run twice.

alter table public.threads add column if not exists waiting_since timestamptz;
revoke insert (waiting_since), update (waiting_since) on public.threads from authenticated, anon;

-- first student message after the last staff message of a thread (null if none)
create or replace function app_private.waiting_start(p_thread bigint) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as
$$
  select min(m.created_at) from messages m join profiles p on p.user_id = m.sender and p.role = 'student'
   where m.thread_id = p_thread
     and m.id > coalesce((select max(m2.id) from messages m2 join profiles p2 on p2.user_id = m2.sender
                           where m2.thread_id = p_thread and p2.role in ('advisor', 'admin')), 0)
$$;
revoke all on function app_private.waiting_start(bigint) from public, anon, authenticated;

create or replace function app_private.thread_waiting() returns trigger
language plpgsql set search_path = public, pg_temp as
$$
begin
  if new.status = 'open' then
    new.waiting_since := coalesce(new.waiting_since, now());
  else
    new.waiting_since := null;
  end if;
  return new;
end $$;
revoke all on function app_private.thread_waiting() from public, anon, authenticated;
drop trigger if exists threads_waiting on public.threads;
create trigger threads_waiting before insert or update of status, waiting_since on public.threads
  for each row execute function app_private.thread_waiting();

-- after a deleted message the thread follows its newest remaining message (0017) and the clock is recomputed
create or replace function app_private.untouch_thread() returns trigger
language plpgsql security definer set search_path = public as
$$
declare last_s uuid;
begin
  select m.sender into last_s from messages m where m.thread_id = old.thread_id order by m.id desc limit 1;
  update threads set last_sender = last_s,
         status = case when status = 'closed' then 'closed'
                       when last_s is null or (select role from profiles where user_id = last_s) = 'student' then 'open'
                       else 'answered' end,
         waiting_since = coalesce(app_private.waiting_start(old.thread_id), created_at)
   where id = old.thread_id;
  return old;
end $$;
revoke all on function app_private.untouch_thread() from public, anon, authenticated;

-- backfill open threads (the trigger clears the rest)
update public.threads t set waiting_since = coalesce(app_private.waiting_start(t.id), t.created_at)
 where t.status = 'open' and t.waiting_since is null;
create index if not exists threads_open_waiting_idx on public.threads (waiting_since) where status = 'open';

-- admin statistics (0020): overdue counts use the waiting clock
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

-- reminders (0030): the 24 h / 48 h counts and the coordinator-led 48 h rule use the waiting clock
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
      join threads t on t.student_id = st.id and t.status = 'open'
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

-- reminders (0027): same function body; only the admin's "waiting > 72 h" line uses the waiting clock
create or replace function app_private.nudge_tick(p_at timestamptz default now(), p_send boolean default true) returns int
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  loc timestamp := p_at at time zone 'Africa/Cairo';
  d date := (p_at at time zone 'Africa/Cairo')::date;
  h int := extract(hour from p_at at time zone 'Africa/Cairo');
  dow int := extract(dow from p_at at time zone 'Africa/Cairo');           -- 5 = Friday, 4 = Thursday
  wk date := d - ((extract(dow from p_at at time zone 'Africa/Cairo')::int + 1) % 7);   -- Saturday of this week
  ids bigint[] := '{}';
  got bigint[];
  url text; secret text;
begin
  delete from nudge_log where sent_at < p_at - interval '60 days';

  if dow <> 5 and h >= 8 and h < 22 then
    if h = 9 then
      with ins as (
        insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
        select x.user_id, 'morning', d::text, x.n, tx.title, tx.body, '/', p_at
          from app_private.nudge_staff(p_at) x,
               lateral app_private.nudge_text('morning', x.lang, x.first, x.n, extract(doy from d)::int, null) tx
         where not ('morning' = any (x.off)) and app_private.nudge_capped(x.user_id, d) < 2
        on conflict (user_id, kind, ref) do nothing returning id)
      select coalesce(array_agg(id), '{}') into got from ins;
      ids := ids || got;
    end if;

    if h = 13 then
      with ins as (
        insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
        select x.user_id, 'late', d::text, x.n24, tx.title, tx.body, '/', p_at
          from app_private.nudge_staff(p_at) x,
               lateral app_private.nudge_text('late', x.lang, x.first, x.n24, 0,
                 case when x.n48 > 0 then 'firm' when x.lang = 'en' then null else app_private.kind_ar(x.kind24) end) tx
         where x.n24 > 0 and not ('late' = any (x.off)) and app_private.nudge_capped(x.user_id, d) < 2
        on conflict (user_id, kind, ref) do nothing returning id)
      select coalesce(array_agg(id), '{}') into got from ins;
      ids := ids || got;

      -- admin: staff with requests waiting > 72 h (all staff, with or without a device)
      with late as (
        select ga.staff_name, count(distinct t.id) n
          from threads t join students st on st.id = t.student_id join group_advisors ga on ga.group_code = st.group_code
         where t.status = 'open' and t.waiting_since < p_at - interval '72 hours' group by 1
      ), line as (
        select string_agg(staff_name || ': ' || n, '، ' order by n desc, staff_name) txt, sum(n)::int total from late
      ), ins as (
        insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
        select x.user_id, 'admin_late', d::text, line.total, tx.title, tx.body, '/admin', p_at
          from app_private.nudge_staff(p_at) x, line,
               lateral app_private.nudge_text('admin_late', x.lang, x.first, line.total, 0, line.txt) tx
         where x.role = 'admin' and line.total > 0 and not ('admin_late' = any (x.off))
        on conflict (user_id, kind, ref) do nothing returning id)
      select coalesce(array_agg(id), '{}') into got from ins;
      ids := ids || got;
    end if;

    if dow = 4 and h = 14 then
      with ins as (
        insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
        select x.user_id, 'weekly', wk::text, r.n, tx.title, tx.body, '/', p_at
          from app_private.nudge_staff(p_at) x,
               lateral (select count(distinct m.thread_id)::int n from messages m
                         where m.sender = x.user_id and m.created_at >= (wk::timestamp at time zone 'Africa/Cairo')) r,
               lateral (select case when h0 is null then null
                                    when h0 < 1 then case when x.lang = 'en' then 'under an hour' else 'أقل من ساعة' end
                                    else round(h0)::int || case when x.lang = 'en' then ' h' else ' ساعة' end end a
                          from (select avg(extract(epoch from l.first_reply_at - l.created_at) / 3600) h0
                                  from request_log l where l.first_reply_by = x.staff_name
                                   and l.first_reply_at >= (wk::timestamp at time zone 'Africa/Cairo')) q) av,
               lateral app_private.nudge_text('weekly', x.lang, x.first, r.n, 0, av.a) tx
         where r.n > 0 and not ('weekly' = any (x.off))
        on conflict (user_id, kind, ref) do nothing returning id)
      select coalesce(array_agg(id), '{}') into got from ins;
      ids := ids || got;
    end if;

    -- inbox zero: replied today and nothing left waiting
    with ins as (
      insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
      select x.user_id, 'inbox_zero', d::text, 0, tx.title, tx.body, '/', p_at
        from app_private.nudge_staff(p_at) x,
             lateral app_private.nudge_text('inbox_zero', x.lang, x.first, 0, 0, null) tx
       where x.n = 0 and not ('inbox_zero' = any (x.off)) and app_private.nudge_capped(x.user_id, d) < 2
         and exists (select 1 from messages m where m.sender = x.user_id
                      and m.created_at >= (d::timestamp at time zone 'Africa/Cairo') and m.created_at <= p_at)
      on conflict (user_id, kind, ref) do nothing returning id)
    select coalesce(array_agg(id), '{}') into got from ins;
    ids := ids || got;
  end if;

  -- office hours: about 30 minutes before the slot starts
  with ins as (
    insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
    select x.user_id, 'office', oh.id::text, b.n, tx.title, tx.body, '/office-hours', p_at
      from office_hours oh join app_private.nudge_staff(p_at) x on x.staff_name = oh.staff_name,
           lateral (select count(*)::int n from bookings bk where bk.slot_id = oh.id) b,
           lateral app_private.nudge_text('office', x.lang, x.first, b.n, 0,
             to_char(oh.starts_at at time zone 'Africa/Cairo', 'FMHH12:MI')
             || case when x.lang = 'en' then to_char(oh.starts_at at time zone 'Africa/Cairo', ' AM')
                     when extract(hour from oh.starts_at at time zone 'Africa/Cairo') < 12 then ' ص' else ' م' end
             || '|' || coalesce(oh.location, '')) tx
     where oh.starts_at > p_at and oh.starts_at <= p_at + interval '35 minutes' and not ('office' = any (x.off))
    on conflict (user_id, kind, ref) do nothing returning id)
  select coalesce(array_agg(id), '{}') into got from ins;
  ids := ids || got;

  if p_send and cardinality(ids) > 0 then
    select decrypted_secret into url from vault.decrypted_secrets where name = 'push_function_url';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_hook_secret';
    if url is not null and secret is not null then
      perform net.http_post(url := url, body := jsonb_build_object('nudge_ids', to_jsonb(ids)),
                            headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
                            timeout_milliseconds := 10000);
    end if;
  end if;
  return cardinality(ids);
end $$;
revoke all on function app_private.nudge_tick(timestamptz, boolean) from public, anon, authenticated;
