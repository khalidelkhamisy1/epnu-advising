-- 0026 (owner, 2026-11-14): each advising group's WhatsApp group link, shown on the student's home card.
-- A student reads only their own group's link (so nobody joins another group's chat); the group's advisors read
-- theirs; only the admin writes. The links themselves are data, entered by the admin (never in this file).
-- Safe to run twice.

create table if not exists public.group_links (
  group_code text primary key references public.groups(code) on update cascade on delete cascade,
  whatsapp_url text not null check (whatsapp_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$'),
  updated_at timestamptz not null default now()
);
alter table public.group_links enable row level security;
revoke all on public.group_links from anon;
grant select, insert, update, delete on public.group_links to authenticated;

drop policy if exists group_links_read on public.group_links;
create policy group_links_read on public.group_links for select to authenticated
  using (group_code = app_private.my_group() or app_private.advises_group(group_code) or app_private.is_admin());

drop policy if exists group_links_admin on public.group_links;
create policy group_links_admin on public.group_links for all to authenticated
  using (app_private.is_admin()) with check (app_private.is_admin());
