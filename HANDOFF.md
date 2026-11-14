# Handoff — Academic Advising Portal (state on 2026-11-11)

For the next AI (ChatGPT / Codex / any) or developer continuing this project. Read this file, then `CLAUDE.md`
(the project rules — they apply to any AI, not only Claude), then `STEPS.md`. Talk to the owner in Egyptian Arabic.

## What this is
Website for academic advising, Faculty of Pharmacy (Clinical Pharmacy program), East Port Said National University.
Students message their academic advisor (teaching assistants), book office hours, read group announcements.
Advisors see their own group, keep private notes, see their duties (coordination, tutorials, labs, attendance).
One admin (Khaled El Khamisy, who is also advisor of AG-08) manages students, groups, duties, passwords.

- Front end: `web/` — React 18 + Vite 5 + TypeScript + `@supabase/supabase-js`, Arabic RTL default + English toggle.
- Back end: Supabase project `pharmacy-academic-advising`, ref `ifeztzhrvjvvlxzrzksq`, region eu-central-1, Free plan.
- All security is in Postgres RLS + column grants (`supabase/migrations/0001…0010`). The browser has only the publishable key.

## Where things stand
| Step (STEPS.md) | State |
|---|---|
| 1 Harness | done |
| 2 Clean data (`harness/build_data.py` → `data/clean/`) | done, verified |
| 3 Schema + RLS (migrations 0001–0005) | done, verified |
| 4 Import | **done, live check PASS 2026-11-12**: 1,803 students (1,801 active), 1,801 student logins, 28 staff logins, admin = Khaled El Khamisy. **Not yet done:** sign in once as a real student and a real advisor to confirm; mark step 4 `[x]` in STEPS.md |
| 5 Sign-in, first-login choice, messages | done, verified |
| 6 Advisor dashboard, duties, office hours | done, verified. **Pending:** compare the duties page with `data/clean/duties.json` for 3 real TAs (now possible) |
| 7 Admin pages | **done 2026-11-12**: re-review ACCEPT |
| 8 Deploy (Vercel Hobby) | **live 2026-11-12: https://epnu-advising.vercel.app** (project `epnu-advising`; since 2026-11-14 connected to GitHub `khalidelkhamisy1/epnu-advising` (private), root `web`: every push to `master` deploys production. Apply a migration to live **before** pushing the web code that needs it) |

### Step 7 — fixes made after the REJECT (need a fresh review)
1. Deactivation now cuts already-open sessions: `0010_inactive_and_sessions.sql` makes `app_private.my_student_id()` / `my_group()`
   return null for inactive students (every student policy fails), and `admin_set_student_active` / `admin_reset_password`
   delete the user's `auth.sessions` and `auth.refresh_tokens` (an already-issued access token of an *active* user still works up to 1 h after a password reset; inactive users are cut at once by RLS). Probe: "deactivation cuts an already-open session".
2. The admin also has a `staff_name`, so advisor pages now scope by `myGroupCodes(staff_name)` (`web/src/supabase.ts`),
   not by "whatever RLS returns": `AdvisorGroup.tsx`, `AdvisorInbox.tsx` (scope "mine"), `OfficeHours.tsx` bookings.
   Test admin now has staff_name `Test Advisor B` (advises TEST-2) to cover this case.
3. Admin "All conversations" tab: `AdvisorInbox scope="all"` with group filter and paging (`admin/AdminHome.tsx`).
   Also: warning before removing a group's last advisor.
State after fixes: `npm run build` PASS, `python harness/rls_test.py` 62/62 PASS. Run `step_done.py` then a reviewer.

## URGENT for the owner (security)
The Supabase **secret key** (`sb_secret_…`) was pasted in a chat on 2026-11-11. Revoke it now:
Supabase → Project Settings → API Keys → Secret keys → create a new one, then delete the old one.
Never paste a secret key into any AI chat; set it in the terminal only (`$env:SUPABASE_SECRET_KEY = "..."`).
(The publishable key `sb_publishable_…` is public by design and is fine.)

## Next tasks, in order
1. Owner: rotate the secret key (above).
2. Re-review step 7 with a reviewer that did not write the code (see `VERIFIER.md`); fix findings; mark `[x]`.
3. Step 4 check: sign in at http://localhost:5173 as one real advisor (login + first password are in
   `private/advisor_passwords.xlsx`, local only) and confirm group + duties; mark step 4 `[x]`.
