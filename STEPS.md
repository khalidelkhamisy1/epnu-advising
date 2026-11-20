# Academic Advising Portal — Steps

Deadline: none set · Budget: see RULE 0 · Current step = first unchecked box.
Step-done = `python harness/step_done.py <changed files>` passes (gate + evals + `lesson |` line) and the
verifier (`VERIFIER.md`) answers ACCEPT.

## Phase 1 — Harness

- [x] **1. Build and prove the harness** (2026-11-11: 9 selftests pass, evals 5/5, guard deny + hook stop shown)
  - **Deliverable:** `CLAUDE.md`, `STEPS.md`, `PERMISSIONS.md`, `VERIFIER.md`, `LESSONS.md`, `memory/`, `harness/*.py`, `.claude/settings.json`, `.gitignore`
  - **Inputs:** `kits/kits/harness-kit`, `kits/kits/zero-trust-kit`
  - **Non-goals:** no data import, no website code
  - **Acceptance:** every `harness/*.py --selftest` passes; each gate check shown failing on a bad example and passing on a good one; guard denies an edit to `sources/raw/`; `evals.py` all pass
  - **Needs approval:** none
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

## Phase 2 — Data

- [x] **2. Ingest and clean the data** (2026-11-11: build_data PASS, gate PASS, evals 6/6, verifier ACCEPT)
  - **Deliverable:** `sources/md/*.md`; `data/clean/students.json`, `groups.json`, `staff.json`, `duties.json`; `data/aliases.json`; `data/clean/REPORT.md` (counts only, no PII)
  - **Inputs:** `sources/raw/*`
  - **Non-goals:** no Supabase writes, no website
  - **Acceptance:** 14 groups with the PDF counts; 1,803 group IDs unique; every ID prefix matches its cohort; excluded and missing students listed by ID; 28 advisors mapped; each TA's per-report hours equal the summary tables; gate 0 findings
  - **Needs approval:** none
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **3. Database schema and access rules** (2026-11-11: migrations 0001-0005 applied, rls_test 45/45, verifier ACCEPT after 2 REJECT rounds)
  - **Deliverable:** `supabase/migrations/*.sql` (tables, RLS, functions); `harness/rls_test.py`
  - **Inputs:** `data/clean/*.json` field names only
  - **Non-goals:** no real data upload; no website
  - **Acceptance:** every table has RLS; `rls_test.py` passes as student, advisor, admin, anonymous (cross-student read, cross-group read, national_id read all denied)
  - **Needs approval:** create the Supabase project; apply each migration
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **4. Import data and create accounts** (2026-11-12: 1,803 students / 1,801 logins / 28 staff logins, 0 errors; live sign-in check PASS for 3 real advisors incl. admin)
  - **Deliverable:** `harness/import_supabase.py`; accounts for students (password = national ID, must choose on first login) and 28 advisors; `private/advisor_passwords.xlsx` (local only)
  - **Inputs:** `data/clean/*.json`
  - **Non-goals:** no website changes
  - **Acceptance:** row counts in Supabase equal `REPORT.md`; a sample student and advisor can sign in; `rls_test.py` passes on real data
  - **Needs approval:** the import run; creating the password sheet
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

## Phase 3 — Website

