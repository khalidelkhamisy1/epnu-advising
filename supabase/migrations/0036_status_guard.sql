-- 0036 (owner, 2026-11-14): reviewer findings on step 17.
-- 1. Staff could PATCH a thread's status to any value (0004 threads_staff_status), so an advisor could mark an
--    unanswered request "answered" without writing a reply and drop it out of the overdue clock (0035), the
--    reminders and the admin's overdue list. Now a direct status change by a signed-in user (the API role
--    `authenticated`) may only close a thread or reopen a closed one. "open" / "answered" are set only by the
--    message triggers (touch_thread / untouch_thread, which run as the table owner), i.e. by a real message.
-- 3. untouch_thread is SECURITY DEFINER: its search_path now ends with pg_temp like every other definer function.
-- No new table, no policy loosened. Safe to run twice.

create or replace function app_private.thread_status_guard() returns trigger
language plpgsql set search_path = public, pg_temp as
$$
begin
  if current_user = 'authenticated' and new.status is distinct from old.status
     and not (new.status = 'closed' or (old.status = 'closed' and new.status = 'open')) then
    raise exception 'status changes only by a message, closing or reopening' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function app_private.thread_status_guard() from public, anon, authenticated;
drop trigger if exists threads_status_guard on public.threads;
create trigger threads_status_guard before update of status on public.threads
  for each row execute function app_private.thread_status_guard();

create or replace function app_private.untouch_thread() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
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
