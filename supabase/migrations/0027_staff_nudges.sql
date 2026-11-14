-- 0027 (owner, 2026-11-14): scheduled notifications for staff only (students get none of these).
--   morning      09:00 Sat-Thu: good morning + how many requests wait (or "inbox clean")
--   late         13:00 Sat-Thu: one digest of requests waiting > 24 h (firmer wording once one waits > 48 h)
--   admin_late   13:00 Sat-Thu: to the admin, staff with requests waiting > 72 h
--   office       ~30 min before each office-hours slot: time, bookings, place (any day; not counted in the cap)
--   weekly       Thursday 14:00: replies this week and average first-reply time
--   inbox_zero   once a day, when a staff member replies and nothing is left waiting
-- Rules: Friday off; nothing automatic between 22:00 and 08:00 Cairo time; at most 2 of morning/late/inbox_zero a day;
-- each staff member can switch any kind off (staff_nudge_prefs). Lock-screen text never names a student
-- (0015), and a support request shows as a plain "request". Message pushes (0014) are unchanged.
-- One pg_cron job runs every 5 minutes and works in Africa/Cairo local time, so summer time is handled.
-- nudge_log is the outbox and the once-only guard; the Edge Function `push` reads it with the service role.
-- Safe to run twice.

-- ------------------------------------------------------------------ preferences (own row only)
create table if not exists public.staff_nudge_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  off text[] not null default '{}'
    check (off <@ array['morning', 'late', 'office', 'weekly', 'inbox_zero', 'admin_late']::text[])
);
alter table public.staff_nudge_prefs enable row level security;
revoke all on public.staff_nudge_prefs from anon;
revoke insert, update, delete on public.staff_nudge_prefs from authenticated;
grant select on public.staff_nudge_prefs to authenticated;
drop policy if exists staff_nudge_prefs_own on public.staff_nudge_prefs;
create policy staff_nudge_prefs_own on public.staff_nudge_prefs for select to authenticated using (user_id = auth.uid());

