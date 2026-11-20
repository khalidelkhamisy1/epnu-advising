-- 0047 (owner, 2026-11-20): two gentler ways to end a conversation than "End chat".
-- 1. Staff "Done" (threads.done_at): after the staff reply, the staff member marks the topic done. The thread stays
--    writable, but a student message after that keeps it "answered", so it never starts the waiting clock (0035)
--    and never counts as overdue. The staff member still gets it as unread. "Undo" clears done_at; if the student
--    wrote last, the thread is open again and the clock starts from now.
--    Only on an answered thread (a staff member wrote last): marking done is not a way to skip a reply (0036).
-- 2. Student "Solved, thanks": the student closes their own answered thread; closed_by = 'Student'.
-- Writes only through these two functions (done_at has no column grant; threads update grant is status only, 0004).
-- No new table. Safe to run twice.

alter table public.threads add column if not exists done_at timestamptz;

-- a student message on a done thread keeps it answered; everything else as in 0016
create or replace function app_private.touch_thread() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  update threads set updated_at = now(), last_sender = new.sender,
         status = case when (select role from profiles where user_id = new.sender) = 'student'
                       then case when done_at is null then 'open' else 'answered' end
                       else 'answered' end
   where id = new.thread_id and status <> 'closed';
  return new;
end $$;
revoke all on function app_private.touch_thread() from public, anon, authenticated;

-- after a deleted message: 0037's rule, plus a done thread stays answered
create or replace function app_private.untouch_thread() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  last_s uuid;
  last_is_student boolean;
begin
  select m.sender into last_s from messages m where m.thread_id = old.thread_id order by m.id desc limit 1;
  last_is_student := last_s is null or (select role from profiles where user_id = last_s) = 'student';
  update threads set last_sender = last_s,
         status = case when status = 'answered' and last_is_student and done_at is null then 'open' else status end,
         waiting_since = case
           when status = 'open' and old.created_at = waiting_since then coalesce(app_private.waiting_start(old.thread_id), waiting_since)
           when status = 'answered' and last_is_student and done_at is null then coalesce(app_private.waiting_start(old.thread_id), created_at)
           else waiting_since end
   where id = old.thread_id;
  return old;
end $$;
revoke all on function app_private.untouch_thread() from public, anon, authenticated;

-- closing stamps who closed (0030): a student now says 'Student', not 'Admin'; a reopen also clears done_at
create or replace function app_private.stamp_close() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  if new.status = 'closed' and old.status <> 'closed' then
    new.closed_at := now();
    new.closed_by := coalesce(app_private.my_staff_name(),
                              case when app_private.my_student_id() is not null then 'Student' else 'Admin' end);
  elsif new.status <> 'closed' and old.status = 'closed' then
    new.closed_at := null; new.closed_by := null; new.done_at := null;
  end if;
  return new;
end $$;
revoke all on function app_private.stamp_close() from public, anon, authenticated;

-- staff: mark done (p_done true) or undo (false)
create or replace function public.mark_thread_done(p_thread_id bigint, p_done boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  if p_done then
    update threads t set done_at = now()
     where t.id = p_thread_id and t.status = 'answered' and t.done_at is null
       and (app_private.is_admin() or app_private.advises_student(t.student_id) or app_private.involved_in_thread(t.id));
  else
    update threads t
       set done_at = null,
           status = case when (select role from profiles where user_id = t.last_sender) = 'student' then 'open' else t.status end
     where t.id = p_thread_id and t.status <> 'closed' and t.done_at is not null
       and (app_private.is_admin() or app_private.advises_student(t.student_id) or app_private.involved_in_thread(t.id));
  end if;
  if not found then
    raise exception 'thread is not eligible' using errcode = '42501';
  end if;
end $$;
revoke all on function public.mark_thread_done(bigint, boolean) from public, anon;
grant execute on function public.mark_thread_done(bigint, boolean) to authenticated;

-- student: "Solved, thanks" on their own answered thread
create or replace function public.student_close_thread(p_thread_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  update threads t set status = 'closed'
   where t.id = p_thread_id and t.status = 'answered'
     and t.student_id = app_private.my_student_id();
  if not found then
    raise exception 'thread is not eligible' using errcode = '42501';
  end if;
end $$;
revoke all on function public.student_close_thread(bigint) from public, anon;
grant execute on function public.student_close_thread(bigint) to authenticated;
