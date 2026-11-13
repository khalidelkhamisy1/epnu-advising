-- 0010: step-7 verifier REJECT (2026-11-11).
-- 1. An inactive student loses access even with a still-valid token: the helpers that every student policy uses
--    return null for an inactive student, so all student reads and writes fail at once.
create or replace function app_private.my_student_id() returns text
language sql stable security definer set search_path = public as
$$ select p.student_id from profiles p join students s on s.id = p.student_id
   where p.user_id = auth.uid() and s.active $$;

create or replace function app_private.my_group() returns text
language sql stable security definer set search_path = public as
$$ select s.group_code from students s join profiles p on p.student_id = s.id
   where p.user_id = auth.uid() and s.active $$;

-- 2. Deactivation and password reset end every open session of that user (refresh tokens too).
create or replace function app_private.end_sessions(uid uuid) returns void
language sql security definer set search_path = auth, public as
$$
  delete from auth.refresh_tokens where user_id = uid::text;
  delete from auth.sessions where user_id = uid;
$$;
revoke all on function app_private.end_sessions(uuid) from public, anon, authenticated;

create or replace function public.admin_set_student_active(p_student_id text, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
declare uid uuid;
begin
  if not app_private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  update students set active = p_active where id = p_student_id;
  if not found then
    raise exception 'no such student' using errcode = 'no_data_found';
  end if;
  select user_id into uid from profiles where student_id = p_student_id;
  if uid is not null then
    update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end where id = uid;
    if not p_active then
      perform app_private.end_sessions(uid);
    end if;
  end if;
end $$;

create or replace function public.admin_reset_password(p_login text, p_password text default null) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as
$$
declare
  uid uuid;
  sid text;
  pw text := p_password;
begin
  if not app_private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select u.id, p.student_id into uid, sid
    from auth.users u join profiles p on p.user_id = u.id
   where u.email = lower(btrim(p_login)) || '@advising.epnu.local';
  if uid is null then
    raise exception 'no account for this login' using errcode = 'no_data_found';
  end if;
  if pw is null then
    select national_id into pw from student_private where student_id = sid;
    if pw is null then
      raise exception 'no national ID on file: give a password' using errcode = 'check_violation';
    end if;
  elsif length(pw) < 8 then
    raise exception 'password shorter than 8 characters' using errcode = 'check_violation';
  end if;
  update auth.users set encrypted_password = crypt(pw, gen_salt('bf', 8)), updated_at = now() where id = uid;
  update profiles set must_choose_password = true where user_id = uid;
  perform app_private.end_sessions(uid);
end $$;