create or replace function public.set_nudge_pref(p_kind text, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  if not exists (select 1 from profiles where user_id = auth.uid() and role in ('advisor', 'admin') and staff_name is not null) then
    raise exception 'staff only' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('morning', 'late', 'office', 'weekly', 'inbox_zero', 'admin_late') then
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  insert into staff_nudge_prefs (user_id, off)
    values (auth.uid(), case when p_on then '{}'::text[] else array[p_kind] end)
  on conflict (user_id) do update
    set off = case when p_on then array_remove(staff_nudge_prefs.off, p_kind)
                   else array(select distinct unnest(staff_nudge_prefs.off || p_kind)) end;
end $$;
revoke all on function public.set_nudge_pref(text, boolean) from public, anon;
grant execute on function public.set_nudge_pref(text, boolean) to authenticated;

-- ------------------------------------------------------------------ outbox / once-only log (service role only)
create table if not exists public.nudge_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  ref text not null,                       -- day, week start or slot id: one nudge per (user, kind, ref)
  n int not null default 0,
  title text not null,
  body text not null,
  url text not null default '/',
  sent_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
alter table public.nudge_log enable row level security;
create index if not exists nudge_log_sent_idx on public.nudge_log (sent_at);
revoke all on public.nudge_log from anon, authenticated;

-- ------------------------------------------------------------------ wording
create or replace function app_private.ar_requests(n int) returns text
language sql immutable set search_path = pg_temp as
$$ select case when n = 1 then 'طلب واحد' when n = 2 then 'طلبين' when n between 3 and 10 then n || ' طلبات'
               else n || ' طلب' end $$;

create or replace function app_private.en_requests(n int) returns text
language sql immutable set search_path = pg_temp as
$$ select n || case when n = 1 then ' request' else ' requests' end $$;

create or replace function app_private.kind_ar(k text) returns text
language sql immutable set search_path = pg_temp as
$$ select case k when 'absence' then 'طلب غياب' when 'regrade' then 'طلب إعادة تصحيح' when 'exam_excuse' then 'عذر امتحان'
                 when 'exam_clash' then 'طلب تعارض امتحانات' when 'withdraw' then 'طلب انسحاب' when 'question' then 'سؤال'
                 else 'طلب' end $$;                      -- support and anything new: plain "request"

-- written Arabic below avoids gendered verb forms: the same text fits every staff member
create or replace function app_private.nudge_text(p_kind text, p_lang text, p_name text, p_n int, p_seed int, p_extra text,
                                                  out title text, out body text)
language plpgsql immutable set search_path = pg_temp as
$$
declare r text := app_private.ar_requests(p_n); e text := app_private.en_requests(p_n);
begin
  if p_lang = 'en' then
    case p_kind
      when 'morning' then title := 'Good morning, ' || p_name || ' ☀️';
        body := case when p_n = 0 then 'Nothing is waiting, your inbox is clear. Have a good day!'
                     else e || ' from your students ' || case when p_n = 1 then 'is' else 'are' end || ' waiting for your reply.' end;
      when 'late' then
        if p_extra = 'firm' then title := 'A request has waited 2 days ⏳'; body := e || ' still waiting. Worth making it first today.';
        else title := 'A student is waiting 👀'; body := e || ' from yesterday still without a reply. A minute from you helps.'; end if;
      when 'admin_late' then title := 'Requests waiting over 3 days'; body := p_extra;
      when 'office' then title := 'Office hours at ' || split_part(p_extra, '|', 1) || ' 📅';
        body := case when p_n = 0 then 'No bookings yet' else p_n || ' booked' end
                || coalesce(nullif(', at ' || split_part(p_extra, '|', 2), ', at '), '') || '.';
      when 'weekly' then title := 'Nice week, ' || p_name || ' 👏';
        body := 'You replied to ' || e || ' this week' || coalesce(', average first reply ' || p_extra, '') || '. Thank you!';
      else title := 'Inbox zero 🎉'; body := 'Every student has a reply. Well done!';
    end case;
    return;
  end if;
  case p_kind
    when 'morning' then
      if p_n = 0 then title := 'صباح الخير يا ' || p_name || ' ☀️'; body := 'مفيش ولا طلب مستني، الصندوق نضيف. يوم سعيد!';
      else
        case p_seed % 4
          when 0 then title := 'صباح الخير يا ' || p_name || ' ☀️'; body := 'يومك لذيذ النهارده، ' || r || ' من طلابك في انتظار ردك.';
          when 1 then title := 'صباح الفل يا ' || p_name;       body := 'القهوة والطلبة في انتظارك، ' || r || ' محتاجة ردك.';
          when 2 then title := 'يوم جديد يا ' || p_name || ' 🌿'; body := r || ' في انتظار ردك، ابدأ بيها ويومك يبقى خفيف.';
          else        title := 'صباح النشاط يا ' || p_name || ' 💪'; body := 'الأسبوع ماشي، و' || r || ' في انتظارك.';
        end case;
      end if;
    when 'late' then
      if p_extra = 'firm' then title := 'في طلب بقاله يومين يا ' || p_name || ' ⏳';
        body := r || ' لسه في انتظار ردك، يا ريت تكون أول حاجة النهارده.';
      elsif p_n = 1 then title := 'طالب في انتظارك يا ' || p_name || ' 👀';
        body := 'في ' || coalesce(p_extra, 'طلب') || ' من امبارح لسه ما اتردّش عليه. ردك هيفرق معاه.';
      else title := 'عندك ' || r || ' من امبارح'; body := 'الطلبة في انتظار ردك، يلا نخلّصهم.';
      end if;
    when 'admin_late' then title := 'طلبات متأخرة أكتر من ٣ أيام'; body := p_extra;
    when 'office' then title := 'عندك ساعات مكتبية الساعة ' || split_part(p_extra, '|', 1) || ' 📅';
      body := case when p_n = 0 then 'لسه مفيش حجوزات' when p_n = 1 then 'طالب واحد حاجز' when p_n = 2 then 'طالبين حاجزين'
                   else p_n || ' طلبة حاجزين' end
              || coalesce(nullif('، المكان: ' || split_part(p_extra, '|', 2), '، المكان: '), '') || '.';
    when 'weekly' then title := 'أسبوع حلو يا ' || p_name || ' 👏';
      body := 'ردودك الأسبوع ده وصلت لـ ' || r
              || coalesce('، ومتوسط وقت الرد ' || p_extra, '') || '. شكرًا على تعبك!';
    else title := 'الصندوق صفّر 🎉'; body := 'كل طلابك اترد عليهم، برافو!';
  end case;
end $$;

-- ------------------------------------------------------------------ who waits on whom
-- staff with a push device, their switched-off kinds, and their open requests (group advising + course routing)
create or replace function app_private.nudge_staff(p_at timestamptz)
returns table (user_id uuid, staff_name text, first text, lang text, role text, off text[],
               n int, n24 int, n48 int, kind24 text)
language sql stable security definer set search_path = public, pg_temp as
$$
  with s as (
    select p.user_id, p.staff_name, split_part(btrim(p.staff_name), ' ', 1) first, p.lang, p.role,
           coalesce(np.off, '{}'::text[]) off
      from profiles p left join staff_nudge_prefs np on np.user_id = p.user_id
     where p.staff_name is not null and p.role in ('advisor', 'admin')
       and exists (select 1 from push_subscriptions ps where ps.user_id = p.user_id)
  ), w as (
    select s.user_id, t.id, t.updated_at, coalesce(t.kind, 'question') kind
      from s join group_advisors ga on ga.staff_name = s.staff_name
      join students st on st.group_code = ga.group_code
      join threads t on t.student_id = st.id and t.status = 'open'
    union
    select s.user_id, t.id, t.updated_at, coalesce(t.kind, 'question')
      from s join thread_staff ts on ts.staff_name = s.staff_name
      join threads t on t.id = ts.thread_id and t.status = 'open'
  )
  select s.user_id, s.staff_name, s.first, s.lang, s.role, s.off,
         count(w.id)::int,
         (count(w.id) filter (where w.updated_at < p_at - interval '24 hours'))::int,
         (count(w.id) filter (where w.updated_at < p_at - interval '48 hours'))::int,
         min(w.kind) filter (where w.updated_at < p_at - interval '24 hours')
    from s left join w on w.user_id = s.user_id
   group by s.user_id, s.staff_name, s.first, s.lang, s.role, s.off
$$;
revoke all on function app_private.nudge_staff(timestamptz) from public, anon, authenticated;

create or replace function app_private.nudge_capped(p_user uuid, p_day date) returns int
language sql stable security definer set search_path = public, pg_temp as
$$ select count(*)::int from nudge_log where user_id = p_user and kind in ('morning', 'late', 'inbox_zero')
      and (sent_at at time zone 'Africa/Cairo')::date = p_day $$;
revoke all on function app_private.nudge_capped(uuid, date) from public, anon, authenticated;

-- ------------------------------------------------------------------ the tick (every 5 minutes)
-- p_at lets the tests run any hour; p_send = false fills the log without calling the Edge Function.
create or replace function app_private.nudge_tick(p_at timestamptz default now(), p_send boolean default true) returns int
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  loc timestamp := p_at at time zone 'Africa/Cairo';
  d date := (p_at at time zone 'Africa/Cairo')::date;
  h int := extract(hour from p_at at time zone 'Africa/Cairo');
  dow int := extract(dow from p_at at time zone 'Africa/Cairo');           -- 5 = Friday, 4 = Thursday
  wk date := d - ((extract(dow from p_at at time zone 'Africa/Cairo')::int + 1) % 7);   -- Saturday of this week
  ids bigint[] := '{}';
  got bigint[];
  url text; secret text;
begin
  delete from nudge_log where sent_at < p_at - interval '60 days';

  if dow <> 5 and h >= 8 and h < 22 then
    if h = 9 then
      with ins as (
        insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
        select x.user_id, 'morning', d::text, x.n, tx.title, tx.body, '/', p_at
          from app_private.nudge_staff(p_at) x,
               lateral app_private.nudge_text('morning', x.lang, x.first, x.n, extract(doy from d)::int, null) tx
         where not ('morning' = any (x.off)) and app_private.nudge_capped(x.user_id, d) < 2
        on conflict (user_id, kind, ref) do nothing returning id)
      select coalesce(array_agg(id), '{}') into got from ins;
      ids := ids || got;
    end if;

    if h = 13 then
      with ins as (
        insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
        select x.user_id, 'late', d::text, x.n24, tx.title, tx.body, '/', p_at
          from app_private.nudge_staff(p_at) x,
               lateral app_private.nudge_text('late', x.lang, x.first, x.n24, 0,
                 case when x.n48 > 0 then 'firm' when x.lang = 'en' then null else app_private.kind_ar(x.kind24) end) tx
         where x.n24 > 0 and not ('late' = any (x.off)) and app_private.nudge_capped(x.user_id, d) < 2
        on conflict (user_id, kind, ref) do nothing returning id)
      select coalesce(array_agg(id), '{}') into got from ins;
      ids := ids || got;

      -- admin: staff with requests waiting > 72 h (all staff, with or without a device)
      with late as (
        select ga.staff_name, count(distinct t.id) n
          from threads t join students st on st.id = t.student_id join group_advisors ga on ga.group_code = st.group_code
         where t.status = 'open' and t.updated_at < p_at - interval '72 hours' group by 1
      ), line as (
        select string_agg(staff_name || ': ' || n, '، ' order by n desc, staff_name) txt, sum(n)::int total from late
      ), ins as (
        insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
        select x.user_id, 'admin_late', d::text, line.total, tx.title, tx.body, '/admin', p_at
          from app_private.nudge_staff(p_at) x, line,
               lateral app_private.nudge_text('admin_late', x.lang, x.first, line.total, 0, line.txt) tx
         where x.role = 'admin' and line.total > 0 and not ('admin_late' = any (x.off))
        on conflict (user_id, kind, ref) do nothing returning id)
      select coalesce(array_agg(id), '{}') into got from ins;
      ids := ids || got;
    end if;

    if dow = 4 and h = 14 then
      with ins as (
        insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
        select x.user_id, 'weekly', wk::text, r.n, tx.title, tx.body, '/', p_at
          from app_private.nudge_staff(p_at) x,
               lateral (select count(distinct m.thread_id)::int n from messages m
                         where m.sender = x.user_id and m.created_at >= (wk::timestamp at time zone 'Africa/Cairo')) r,
               lateral (select case when h0 is null then null
                                    when h0 < 1 then case when x.lang = 'en' then 'under an hour' else 'أقل من ساعة' end
                                    else round(h0)::int || case when x.lang = 'en' then ' h' else ' ساعة' end end a
                          from (select avg(extract(epoch from l.first_reply_at - l.created_at) / 3600) h0
                                  from request_log l where l.first_reply_by = x.staff_name
                                   and l.first_reply_at >= (wk::timestamp at time zone 'Africa/Cairo')) q) av,
               lateral app_private.nudge_text('weekly', x.lang, x.first, r.n, 0, av.a) tx
         where r.n > 0 and not ('weekly' = any (x.off))
        on conflict (user_id, kind, ref) do nothing returning id)
      select coalesce(array_agg(id), '{}') into got from ins;
      ids := ids || got;
    end if;

    -- inbox zero: replied today and nothing left waiting
    with ins as (
      insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
      select x.user_id, 'inbox_zero', d::text, 0, tx.title, tx.body, '/', p_at
        from app_private.nudge_staff(p_at) x,
             lateral app_private.nudge_text('inbox_zero', x.lang, x.first, 0, 0, null) tx
       where x.n = 0 and not ('inbox_zero' = any (x.off)) and app_private.nudge_capped(x.user_id, d) < 2
         and exists (select 1 from messages m where m.sender = x.user_id
                      and m.created_at >= (d::timestamp at time zone 'Africa/Cairo') and m.created_at <= p_at)
      on conflict (user_id, kind, ref) do nothing returning id)
    select coalesce(array_agg(id), '{}') into got from ins;
    ids := ids || got;
  end if;

  -- office hours: about 30 minutes before the slot starts
  with ins as (
    insert into nudge_log (user_id, kind, ref, n, title, body, url, sent_at)
    select x.user_id, 'office', oh.id::text, b.n, tx.title, tx.body, '/office-hours', p_at
      from office_hours oh join app_private.nudge_staff(p_at) x on x.staff_name = oh.staff_name,
           lateral (select count(*)::int n from bookings bk where bk.slot_id = oh.id) b,
           lateral app_private.nudge_text('office', x.lang, x.first, b.n, 0,
             to_char(oh.starts_at at time zone 'Africa/Cairo', 'FMHH12:MI')
             || case when x.lang = 'en' then to_char(oh.starts_at at time zone 'Africa/Cairo', ' AM')
                     when extract(hour from oh.starts_at at time zone 'Africa/Cairo') < 12 then ' ص' else ' م' end
             || '|' || coalesce(oh.location, '')) tx
     where oh.starts_at > p_at and oh.starts_at <= p_at + interval '35 minutes' and not ('office' = any (x.off))
    on conflict (user_id, kind, ref) do nothing returning id)
  select coalesce(array_agg(id), '{}') into got from ins;
  ids := ids || got;

  if p_send and cardinality(ids) > 0 then
    select decrypted_secret into url from vault.decrypted_secrets where name = 'push_function_url';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_hook_secret';
    if url is not null and secret is not null then
      perform net.http_post(url := url, body := jsonb_build_object('nudge_ids', to_jsonb(ids)),
                            headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
                            timeout_milliseconds := 10000);
    end if;
  end if;
  return cardinality(ids);
end $$;
revoke all on function app_private.nudge_tick(timestamptz, boolean) from public, anon, authenticated;

-- ------------------------------------------------------------------ for the Edge Function (service role only)
create or replace function public.push_nudge_targets(p_ids bigint[])
returns table (endpoint text, p256dh text, auth text, kind text, title text, body text, url text)
language sql stable security definer set search_path = public, pg_temp as
$$ select ps.endpoint, ps.p256dh, ps.auth, l.kind, l.title, l.body, l.url
     from nudge_log l join push_subscriptions ps on ps.user_id = l.user_id
    where l.id = any (p_ids) and l.sent_at > now() - interval '1 hour' $$;
revoke all on function public.push_nudge_targets(bigint[]) from public, anon, authenticated;
grant execute on function public.push_nudge_targets(bigint[]) to service_role;

-- ------------------------------------------------------------------ schedule
select cron.unschedule('staff-nudges') where exists (select 1 from cron.job where jobname = 'staff-nudges');
select cron.schedule('staff-nudges', '*/5 * * * *', 'select app_private.nudge_tick()');
