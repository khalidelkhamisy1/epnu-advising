-- 0034 (owner, 2026-11-14): split the absence / exam-excuse conversations made before 0033 that cover several courses,
-- one conversation per course, like new requests. Data only; safe to run twice (only threads with 2+ courses move).
-- Per old thread T: T keeps its first course (A-Z); every other course gets a new thread with the same student, kind,
-- reason, status, dates and closing fields, its course rows moved over, the full message history copied (same senders,
-- times, names and roles) and the read marks copied. thread_staff follows each course's coordinator. Message triggers
-- are off during the copy, so nobody gets a notification and nothing is re-stamped; they are back on at the end.
-- request_log: one row per conversation, each with its own course and the original reply / close fields.

alter table public.messages disable trigger user;

do $$
declare
  t record;
  c text;
  nid bigint;
  first_c text;
  via_kind text;
begin
  for t in
    select th.* from threads th
     where th.kind in ('absence', 'exam_excuse')
       and (select count(distinct x.course) from (select course from absence_items a where a.thread_id = th.id
                                                  union select course from regrade_items r where r.thread_id = th.id) x) > 1
  loop
    via_kind := case when t.kind = 'absence' then 'attendance' else 'coordinator' end;
    select min(x.course) into first_c from (select course from absence_items where thread_id = t.id
                                            union select course from regrade_items where thread_id = t.id) x;

    for c in select distinct x.course from (select course from absence_items where thread_id = t.id
                                            union select course from regrade_items where thread_id = t.id) x
              where x.course <> first_c order by 1 loop
      insert into threads (student_id, subject, kind, excuse_reason, status, created_at, updated_at, last_sender, closed_at, closed_by)
        values (t.student_id,
                case when t.kind = 'absence' then 'غياب: ' || c || ' / Absence: ' || c
                     else 'عذر امتحان: ' || c || ' / Exam excuse: ' || c end,
                t.kind, t.excuse_reason, t.status, t.created_at, t.updated_at, t.last_sender, t.closed_at, t.closed_by)
        returning id into nid;
      update absence_items set thread_id = nid where thread_id = t.id and course = c;
      update regrade_items set thread_id = nid where thread_id = t.id and course = c;
      insert into thread_staff (thread_id, staff_name, via)
        select distinct nid, da.staff_name, 'attendance' from duty_attendance da where t.kind = 'absence' and c = any (da.lectures)
        union
        select distinct nid, dc.staff_name, 'coordinator' from duty_coordination dc where t.kind = 'exam_excuse' and dc.course = c
      on conflict do nothing;
      insert into messages (thread_id, sender, body, created_at, sender_name, sender_role)
        select nid, m.sender, m.body, m.created_at, m.sender_name, m.sender_role from messages m where m.thread_id = t.id order by m.id;
      insert into thread_reads (user_id, thread_id, read_at)
        select r.user_id, nid, r.read_at from thread_reads r where r.thread_id = t.id on conflict do nothing;
      update request_log l set courses = array[c], first_reply_at = o.first_reply_at, first_reply_by = o.first_reply_by,
             repliers = o.repliers, closed_at = o.closed_at, closed_by = o.closed_by
        from request_log o where l.thread_id = nid and o.thread_id = t.id;
    end loop;

    -- T keeps the first course only
    update threads set subject = case when t.kind = 'absence' then 'غياب: ' || first_c || ' / Absence: ' || first_c
                                      else 'عذر امتحان: ' || first_c || ' / Exam excuse: ' || first_c end
     where id = t.id;
    delete from thread_staff ts where ts.thread_id = t.id and ts.via = via_kind
       and not exists (select 1 from duty_attendance da where t.kind = 'absence' and da.staff_name = ts.staff_name and first_c = any (da.lectures))
       and not exists (select 1 from duty_coordination dc where t.kind = 'exam_excuse' and dc.staff_name = ts.staff_name and dc.course = first_c);
    insert into thread_staff (thread_id, staff_name, via)
      select distinct t.id, da.staff_name, 'attendance' from duty_attendance da where t.kind = 'absence' and first_c = any (da.lectures)
      union
      select distinct t.id, dc.staff_name, 'coordinator' from duty_coordination dc where t.kind = 'exam_excuse' and dc.course = first_c
    on conflict do nothing;
    update threads set routed = exists (select 1 from thread_staff where thread_id = t.id) where id = t.id;
    update request_log set courses = array[first_c] where thread_id = t.id;
  end loop;
end $$;

alter table public.messages enable trigger user;
