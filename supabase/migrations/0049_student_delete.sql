-- 0049 (owner, 2026-11-20): the student deletes their own request, or edits it (the site sends the edited request as a
-- new one, then deletes the old one through this function).
-- Owner's choices: only until a staff member replies (any message with sender_role); a deleted request leaves the
-- statistics too (its request_log row goes), so an edit and resend is counted once.
-- Threads have no delete policy for students; this definer function is the only way. No new table. Safe to run twice.

create or replace function public.student_delete_thread(p_thread_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  delete from threads t
   where t.id = p_thread_id and t.status <> 'closed'
     and t.student_id = app_private.my_student_id()
     and not exists (select 1 from messages m where m.thread_id = t.id and m.sender_role is not null);
  if not found then
    raise exception 'only your own request, before any staff reply' using errcode = '42501';
  end if;
  delete from request_log where thread_id = p_thread_id;
end $$;
revoke all on function public.student_delete_thread(bigint) from public, anon;
grant execute on function public.student_delete_thread(bigint) to authenticated;
