-- 0037 (owner, 2026-11-15): verifier note on step 17 (inherited from 0017). Deleting a message is not a reply, so it
-- must never move a request from "open" to "answered". Before: after a reopen (open, last message from staff), deleting
-- ANY message recomputed the status from the newest remaining message -> "answered" and the waiting clock cleared.
-- Rule now (untouch_thread, after a message delete):
--   closed   -> unchanged;
--   open     -> stays open; the clock keeps its time unless the student message that started it was deleted, then it
--               moves to the next student message after the last staff one (or stays as it was if there is none);
--   answered -> becomes open only when the newest remaining message is the student's (or none is left), i.e. the last
--               reply itself was deleted; the clock then starts at the first student message after the last staff one.
-- last_sender always follows the newest remaining message (unread marks, 0016). Safe to run twice.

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
         status = case when status = 'answered' and last_is_student then 'open' else status end,
         waiting_since = case
           when status = 'open' and old.created_at = waiting_since then coalesce(app_private.waiting_start(old.thread_id), waiting_since)
           when status = 'answered' and last_is_student then coalesce(app_private.waiting_start(old.thread_id), created_at)
           else waiting_since end
   where id = old.thread_id;
  return old;
end $$;
revoke all on function app_private.untouch_thread() from public, anon, authenticated;
