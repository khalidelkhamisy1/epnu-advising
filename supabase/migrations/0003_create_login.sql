-- 0003: server-side account creation (used by the import and by tests). Not callable through the API.
-- Login e-mail is internal: <login>@advising.epnu.local (never mailed). Password hashed with bcrypt here.
create or replace function app_private.create_login(p_login text, p_password text, p_role text,
                                                    p_student_id text default null, p_staff_name text default null)
returns uuid
language plpgsql security definer set search_path = public, extensions as
$$
declare
  uid uuid := gen_random_uuid();
  mail text := lower(p_login) || '@advising.epnu.local';
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
          crypt(p_password, gen_salt('bf', 8)), now(),
          '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', mail), 'email', now(), now(), now());
  insert into public.profiles (user_id, role, student_id, staff_name, must_choose_password)
  values (uid, p_role, p_student_id, p_staff_name, p_role <> 'admin');
  return uid;
end $$;
revoke all on function app_private.create_login(text, text, text, text, text) from public, anon, authenticated;