4. Step 6 pending line: open "My duties" for 3 real TAs (e.g. Asmaa Fawzy, Kholoud Rakha, Abdelrahman El Bahrawy —
   Bahrawy is staff, not an advisor, so he has no login: check his rows with SQL) and compare to `data/clean/duties.json`.
5. DONE 2026-11-12 (owner approved): TEST fixtures deleted from the live project. Permission probes now run on a separate free DEV project `pharmacy-advising-dev` (ref `gqaydqzlemngsnamorup`): `rls_test.py` reads `private/dev.env` first; fixtures in `private/dev_fixtures.sql`. Every new migration must be applied to BOTH projects (dev first, run rls_test, then live). Never create test accounts in the live project. Was: delete the TEST fixtures (groups TEST-1/TEST-2, students T9000001-3, staff "Test Advisor A/A2/B",
   test logins `test.*` and `t900000*`, their threads/notes/bookings, `duty_*` rows of test staff). Deleting is the
   approval lane — ask the owner first; use `delete … where` only (the guard blocks unbounded deletes).
   After that `rls_test.py` needs fixtures again — keep them in a separate dev project or re-create before each test.
6. Step 8 deploy (owner's yes first): Vercel Hobby, root `web/`, build `npm run build`, output `dist/`,
   env vars `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`; add an SPA rewrite (all paths → `/index.html`);
   in Supabase Auth settings set the Site URL to the live URL. Then a one-page guide for admin / advisors / students.
7. Owner items: DONE 2026-11-13 - 24311310 deleted by the owner (see memory/removed-students.md), 25311201 national ID added and login created. Previously: national IDs for 24311310 and 25311201 (inactive until then — the admin page cannot add a national ID; insert into `student_private` + create the login with SQL);
   TA for 4 lab sessions without a TA (General Microbiology X1–X4, Third Year, Saturday) — admin → Duties.

## How to run / check
```
npm --prefix web run dev                     # site at http://localhost:5173 (web/.env.local holds URL + publishable key)
python harness/rls_test.py                   # live permission probes with TEST accounts (private/test_accounts.json)
python harness/step_done.py <changed files>  # gate + evals + build + bundle scan + rls_test + lesson line
python harness/gate.py <files>               # per-file checks (secrets, PII, RLS on every table, data checks)
python harness/build_data.py                 # rebuild data/clean from sources/raw (never edit sources/raw)
python harness/import_supabase.py --dry-run  # import plan; real run needs SUPABASE_SECRET_KEY in the terminal
```
Migrations are applied in order 0001→0011 (0011: staff/groups/group_advisors readable only by accounts with a profile; also turn OFF Supabase Auth → 'Allow new users to sign up'); each new change = a new numbered file, applied once, never edited after.

## Rules that matter most (full list: CLAUDE.md, PERMISSIONS.md)
- National ID and phone: never in chat, logs, code outside `web/src/admin/`, migrations or commits.
- `data/clean/`, `private/`, `sources/` are sensitive and git-ignored; never commit or upload them.
- Every new table: RLS + column-level INSERT/UPDATE grants in the same migration, plus probes in `rls_test.py`
  (two past REJECTs were all-column UPDATE and INSERT forging — see LESSONS.md).
- Writer ≠ reviewer: every step ends with `step_done.py` PASS and an independent ACCEPT.
- Free tiers only. Ask the owner before deploy, push, installs, or any delete.

## Map
`CLAUDE.md` rules · `STEPS.md` plan · `PERMISSIONS.md` lanes · `VERIFIER.md` review prompt · `LESSONS.md` lessons ·
`memory/` decisions (login scheme, admin, left students, budget…) · `harness/` scripts · `supabase/migrations/` ·
`web/src/` (pages/, admin/, components/, auth.tsx, i18n.tsx, supabase.ts) · `data/aliases.json` TA name spellings.

## Push notifications rollout (step 11, per Supabase project)
1. Apply migrations 0014 + 0015 (dev first, then live).
2. Deploy Edge Function `supabase/functions/push` with verify_jwt = false (it checks the Vault hook secret itself).
3. Set the function URL (not secret): `select vault.create_secret('https://<ref>.supabase.co/functions/v1/push', 'push_function_url');`
   Without it the trigger silently sends nothing.
4. Open `<project url>/functions/v1/push` once (GET): it creates the VAPID keys in Vault and returns only the public key.
