-- 0030 (owner, 2026-11-14): end-conversation button, closed conversations go the next day, coordinator-led requests,
-- and who replied.
-- 1. Each staff message keeps the writer's name and role (advisor / coordinator / attendance / admin), so the student
--    sees who answers and staff see which colleague replied. Set by a trigger; clients cannot write these columns.
-- 2. threads.routed: the request also reached course / attendance coordinators (thread_staff). The coordinator leads it;
--    the group advisor sees it "for information" and gets no push or reminder for it, unless it waited 48 h.
-- 3. The staff who lead a request close it: the involved coordinator may close (not reopen); advisor and admin as before.
-- 4. threads.closed_at / closed_by. A closed conversation is deleted in the next night's cleanup (Cairo day);
--    open ones still go after 30 days without a message. request_log keeps the numbers, every replier and who closed it.
-- Safe to run twice.

-- ------------------------------------------------------------------ 1. who wrote it
alter table public.messages add column if not exists sender_name text;
alter table public.messages add column if not exists sender_role text;
alter table public.messages drop constraint if exists messages_sender_role_check;
alter table public.messages add constraint messages_sender_role_check
  check (sender_role is null or sender_role in ('advisor', 'coordinator', 'attendance', 'admin'));

create or replace function app_private.staff_role_in(p_thread bigint, p_staff text) returns text
language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce(
     (select ts.via from thread_staff ts where ts.thread_id = p_thread and ts.staff_name = p_staff),
     (select 'advisor' from threads t join students s on s.id = t.student_id
        join group_advisors ga on ga.group_code = s.group_code and ga.staff_name = p_staff where t.id = p_thread limit 1),
     'admin') $$;
revoke all on function app_private.staff_role_in(bigint, text) from public, anon, authenticated;

create or replace function app_private.stamp_sender() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
declare p record;
begin
  new.sender_name := null; new.sender_role := null;
  select role, staff_name into p from profiles where user_id = new.sender;
  if found and p.role in ('advisor', 'admin') then
    new.sender_name := p.staff_name;
    new.sender_role := case when p.staff_name is null then 'admin' else app_private.staff_role_in(new.thread_id, p.staff_name) end;
  end if;
  return new;
end $$;
revoke all on function app_private.stamp_sender() from public, anon, authenticated;
drop trigger if exists messages_stamp_sender on public.messages;
create trigger messages_stamp_sender before insert on public.messages
  for each row execute function app_private.stamp_sender();

update public.messages m set sender_name = p.staff_name,
       sender_role = case when p.staff_name is null then 'admin' else app_private.staff_role_in(m.thread_id, p.staff_name) end
  from public.profiles p
 where p.user_id = m.sender and p.role in ('advisor', 'admin') and m.sender_role is null;

-- ------------------------------------------------------------------ 2. coordinator-led requests
alter table public.threads add column if not exists routed boolean not null default false;
alter table public.threads add column if not exists closed_at timestamptz;
alter table public.threads add column if not exists closed_by text;

create or replace function app_private.mark_routed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$ begin update threads set routed = true where id = new.thread_id and not routed; return new; end $$;
revoke all on function app_private.mark_routed() from public, anon, authenticated;
drop trigger if exists thread_staff_routed on public.thread_staff;
create trigger thread_staff_routed after insert on public.thread_staff
  for each row execute function app_private.mark_routed();
update public.threads t set routed = true where not t.routed and exists (select 1 from public.thread_staff ts where ts.thread_id = t.id);
create index if not exists threads_closed_at_idx on public.threads (closed_at) where status = 'closed';

-- ------------------------------------------------------------------ 3. who may close
drop policy if exists threads_involved_close on public.threads;
create policy threads_involved_close on public.threads for update to authenticated
  using (app_private.involved_in_thread(id) and status <> 'closed')
  with check (app_private.involved_in_thread(id) and status = 'closed');

