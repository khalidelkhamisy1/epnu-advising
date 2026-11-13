-- 0006: step-5 verifier REJECT (2026-11-11): a new question = thread + first message in ONE transaction,
-- so a failed message never leaves an empty thread. SECURITY INVOKER: the caller's RLS and column grants apply.
create or replace function public.start_thread(p_subject text, p_body text) returns bigint
language plpgsql security invoker set search_path = public as
$$
declare tid bigint;
begin
  insert into threads (student_id, subject) values (app_private.my_student_id(), p_subject) returning id into tid;
  insert into messages (thread_id, body) values (tid, p_body);
  return tid;
end $$;
revoke all on function public.start_thread(text, text) from public, anon;
grant execute on function public.start_thread(text, text) to authenticated;
