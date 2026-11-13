-- 0016: redesign (2026-11-13).
-- 1. Owner decision: only advisors / admin close a conversation; students can no longer close (or reopen) one.
-- 2. Unread replies: threads.last_sender (set on every message) + thread_reads (per user, written only by
--    mark_thread_read). A thread is unread for me when last_sender <> me and I have not read it since updated_at.

drop policy if exists threads_student_close on public.threads;

alter table public.threads add column if not exists last_sender uuid references auth.users(id) on delete set null;
update public.threads t set last_sender = (select m.sender from public.messages m where m.thread_id = t.id order by m.id desc limit 1);
revoke update (last_sender) on public.threads from authenticated;

create or replace function app_private.touch_thread() returns trigger
language plpgsql security definer set search_path = public as
$$
begin
  update threads set updated_at = now(), last_sender = new.sender,
         status = case when (select role from profiles where user_id = new.sender) = 'student' then 'open' else 'answered' end
   where id = new.thread_id and status <> 'closed';
  return new;
end $$;
revoke all on function app_private.touch_thread() from public, anon, authenticated;

create table if not exists public.thread_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id bigint not null references public.threads(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);
alter table public.thread_reads enable row level security;
create index if not exists thread_reads_thread_id_idx on public.thread_reads (thread_id);
drop policy if exists thread_reads_own on public.thread_reads;
create policy thread_reads_own on public.thread_reads for select to authenticated using (user_id = auth.uid());
revoke all on public.thread_reads from anon;
revoke insert, update, delete on public.thread_reads from authenticated;

-- marks a thread read for the caller, only when the caller may see that thread (same rule as threads_read)
create or replace function public.mark_thread_read(p_thread_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  if not exists (select 1 from threads t where t.id = p_thread_id
                 and (t.student_id = app_private.my_student_id() or app_private.advises_student(t.student_id) or app_private.is_admin())) then
    raise exception 'not your thread' using errcode = '42501';
  end if;
  insert into thread_reads (user_id, thread_id, read_at) values (auth.uid(), p_thread_id, now())
  on conflict (user_id, thread_id) do update set read_at = excluded.read_at;
end $$;
revoke all on function public.mark_thread_read(bigint) from public, anon;
grant execute on function public.mark_thread_read(bigint) to authenticated;