-- ------------------------------------------------------------------ 4. closed_at / closed_by, the log, the cleanup
create or replace function app_private.stamp_close() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  if new.status = 'closed' and old.status <> 'closed' then
    new.closed_at := now();
    new.closed_by := coalesce(app_private.my_staff_name(), 'Admin');
  elsif new.status <> 'closed' and old.status = 'closed' then
    new.closed_at := null; new.closed_by := null;
  end if;
  return new;
end $$;
revoke all on function app_private.stamp_close() from public, anon, authenticated;
drop trigger if exists threads_stamp_close on public.threads;
create trigger threads_stamp_close before update of status on public.threads
  for each row execute function app_private.stamp_close();
update public.threads set closed_at = updated_at where status = 'closed' and closed_at is null;

alter table public.request_log add column if not exists closed_by text;
alter table public.request_log add column if not exists repliers text[] not null default '{}';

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
    update request_log set closed_at = coalesce(new.closed_at, now()), closed_by = new.closed_by
     where thread_id = new.id and closed_at is null;
  end if;
  return new;
end $$;

create or replace function app_private.log_reply() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
declare who text;
begin
  if new.sender_role is not null then
    who := coalesce(new.sender_name, 'Admin');
    update request_log set first_reply_at = coalesce(first_reply_at, new.created_at),
           first_reply_by = coalesce(first_reply_by, who),
           repliers = case when who = any (repliers) then repliers else repliers || who end
     where thread_id = new.thread_id;
  end if;
  return new;
end $$;
revoke all on function app_private.log_thread(), app_private.log_reply() from public, anon, authenticated;

update public.request_log l set repliers = x.names
  from (select m.thread_id, array_agg(distinct m.sender_name) names from public.messages m
         where m.sender_name is not null group by m.thread_id) x
 where x.thread_id = l.thread_id and l.repliers = '{}';

-- closed before today (Cairo) -> gone tonight; no message for 30 days -> gone
create or replace function app_private.purge_old_threads() returns integer
language sql security definer set search_path = public, pg_temp as
$$ with d as (delete from threads
               where updated_at < now() - interval '30 days'
                  or (status = 'closed' and closed_at < (date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'))
              returning 1)
   select count(*)::int from d $$;
revoke all on function app_private.purge_old_threads() from public, anon, authenticated;

-- ------------------------------------------------------------------ push: no advisor push for coordinator-led requests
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
              when m.sender_role = 'advisor' then 'رد من المرشد / Advisor reply'
              else 'رد من إدارة البرنامج / Program reply' end,
         case when m.from_student or m.sender_name is null then m.subject else m.sender_name || ' · ' || m.subject end
    from m, who join push_subscriptions ps on ps.user_id = who.user_id
   where who.user_id <> m.sender
$$;
revoke all on function public.push_recipients(bigint) from public, anon, authenticated;
grant execute on function public.push_recipients(bigint) to service_role;

-- ------------------------------------------------------------------ reminders: coordinator-led requests count for the
-- advisor only after 48 h without a reply (same rule as the inbox)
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
    select s.user_id, t.id, t.updated_at, coalesce(t.kind, 'question') kind
      from s join group_advisors ga on ga.staff_name = s.staff_name
      join students st on st.group_code = ga.group_code
      join threads t on t.student_id = st.id and t.status = 'open'
                    and (not t.routed or t.updated_at < p_at - interval '48 hours')
    union
    select s.user_id, t.id, t.updated_at, coalesce(t.kind, 'question')
      from s join thread_staff ts on ts.staff_name = s.staff_name
      join threads t on t.id = ts.thread_id and t.status = 'open'
  )
  select s.user_id, s.staff_name, s.first, s.lang, s.role, s.off,
         count(w.id)::int,
         (count(w.id) filter (where w.updated_at < p_at - interval '24 hours'))::int,
         (count(w.id) filter (where w.updated_at < p_at - interval '48 hours'))::int,
         min(w.kind) filter (where w.updated_at < p_at - interval '24 hours')
    from s left join w on w.user_id = s.user_id
   group by s.user_id, s.staff_name, s.first, s.lang, s.role, s.off
$$;
revoke all on function app_private.nudge_staff(timestamptz) from public, anon, authenticated;
