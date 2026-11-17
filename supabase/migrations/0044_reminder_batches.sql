-- 0044 (owner, 2026-11-17): the first course reminder (200 students, 336 devices) went to the push function in one
-- call with a 10 s wait; the function sends one device at a time, so the call timed out and delivery is unknown.
-- Now the reminder ids go in batches of 40 students per call, each call waits up to 60 s. Same rules otherwise (0043).

create or replace function public.admin_courses_reminder(p_title text, p_body text, p_send boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  d text := ((now() at time zone 'Africa/Cairo')::date)::text;
  n_students int; n_devices int; n_today int;
  ids bigint[] := '{}';
  url text; secret text;
  i int;
begin
  if not app_private.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;

  select count(*) into n_students from app_private.no_course_users();
  select count(distinct ps.user_id) into n_devices from push_subscriptions ps
   where ps.user_id in (select app_private.no_course_users());
  select count(*) into n_today from nudge_log l
   where l.kind = 'courses' and l.ref = d and l.user_id in (select app_private.no_course_users());

  if p_send then
    p_title := btrim(coalesce(p_title, ''));
    p_body := btrim(coalesce(p_body, ''));
    if char_length(p_title) not between 1 and 80 or char_length(p_body) not between 1 and 300 then
      raise exception 'title 1-80 and text 1-300 characters' using errcode = '22023';
    end if;
    -- one reminder per student and day: a second press the same day sends nothing to those already reminded
    with ins as (
      insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
      select x.u, 'courses', d, 0, p_title, p_body, '/my-courses', now()
        from app_private.no_course_users() x(u)
       where exists (select 1 from push_subscriptions ps where ps.user_id = x.u)
      on conflict (user_id, kind, ref) do nothing returning id)
    select coalesce(array_agg(id), '{}') into ids from ins;

    if cardinality(ids) > 0 then
      select decrypted_secret into url from vault.decrypted_secrets where name = 'push_function_url';
      select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_hook_secret';
      if url is null or secret is null then
        raise exception 'push is not set up' using errcode = '55000';
      end if;
      -- 40 students per call (about 70 devices, sent one by one by the function), each call waits up to 60 s
      for i in 1 .. cardinality(ids) by 40 loop
        perform net.http_post(url := url, body := jsonb_build_object('nudge_ids', to_jsonb(ids[i : i + 39])),
                              headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
                              timeout_milliseconds := 60000);
      end loop;
    end if;
  end if;

  return jsonb_build_object('students', n_students, 'devices', n_devices,
                            'sent_today', n_today + cardinality(ids), 'sent_now', cardinality(ids));
end $$;
revoke all on function public.admin_courses_reminder(text, text, boolean) from public, anon;
grant execute on function public.admin_courses_reminder(text, text, boolean) to authenticated;
