-- 0009 (step 7): admin-only account actions. Each function checks is_admin() itself (SECURITY DEFINER).
-- Passwords are never returned or logged.

-- Reset a password. p_password null = reset a student back to the national ID (the admin never sees it).
-- The user must choose (keep/change) again on the next sign-in.
create or replace function public.admin_reset_password(p_login text, p_password text default null) returns void
language plpgsql security definer set search_path = public, extensions as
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
end $$;

-- Activate / deactivate a student: the row stays (history kept), sign-in is blocked while inactive.
create or replace function public.admin_set_student_active(p_student_id text, p_active boolean) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if not app_private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  update students set active = p_active where id = p_student_id;
  if not found then
    raise exception 'no such student' using errcode = 'no_data_found';
  end if;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end
   where id = (select user_id from profiles where student_id = p_student_id);
end $$;

revoke all on function public.admin_reset_password(text, text), public.admin_set_student_active(text, boolean) from public, anon;
grant execute on function public.admin_reset_password(text, text), public.admin_set_student_active(text, boolean) to authenticated;
