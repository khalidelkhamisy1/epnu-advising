-- 0032 (owner, 2026-11-14): a staff member can delete their own message (sent by mistake).
-- Only their own, never a student's or a colleague's; students cannot delete. The admin keeps deleting anything (0017).
-- The thread status follows the newest remaining message (untouch_thread, 0017). Safe to run twice.

drop policy if exists messages_staff_delete_own on public.messages;
create policy messages_staff_delete_own on public.messages for delete to authenticated
  using (sender = auth.uid()
         and exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role in ('advisor', 'admin')));
