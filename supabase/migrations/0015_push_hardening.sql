-- 0015: step-11 verifier notes. (1) Only real browser push services are accepted as endpoints, so the Edge Function
-- never POSTs to a host a user picked. (2) The advisor's notification title is generic: no student name on a lock screen.
-- Rollout per project (not in this file): vault.create_secret('<project url>/functions/v1/push', 'push_function_url').

create or replace function app_private.is_push_endpoint(p text) returns boolean
language sql immutable set search_path = pg_temp as
$$ select p ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)/' $$;
revoke all on function app_private.is_push_endpoint(text) from public, anon;
grant execute on function app_private.is_push_endpoint(text) to authenticated;

delete from public.push_subscriptions where not app_private.is_push_endpoint(endpoint);
alter table public.push_subscriptions add constraint push_endpoint_known check (app_private.is_push_endpoint(endpoint));

create or replace function public.push_recipients(p_message_id bigint)
returns table (endpoint text, p256dh text, auth text, thread_id bigint, title text, body text)
language sql stable security definer set search_path = public, pg_temp as
$$
  with m as (
    select m.id, m.sender, t.id as tid, t.subject, t.student_id, s.group_code,
           exists (select 1 from profiles p where p.user_id = m.sender and p.student_id = t.student_id) as from_student
      from messages m join threads t on t.id = m.thread_id join students s on s.id = t.student_id
     where m.id = p_message_id
  ), who as (
    select p.user_id from m join group_advisors ga on ga.group_code = m.group_code
      join profiles p on p.staff_name = ga.staff_name and p.role in ('advisor', 'admin')
     where m.from_student
    union
    select p.user_id from m join profiles p on p.student_id = m.student_id where not m.from_student
  )
  select ps.endpoint, ps.p256dh, ps.auth, m.tid,
         case when m.from_student then 'رسالة جديدة من طالب / New student message'
              else 'رد جديد من المرشد / Advisor reply' end,
         m.subject
    from m, who join push_subscriptions ps on ps.user_id = who.user_id
   where who.user_id <> m.sender
$$;
revoke all on function public.push_recipients(bigint) from public, anon, authenticated;
grant execute on function public.push_recipients(bigint) to service_role;