- [x] **5. Sign-in, first-login password choice, student ↔ advisor messages** (2026-11-11: build PASS, browser-tested with TEST accounts, verifier ACCEPT after 1 REJECT)
  - **Deliverable:** `web/` app: login (ID + password), keep-or-change password screen, student home, message threads, AR/EN switch
  - **Non-goals:** advisor dashboard, admin
  - **Acceptance:** `npm run build` passes; gate 0 findings; manual run in browser: student signs in, chooses, sends a message; advisor sees it
  - **Needs approval:** each npm package install (named)
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **6. Advisor dashboard, TA duties, office hours** (2026-11-11: build PASS, rls_test 52/52, verifier ACCEPT; duties vs duties.json for 3 real TAs PASS 2026-11-12)
  - **Deliverable:** advisor pages: my group (search, notes, announcements), my duties (coordinated courses, attendance duty, labs, workload), office-hour slots; student booking page
  - **Non-goals:** admin
  - **Acceptance:** build passes; gate 0; advisor sees only own group; duties match `duties.json` for 3 sample TAs; a student books and the advisor sees it; rls probe: advisor cannot lower capacity / move a slot that already has bookings (verifier note 2026-11-11)
  - **Needs approval:** none beyond named installs
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **7. Admin pages** (2026-11-12: re-review ACCEPT; rls_test 62/62)
  - **Deliverable:** admin: all groups, move student between groups, deactivate student, edit duties, see all threads, reset a password
  - **Non-goals:** deployment
  - **Acceptance:** build passes; gate 0; `rls_test.py` passes; only the admin account can open admin pages
  - **Needs approval:** none
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **8. Deploy** (2026-11-12: live at https://epnu-advising.vercel.app; Vercel Hobby, env vars saved; guide GUIDE.md)
  - **Deliverable:** live URL on Vercel Hobby; one-screen guide for admin, advisors, students
  - **Non-goals:** new features
  - **Acceptance:** live site sign-in works for a student, an advisor, the admin; no secret key in the bundle (gate on build output)
  - **Needs approval:** `git push`, `vercel` deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **9. Absence request (student complaint form, part 1)** (2026-11-12: rls_test 85/85 on dev, verifier ACCEPT after 1 REJECT; 0012 applied to live; deployed)
  - **Deliverable:** student picks one or more rows (course from own year + lecture/section/lab + week 1-15) and writes a comment; it reaches the advisor as ONE thread with the rows shown as a table; admin manages the course list per year (pre-filled from the lab schedule)
  - **Non-goals:** accept/reject per row, other complaint types, attachments
  - **Acceptance:** migration on dev first; `rls_test.py` passes with new probes (student sends only own-year courses, other student/other advisor cannot read the rows, rows cannot be written directly, only admin edits courses); build passes; gate 0; manual run on dev: student sends 2 courses, advisor sees one thread with both
  - **Needs approval:** applying the migration to live; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **10. Registered courses + midterm regrade request** (2026-11-12: rls_test 104/104 on dev, verifier ACCEPT; 0013 applied to live; deployed)
  - **Deliverable:** after first login a student must pick the courses they are registered in (any year, grouped by year; editable later from "My courses"); the absence form lists only those courses; new request "midterm regrade": one or more registered courses + a comment -> ONE thread with the courses listed
  - **Non-goals:** other profile questions, accept/reject, grades, advisor editing a student's courses
  - **Acceptance:** migration on dev first; `rls_test.py` passes with new probes (student sets only own courses and only existing ones; rows written only through functions; absence/regrade refuse unregistered courses; other student / other group's advisor cannot read courses or regrade rows; own advisor can); build passes; gate 0; manual run on dev: new student is asked for courses, absence shows only them, regrade with 2 courses reaches the advisor as one thread
  - **Needs approval:** applying the migration to live; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:** existing live students will all see the course screen on their next visit (intended)

- [x] **11. Advisor tools, 30-day cleanup, installable app, live refresh, push notifications** (2026-11-13: verifier ACCEPT after 2 REJECTs for missing real-device / Excel evidence; rls_test 119/119; 0014+0015 + Edge Function live; deployed)
  - **Deliverable:** advisor inbox filter by request type + CSV export (Excel) of absence / regrade rows; threads with no activity for 30 days are deleted daily (pg_cron); the site installs as an app (manifest + service worker) and the browser can save the login; open lists and threads refresh every 5 s while visible; Web Push to the advisor(s) when a student writes and to the student when staff reply, also when the app is closed (Edge Function `push`, keys kept in Supabase Vault)
  - **Non-goals:** new request types, unread counters, e-mail/SMS, paid services
  - **Acceptance:** migration on dev first; `rls_test.py` passes with new probes (push subscriptions: own only, written only through functions; push config / recipients / purge not callable by users); build passes; gate 0; manual run on dev: CSV opens with Arabic text, a push arrives for a new reply, the app installs; a 31-day-old test thread is purged and a fresh one is kept
  - **Needs approval:** applying the migration to live; deploying the Edge Function to live; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **12. Mobile-first redesign (impeccable; canon direction, quality bar Google Classroom + WhatsApp)**
  - **Deliverable:** new design system (navy from the logos, 44px targets, icon set); app shell with bottom tab bar on phones and side navigation on laptops; student home (greeting, one "new request" action, latest requests, announcements); "My requests" list; two-step new request (type cards, then form with a 15-cell week grid; course picker only when needed); WhatsApp-style thread page; advisor inbox with status segments, type chips, export; "More" page (courses / duties / admin, install, notifications, language, sign out); unread dots; only advisors close a conversation (0016)
  - **Non-goals:** new request types, admin page redesign beyond the shared styles, office-hours redesign beyond the shared styles
  - **Acceptance:** migration 0016 on dev first; `rls_test.py` passes with the 0016 probes; build passes; gate 0; impeccable detector clean; checked at 375px and 1280px on dev (student home, new absence request, requests list, thread, advisor inbox, More); impeccable finish review; DESIGN.md written
  - **Needs approval:** applying 0016 to live; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:** 2026-11-13 UI verifier ACCEPT (after 1 REJECT: tap targets 36/40px -> 44px); detector clean; DESIGN.md written; UI deployed to live (works without 0016: no unread dots yet, student close hidden in UI). DONE 2026-11-13: owner applied 0016 by hand in the SQL editor (live first by mistake, then dev); rls_test 126/126 on dev incl. 7 new 0016 probes; unread dot + tab badge appear on a reply and clear after opening the thread (checked on dev).

- [x] **13. Admin deletes messages and conversations** (2026-11-13: rls_test 131/131 on dev, verifier ACCEPT; 0017 on live; deployed)
  - **Deliverable:** the admin can delete one message (button on each bubble) or a whole conversation (thread menu), each after a confirmation; nobody else can delete
  - **Non-goals:** students or advisors deleting, undo / trash, bulk delete
  - **Acceptance:** migration 0017 on dev first; `rls_test.py` passes with new probes (student, advisor, other student and anon cannot delete; admin deletes one message; admin deletes a conversation and its messages and rows go with it); build passes; gate 0; manual run on dev
  - **Needs approval:** applying 0017 to live; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:**

- [x] **14. Course staff on the student home + requests routed to course staff** (2026-11-13: rls_test 147/147 on dev, verifier ACCEPT; 0018 on live, all 33 courses have both coordinators; deployed)
  - **Deliverable:** student home lists each registered course with its course coordinator and attendance coordinator; an absence request also reaches the attendance coordinator(s) of its courses and a regrade request the course coordinator(s): they see it in their inbox, read it, reply and get the push; four duty course names fixed to match the course list
  - **Non-goals:** coordinators closing threads, coordinators exporting, routing general questions, changing who coordinates what
  - **Acceptance:** migration 0018 on dev first; `rls_test.py` passes with new probes (involved staff read the thread, rows and the student's row and can reply; they cannot close; an uninvolved advisor of another group still sees nothing; thread_staff written only by the functions; my_course_staff returns only the caller's courses); build passes; gate 0; manual run on dev
  - **Needs approval:** applying 0018 to live; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:** owner: a coordinator's reply counts as "answered" (verifier F1, kept). Inbox/badge use a `thread_staff!inner` join, not an id list (F2). F3 fixed: `harness/import_supabase.py` maps the 4 short duty names (`DUTY_COURSE_NAMES`, same as 0018) so a re-import keeps them; selftest covers it, and the 33 mapped names equal the 33 live courses.

- [x] **15. More request types, saved replies, overdue requests, follow-up flag** (owner, 2026-11-13)
  - **Deliverable:** three new student request types with a course picker (registered courses) + comment: exam excuse (also reaches the course coordinator, like regrade), exam timetable clash (2+ courses, advisor only), course withdrawal (advisor only); saved replies for staff (built-in ones + their own, insert with one tap in the thread); a request waiting for a reply over 48 h is marked "overdue" in the inbox, and over 72 h it shows in an admin "overdue" filter; advisors (and the admin) can flag a student "needs follow-up" with a short note, shown in the group list and on the student page
  - **Non-goals:** attachments, a confidential complaint type, automatic flags, changing who closes threads
  - **Acceptance:** migration 0019 on dev first; `rls_test.py` passes with new probes (new kinds only through the function with registered courses; clash needs 2+ courses; exam excuse reaches the coordinator, clash / withdrawal do not; saved replies own-only and staff-only; flags readable / writable only by the student's advisors and the admin, never by the student); build passes; gate 0; manual run on dev
  - **Needs approval:** applying 0019 to live; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:** DONE 2026-11-13. Verifier ACCEPT (no blockers). 0019 on dev, then live; rls_test 174/174. Owner then removed midterm regrade from new requests (UI only: old regrade threads still show; server function kept). Owner also asked to drop the student email: 0021 on dev and live (live after the new site was deployed). Student list and admin groups page rebuilt as mobile lists/cards. Follow-ups from the verifier, not done: overdue clock resets on a student follow-up (S1); stats day edges in UTC vs Cairo (S2).

- [x] **16. Admin statistics + semester advising report** (owner, 2026-11-13)
  - **Deliverable:** a durable request log (no message text) filled by triggers, so numbers survive the 30-day cleanup; an admin "Statistics" tab for a date range: requests by type, by course, by week and by group, open / overdue now, and per advisor the replies and the average time to first reply; a "semester report" download (Excel-ready CSV: summary + one row per request)
  - **Non-goals:** advisor-level statistics pages, charts library, PDF export, satisfaction ratings
  - **Acceptance:** migration 0020 on dev first; `rls_test.py` passes with new probes (log readable only by the admin, not writable by anyone; stats function admin only; log row survives deleting the thread; first reply time recorded from the first staff message); build passes; gate 0; manual run on dev
  - **Needs approval:** applying 0020 to live; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:** DONE 2026-11-13. Verifier ACCEPT. 0020 on dev, then live (backfilled 4 live requests). request_log is never purged and holds no message text.

- [x] **17. Verifier follow-ups S1 + S2 from step 15** (owner, 2026-11-14)
  - **Deliverable:** S1: the overdue clock is `threads.waiting_since` (0035), set when the student starts waiting, kept on student follow-ups, cleared on a staff reply or close, recomputed when a reply is deleted; inbox badge, overdue filter, nav count, admin stats and reminders use it. S2: the statistics range and the semester report use Cairo days (Cairo midnight edges, Cairo dates in the CSV)
  - **Non-goals:** changing the 48 h / 72 h limits, the 30-day cleanup, unread marks or sort order (they keep `updated_at`)
  - **Acceptance:** 0035 + 0036 on dev first; `rls_test.py` passes with `probes_overdue_clock` (follow-up keeps the clock, reply clears it, deleted reply restores it, nobody writes it); build passes; gate 0; verifier ACCEPT
  - **Needs approval:** applying 0035 to dev and live (live before the web push to `master`); push; deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:** 2026-11-14: code written, build PASS. Cloud session has no `private/`, so rls_test could not run here.
    Verifier REJECT (no dev / rls_test evidence; code judged correct). Fixed its findings in 0036 + web: staff can no
    longer set a status directly except close / reopen (an unanswered request could be marked "answered" with no reply);
    `untouch_thread` search_path ends with pg_temp; probes renamed `probes_overdue_clock`, a skipped probe now fails,
    close / reopen / staff-"answered" probes added; Cairo day start is exact on summer-time change days; the overdue
    filter falls back to `updated_at` until 0035 is live (`overdueColumn`, `web/src/supabase.ts`). Apply 0035 then 0036.
    2026-11-15: 0035 + 0036 applied to dev by the owner (SQL editor); checked: column, both triggers, untouch_thread
    search_path, no open thread without a clock. Next: rls_test on dev from the owner's machine, then verifier, then live.
    2026-11-15 (local session): rls_test 292/292 on dev (probes_overdue_clock included; call() now retries dropped
    connections only); step_done gate/evals/build PASS; 0035 then 0036 applied to LIVE before the push of master
    (93 open threads, all with a clock); production deploy of 46aa58c READY. Verifier (Code Reviewer): ACCEPT.
    Watch (inherited from 0017, minor): reopen a closed thread whose last message is staff, then delete a message ->
    untouch sets "answered" and clears the clock without a new reply.
    2026-11-16: fixed by 0037 (deleting a message never moves open -> answered; the clock moves only when the message
    that started it is deleted). rls_test 295/295 on dev (3 new probes, delete status checked); gate PASS; verifier
    ACCEPT; 0037 applied to LIVE.

- [x] **18. Dean dashboard (read-only) + the same pages for the admin** (owner, 2026-11-16)
  - **Deliverable:** a new role `dean` (one login, made with `harness/add_dean.py`) that only reads: students (accounts, signed in at least once, active in the last 7 days, per cohort and group), staff (count, advisors, groups), per-staff work (groups, students, requests received, first replies, average first reply, % answered within 48 h, open / overdue now, office-hour slots and bookings, last reply, last sign-in) ranked by reply speed with a colour, a staff page with that staff member's conversations (whole conversation, never psychological support) and a read-only conversation view, the existing statistics + semester report, top courses, and a printable weekly report (browser print → PDF). The admin gets the same pages as a "Dean dashboard" tab and at the same routes.
  - **Non-goals:** any write for the dean (no messages, no closing, no edits); national ID or phone anywhere; keeping replies longer than today (owner, 2026-11-16: retention unchanged); notifications for the dean; psychological-support conversations or their per-student counts.
  - **Acceptance:** 0041 + 0042 on dev first; `rls_test.py` passes with new probes (dean reads only through the dean_* functions and admin_stats, with no direct read on request_log / students (0038); dean cannot read student_private, threads, messages directly, cannot send, close or write anything; the thread function refuses a support conversation; advisors and students get "dean or admin only" from every dean function); build passes; gate 0; verifier ACCEPT
  - **Needs approval:** applying 0041 and 0042 to dev and live (after master's 0035-0040; 0041 reads waiting_since from 0035); creating the dean login on live (owner gives the name; the password goes only to the private sheet); deploy
  - **If blocked:** stop, write what was tried in Notes, do not guess
  - **Notes:** owner decisions 2026-11-16: whole conversation except psychological support; retention unchanged; login named after the dean; extras: ranking by reply speed, office hours per staff, printable weekly report, top courses.
    2026-11-16: 0037 (now 0041) applied to dev (MCP) and checked: role check has dean, 6 functions and 2 read policies present, admin_stats
    accepts dean; as the dev admin the functions return data (overview, 4 staff rows, stats, staff threads); as an advisor
    request_log and student_private read 0 rows. Next: dev test dean (add_dean.py --dev) + rls_test on the owner's machine.
    Verifier REJECT (2026-11-16): F1 the dean could read request_log directly, incl. support rows with student ids (and names
    via students), e.g. in the semester-report CSV. Fixed in 0038 (now 0042): both direct dean policies dropped; the report comes from
    dean_report_rows() which never returns support (owner: keep the report for the dean). Also: probes tightened (non-vacuous
    reads, threads checked after creation, write probes for announcements / office hours / flags / templates, support row
    absent from the dean's report), "Duties" and notification tips hidden for the dean, staff name not decoded twice, back
    button returns to the previous page (admin tab). F4: live order written in 0042 and here.
    2026-11-16: 0038 (now 0042) applied to dev and checked: both dean policies gone; dean_report_rows returns 1236 rows with 0 support
    rows, while the admin's request_log still has its 81 support rows.
    2026-11-16: owner chose to go live without running rls_test on his machine. Done instead (rolled back, nothing saved):
    a temporary dean on dev and on live read 0 rows of request_log / students / student_private / threads / messages /
    notes; dean functions work (live: 1803 students, 743 signed in, 29 staff rows, 424 requests in 120 days, 0 support rows
    in the dean report); on dev the dean was refused a support thread, a message, an announcement and closing a thread.
    Branch rebased on master (0037-0040 already live); dean migrations renumbered 0041 + 0042 and applied to LIVE.
    2026-11-20: dev test dean in place; rls_test 344/344 after 0046 (all dean probes ran); gate PASS, evals 12/12, build PASS
    (step_done 2026-11-20). Verifier ACCEPT (Code Reviewer): every criterion evidenced; 0046 only wraps auth.uid() in a select.
    Follow-ups (not blockers): restore a non-vacuous "dean reads no advisor notes" probe (dropped in 9153429); admin_stats /
    dean_staff still count support in aggregate (no per-student data); dean_report_rows drops request_log rows with a NULL kind.

- [x] **19. Decision on a single-row absence request** (owner, 2026-11-19)
  - **Deliverable:** the student's group advisor or an admin can record one accepted or rejected decision with a short reason on an open single-row absence conversation. The student sees the result on their request card and the reason in the conversation.
  - **Non-goals:** changes to attendance records, exam excuses, multi-row decisions, conversation status, retention or notifications.
  - **Acceptance:** the dev permission probes cover allowed decisions, cross-group and coordinator denial, direct writes, invalid input, student visibility, and duplicate decisions. Web build and project gate pass.
  - **Needs approval:** apply the migration to dev and run write probes, then apply to live before any production deployment. Dev and its probes approved by the owner on 2026-11-19.
  - **Done 2026-11-20:** 0045 on dev; rls_test 344/344 (10 absence-decision probes, dean included); build and gate pass.
    0045 applied to LIVE before the push (owner approved 2026-11-20).

- [ ] **20. Confirm before a student sends a request** (owner, 2026-11-20)
  - **Deliverable:** every student request form (question, absence, withdrawal, exam excuse, exam clash, course issue,
    psychological support) shows a confirm sheet with what the student picked (course lines) and their text, and sends
    only after "Yes, send it"; "Go back and edit" keeps everything they chose and typed.
  - **Non-goals:** server or schema changes, staff replies, editing a request after sending.
  - **Acceptance:** build passes; gate 0; the sheet opens on each form and nothing is sent until the student confirms.

- [ ] **21. "Done" for staff and "Solved, thanks" for the student** (owner, 2026-11-20)
  - **Deliverable:** on an answered conversation the involved staff member presses "Done": the thread stays writable,
    but a later student message keeps it answered, so it never starts the overdue clock; the student sees "your advisor
    marked this done, send a new request for anything new"; staff can undo (the clock starts from the undo if the
    student wrote last). The student gets "Solved, thanks" on an answered conversation, which closes it (closed by Student).
  - **Non-goals:** changes to "End conversation", the overdue thresholds, reminders, retention or the dean pages.
  - **Acceptance:** 0047 on dev; rls_test passes with the soft-close probes (who may, when, no direct write, clock
    behaviour, student close); build and gate pass.
  - **Needs approval:** apply 0047 to dev and run the probes, then live before the push.
  - **Dev 2026-11-20:** 0047 on dev (owner approved); rls_test 354/354, build and gate pass.
    0047 applied to LIVE before the push (owner approved 2026-11-20). Not yet tried by hand on the site.

- [ ] **22. The group advisor forwards a request** (owner, 2026-11-20)
  - **Deliverable:** on an open request the group advisor (or admin) presses "Forward", picks the course, then course
    coordinator / attendance coordinator / section coordinator, then the person if several hold that duty. The request
    goes to that person only (earlier routing removed), the overdue clock keeps running from when the student started
    waiting, and the statistics (dean staff table, admin overdue list, reminders) count it for that person, not the advisor.
    Student and staff see "forwarded to X (role)".
  - **Why:** requests that waited too long, and students who sent to the wrong place.
  - **Non-goals:** changing the request's own course rows, forwarding by coordinators, a push to the new person at forward time.
  - **Acceptance:** 0048 on dev; rls_test passes with the forward probes (who may, duty check, no direct write, clock kept,
    only the new person, log and staff table); build and gate pass.
  - **Needs approval:** apply 0048 to dev and run the probes, then live before the push.
  - **Dev 2026-11-20:** 0048 on dev (owner approved); rls_test 365/365, build and gate pass.
    0048 applied to LIVE before the push (owner approved 2026-11-20). Not yet tried by hand on the site.

- [ ] **23. The student edits or deletes a request** (owner, 2026-11-20)
  - **Deliverable:** until a staff member replies, the student's request page shows "Edit request" and "Delete request".
    Edit opens the same form filled with what they sent (courses, type, weeks, dates, reason, text); sending creates the
    new request (routed by its new course) and deletes the old one. Delete removes it after a confirm. A deleted request
    leaves the statistics (request_log row removed).
  - **Non-goals:** editing after a staff reply, editing old regrade requests (delete only), staff editing student text.
  - **Acceptance:** 0049 on dev; rls_test passes with the student-delete probes; build and gate pass.
  - **Needs approval:** apply 0049 to dev and run the probes, then live before the push.
  - **2026-11-20:** 0049 on dev, rls_test 370/370, build and gate pass; 0049 on LIVE before the push (owner: "apply and push").
    Not yet tried by hand on the site.
