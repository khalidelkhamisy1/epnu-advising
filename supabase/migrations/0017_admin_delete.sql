-- 0017: owner request (2026-11-13) - the admin can delete a single message or a whole conversation.
-- Nobody else can delete (no other delete policy exists on messages or threads). Deleting a thread removes its
-- messages, absence/regrade rows and read marks through the existing ON DELETE CASCADE. Safe to run twice.

grant delete on public.messages to authenticated;
grant delete on public.threads to authenticated;

drop policy if exists messages_admin_delete on public.messages;
create policy messages_admin_delete on public.messages for delete to authenticated using (app_private.is_admin());

drop policy if exists threads_admin_delete on public.threads;
create policy threads_admin_delete on public.threads for delete to authenticated using (app_private.is_admin());

-- after a message is deleted, the thread follows its newest remaining message (verifier note): otherwise a student
-- would still see "answered" and an unread mark for a reply that is gone. A closed thread stays closed.
create or replace function app_private.untouch_thread() returns trigger
language plpgsql security definer set search_path = public as
$$
declare last_s uuid;
begin
  select m.sender into last_s from messages m where m.thread_id = old.thread_id order by m.id desc limit 1;
  update threads set last_sender = last_s,
         status = case when status = 'closed' then 'closed'
                       when last_s is null or (select role from profiles where user_id = last_s) = 'student' then 'open'
                       else 'answered' end
   where id = old.thread_id;
  return old;
end $$;
revoke all on function app_private.untouch_thread() from public, anon, authenticated;
drop trigger if exists messages_untouch on public.messages;
create trigger messages_untouch after delete on public.messages for each row execute function app_private.untouch_thread();
