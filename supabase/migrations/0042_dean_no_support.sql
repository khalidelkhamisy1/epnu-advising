-- 0042 (owner, 2026-11-16): step 18 verifier REJECT F1. The dean could read request_log directly (0041), and its
-- psychological-support rows carry the student id; with the student list that named every student who asked for
-- support (e.g. in the semester-report CSV). Now:
--   * the dean has NO direct read on request_log or students (both policies from 0041 are dropped); his pages use only
--     the dean_* functions, which leave support out,
--   * the semester report reaches him through dean_report_rows(), which never returns a support request.
-- The admin keeps his own reads (request_log_admin_read, students_admin) unchanged.
-- ORDER ON LIVE: after 0035-0040 (already live), 0041, then this file (0041 reads threads.waiting_since from 0035).
-- No new table. Safe to run twice.

drop policy if exists request_log_dean_read on public.request_log;
drop policy if exists students_dean_read on public.students;

create or replace function public.dean_report_rows(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as
$$
declare r jsonb;
begin
  if not app_private.is_dean_or_admin() then
    raise exception 'dean or admin only' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'thread_id', l.thread_id, 'student_id', l.student_id, 'name', s.name, 'group_code', l.group_code, 'kind', l.kind,
           'courses', l.courses, 'created_at', l.created_at, 'first_reply_at', l.first_reply_at, 'first_reply_by', l.first_reply_by,
           'repliers', l.repliers, 'closed_at', l.closed_at, 'closed_by', l.closed_by) order by l.created_at), '[]')
    into r
    from request_log l left join students s on s.id = l.student_id
   where l.created_at >= p_from and l.created_at < p_to and l.kind <> 'support';
  return r;
end $$;
revoke all on function public.dean_report_rows(timestamptz, timestamptz) from public, anon;
grant execute on function public.dean_report_rows(timestamptz, timestamptz) to authenticated;
