-- 0040 (owner, 2026-11-16): open absence requests that no staff member has answered yet follow the 0038/0039 split.
-- A request with section / lab rows goes to that course's section coordinators; the lecture attendance coordinator
-- keeps it only when it also has lecture rows (same rule as start_absence). Requests with any staff reply, answered
-- or closed requests, and lecture-only requests are not touched. Safe to run twice.

create temporary table reroute_0040 on commit drop as
select t.id, min(ai.course) course, bool_or(ai.session_type = 'lecture') has_lecture
  from public.threads t join public.absence_items ai on ai.thread_id = t.id
 where t.kind = 'absence' and t.status = 'open'
   and not exists (select 1 from public.messages m where m.thread_id = t.id and m.sender_role is not null)
 group by t.id
having bool_or(ai.session_type <> 'lecture')
   and exists (select 1 from public.duty_sections ds where ds.course = min(ai.course));

-- practical-only: the lecture attendance coordinator hands it over
delete from public.thread_staff ts using reroute_0040 x
 where ts.thread_id = x.id and ts.via = 'attendance' and not x.has_lecture;

-- every section coordinator of the course gets it (an attendance coordinator who also teaches it keeps one row)
insert into public.thread_staff (thread_id, staff_name, via)
select x.id, ds.staff_name, 'section'
  from reroute_0040 x join public.duty_sections ds on ds.course = x.course
on conflict do nothing;
