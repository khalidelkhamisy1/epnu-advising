-- Existing thread RLS governs who can read the decision. Only this RPC can write it.
alter table public.threads
  add column absence_decision text,
  add column absence_decision_reason text,
  add constraint threads_absence_decision_valid check (
    (absence_decision is null and absence_decision_reason is null)
    or (kind = 'absence' and absence_decision is not null
        and absence_decision in ('accepted', 'rejected')
        and absence_decision_reason is not null and char_length(absence_decision_reason) between 1 and 500)
  );

create function public.decide_absence(p_thread_id bigint, p_decision text, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  role_name text := app_private.my_role();
  reason text := btrim(p_reason, E' \t\n\r');
begin
  if role_name is null or role_name not in ('advisor', 'admin') then
    raise exception 'group advisor or admin only' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('accepted', 'rejected')
     or reason is null or char_length(reason) not between 1 and 500 then
    raise exception 'decision and reason required' using errcode = '22023';
  end if;

  update threads t
     set absence_decision = p_decision, absence_decision_reason = reason
   where t.id = p_thread_id and t.kind = 'absence' and t.status <> 'closed'
     and t.absence_decision is null
     and (role_name = 'admin' or app_private.advises_student(t.student_id))
     and (select count(*) from absence_items a where a.thread_id = t.id) = 1;
  if not found then
    raise exception 'absence request is not eligible for this decision' using errcode = '42501';
  end if;
end $$;
revoke all on function public.decide_absence(bigint, text, text) from public, anon;
grant execute on function public.decide_absence(bigint, text, text) to authenticated;
