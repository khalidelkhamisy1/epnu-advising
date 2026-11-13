-- 0007: step-5 verifier note: reject subjects/bodies made of spaces only (direct API calls skip the UI trim).
alter table public.threads add constraint threads_subject_not_blank check (length(btrim(subject)) > 0);
alter table public.messages add constraint messages_body_not_blank check (length(btrim(body)) > 0);
alter table public.announcements add constraint ann_not_blank check (length(btrim(title)) > 0 and length(btrim(body)) > 0);
alter table public.student_notes add constraint notes_body_not_blank check (length(btrim(body)) > 0);
