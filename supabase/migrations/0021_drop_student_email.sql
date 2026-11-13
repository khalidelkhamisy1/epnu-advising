-- 0021: the owner does not use the student email (it is only "<id>@epnu.com"); drop it to save space (owner, 2026-11-13).
-- Sign-in does not use this column: logins are auth users "<login>@advising.epnu.local".
alter table public.students drop column if exists email;
