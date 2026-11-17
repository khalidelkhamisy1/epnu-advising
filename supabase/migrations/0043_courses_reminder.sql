-- 0043 (owner, 2026-11-16): the admin sends one push to every active student who has not registered any course yet.
-- The text is written by the admin on the Courses tab; the push opens /my-courses. The site itself makes such students
-- pick their courses before anything else (web: RequireCourses), so this only brings them back to the site.
-- Reuses the staff-nudge pipeline (0027): one nudge_log row per student and day, then the push function by nudge id.
-- No new table.

-- active students with a login and no registered course
create or replace function app_private.no_course_users() returns setof uuid
language sql stable security definer set search_path = public, pg_temp as
$$ select p.user_id from profiles p join students s on s.id = p.student_id
    where p.role = 'student' and s.active
      and not exists (select 1 from student_courses sc where sc.student_id = p.student_id) $$;
revoke all on function app_private.no_course_users() from public, anon, authenticated;

create or replace function public.admin_courses_reminder(p_title text, p_body text, p_send boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  d text := ((now() at time zone 'Africa/Cairo')::date)::text;
  n_students int; n_devices int; n_today int;
  ids bigint[] := '{}';
  url text; secret text;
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
      perform net.http_post(url := url, body := jsonb_build_object('nudge_ids', to_jsonb(ids)),
                            headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
                            timeout_milliseconds := 10000);
    end if;
  end if;

  return jsonb_build_object('students', n_students, 'devices', n_devices,
                            'sent_today', n_today + cardinality(ids), 'sent_now', cardinality(ids));
end $$;
revoke all on function public.admin_courses_reminder(text, text, boolean) from public, anon;
grant execute on function public.admin_courses_reminder(text, text, boolean) to authenticated;
