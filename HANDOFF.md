# Handoff — Academic Advising Portal (state on 2026-11-15)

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
| 4 Import | done 2026-11-12: 1,803 students (1,801 active), 1,801 student logins, 28 staff logins, admin = Khaled El Khamisy; live sign-in check PASS for 3 real advisors |
| 5 Sign-in, first-login choice, messages | done, verified |
| 6 Advisor dashboard, duties, office hours | done, verified; duties vs `duties.json` for 3 real TAs PASS 2026-11-12 |
| 7 Admin pages | **done 2026-11-12**: re-review ACCEPT |
| 8 Deploy (Vercel Hobby) | **live 2026-11-12: https://epnu-advising.vercel.app** (project `epnu-advising`; since 2026-11-14 connected to GitHub `khalidelkhamisy1/epnu-advising` (private), root `web`: every push to `master` deploys production. Apply a migration to live **before** pushing the web code that needs it) |

| 9–16 Absence, courses + regrade, advisor tools + push, mobile redesign, admin delete, course-staff routing, more request types + saved replies + overdue + flags, admin statistics | all done 2026-11-12…13, verifier ACCEPT each, live (0012–0021) |
| **17 Verifier follow-ups S1 + S2** | **in progress** — see below |

### After step 16: owner requests done directly (live, deployed, no STEPS entry)
0022 staff WhatsApp (own number only, wa.me for students) · 0023/0024 exam excuse and exam clash cards · 0025 support
request + office hours without a limit · 0026 group WhatsApp links · 0027 staff reminders (pg_cron, Cairo time) ·
0028/0029 course problem request · 0030 end-conversation button, next-day cleanup of ended chats, coordinator-led
requests, who replied · 0031 WhatsApp on/off · 0032 staff delete own message · 0033/0034 one conversation per course
for absence / exam excuse (old ones split). Also: app renamed Morshedy, dark mode, required notifications, code split.

### Step 17 — where it stands (branch `ccr-69539feb-1rs0ov`, NOT merged to `master`, live unchanged)
- **S1 (0035):** overdue clock is `threads.waiting_since` (set when the student starts waiting, kept on follow-ups,
  cleared on a staff reply or close, recomputed when a reply is deleted). Used by the inbox badge / overdue filter,
  nav count, `admin_stats`, `nudge_staff`, `nudge_tick`. `updated_at` keeps sort, unread and the 30-day cleanup.
- **S2 (web only):** statistics range and semester report use Cairo days (`cairoStart` / `cairoDay` in
  `web/src/admin/AdminStats.tsx`), exact on summer-time change days.
- **Reviewer (2026-11-14): REJECT only for missing dev / rls_test evidence; code judged correct.** Its findings fixed
  in 0036 + web: staff may change a status directly only to close or reopen (an advisor could mark an unanswered
  request "answered" without a reply); `untouch_thread` search_path + pg_temp; `probes_overdue_clock` in
  `harness/rls_test.py`; overdue filter falls back to `updated_at` until 0035 is live (`overdueColumn`).
  Finding "password reset = national ID" is the owner's choice, not a bug (`memory/login-scheme.md`).
- **2026-11-15: 0035 + 0036 applied to DEV** (owner, SQL editor) and checked. **Not on live.**

## URGENT for the owner (security)
The Supabase **secret key** (`sb_secret_…`) was pasted in a chat on 2026-11-11. Unless the owner confirms it was
rotated, ask: revoke it now:
Supabase → Project Settings → API Keys → Secret keys → create a new one, then delete the old one.
Never paste a secret key into any AI chat; set it in the terminal only (`$env:SUPABASE_SECRET_KEY = "..."`).
(The publishable key `sb_publishable_…` is public by design and is fine.)

## Next tasks, in order
1. Owner: confirm the secret key was rotated (above).
2. Step 17: on the owner's computer (only it has `private/`): `git checkout ccr-69539feb-1rs0ov` →
   `python harness/rls_test.py` against dev (reads `private/dev.env`) → all PASS incl. `probes_overdue_clock`.
3. Fresh verifier pass on step 17 with that output (`VERIFIER.md`); fix findings; mark step 17 `[x]`.
4. Owner's yes, then apply 0035 then 0036 to LIVE (`pharmacy-academic-advising`, ref `ifeztzhrvjvvlxzrzksq`), check
   (column `waiting_since`, triggers `threads_waiting` + `threads_status_guard`), then merge the branch into `master`
   (= production deploy). Order matters: migration first, web second.
5. Optional: TA for the 4 General Microbiology lab sessions X1–X4 (Third Year, Saturday) if still empty — admin → Duties.

Dev / live notes:
- Dev project `pharmacy-advising-dev` (ref `gqaydqzlemngsnamorup`) holds the TEST fixtures; never create test accounts
  on live. Every migration: dev first, rls_test, then live.
- Dev's migration history has names with no repo file (`0017b`, `0023b`, `0028b`) and its `nudge_tick` was older than
  the repo's; before a `create or replace`, compare the live/dev function body with the repo (md5 of `prosrc`).
- The owner often works from a phone / tablet: the Supabase MCP `apply_migration` confirmation then times out. Fallback:
  the owner pastes the file into SQL Editor — in a **SQL** tab, not a **Logs** tab (Logs runs ClickHouse and fails with
  "Expected: an object type after CREATE").

## How to run / check
```
npm --prefix web run dev                     # site at http://localhost:5173 (web/.env.local holds URL + publishable key)
python harness/rls_test.py                   # live permission probes with TEST accounts (private/test_accounts.json)
python harness/step_done.py <changed files>  # gate + evals + build + bundle scan + rls_test + lesson line
python harness/gate.py <files>               # per-file checks (secrets, PII, RLS on every table, data checks)
python harness/build_data.py                 # rebuild data/clean from sources/raw (never edit sources/raw)
python harness/import_supabase.py --dry-run  # import plan; real run needs SUPABASE_SECRET_KEY in the terminal
```
Migrations are applied in order 0001→0036 (live has up to 0034; dev up to 0036) (0011: staff/groups/group_advisors readable only by accounts with a profile; also turn OFF Supabase Auth → 'Allow new users to sign up'); each new change = a new numbered file, applied once, never edited after.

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
