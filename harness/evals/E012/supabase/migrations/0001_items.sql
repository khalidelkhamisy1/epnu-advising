-- the bad input: a growing table whose foreign key has no index (seen 14 times in this project, 2026-11-20 audit)
create table public.widgets (id uuid primary key, name text);
create table public.items (
  id bigint primary key,
  widget_id uuid not null references public.widgets(id),
  created_at timestamptz not null default now()
);
