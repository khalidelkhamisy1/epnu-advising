# Lessons

## Ladder
- **observation** - seen once. Keep it here; change nothing.
- **pattern** - seen twice in different tasks. Look for the root cause.
- **candidate** - a proposed upgrade: the smallest reusable change, plus the eval case that proves it. Waits for the user.
- **confirmed** - the user approved; enforced by a named check, and the failure is an eval case.

Promote only what changes future behaviour. Task-specific corrections stay with the task.

## Upgrade review (after a failed run or a user correction)
1. Do not repair the output yet. Classify the root cause: missing instruction | missing context |
   weak skill or procedure | missing check | bad tool contract | permission | insufficient evidence | ambiguous task.
2. Find the lesson below: new = observation; seen before = climb one rung.
3. At candidate: propose the change (file, exact lines) and the eval case. Change nothing yet.
4. After the user's yes: apply it, add the case to `harness/evals/`, run `harness/evals.py`, mark it confirmed.

## Lessons

| Lesson | Rung | Seen (date, task) | Enforced by |
|---|---|---|---|
| Text extraction of merged-cell PDF tables misattributes rows (coordinators looked mismatched; the rendered page showed they match) | observation | 2026-11-11, design | build_data cross-check of per-TA reports vs summary tables |
| Groups PDF Arabic names extract broken (split letters, shifted rows); take names from the Excel sheet | observation | 2026-11-11, design | build_data takes names from Excel; gate check on names |
| Groups PDF text carries bidi control marks; strip U+202A–U+202E before regex | observation | 2026-11-11, design | build_data `clean()` |
| Schedule PDF cells vary (no title, title split over rows, letterless "[Group 8]", "XA: Off Semester"); survey all variants before editing the parser | observation | 2026-11-11, step 2 (edit-loop warning fired at 5 edits) | build_data raises on an incomplete session |
| Report bullets from two sections mixed; wrapped bullet lines cut a course name | observation | 2026-11-11, step 2 | gate KPI-vs-list check; eval E006 |
| A row-level "for update" policy without column grants lets a user rewrite every column (student reopened a closed thread, faked dates) | observation | 2026-11-11, step 3 verifier REJECT | `0004` column grants; rls_test probes |
| In Postgres a column REVOKE does not narrow a table-level GRANT: revoke the table grant, then grant columns | observation | 2026-11-11, step 3 | migration 0004 |
| Regex edits through shell heredoc strings turned `\b` into a backspace character | pattern | 2026-11-11, harness build; 2026-11-16, trace wiring (a Python replace string held `\b`; caught by the count assert, nothing written) | use the Edit tool for regex text; anchor scripted replacements on a non-regex line |

## Log
lesson | 2026-11-11 | step 1 | heredoc regex edit corrupted `\b`; use Edit tool for regex text
lesson | 2026-11-11 | step 2 | survey every layout variant of a PDF table before writing parser fixes (edit-loop warning fired)
lesson | 2026-11-11 | step 3 | Supabase advisor flagged API-callable security-definer helpers; keep RLS helpers in a non-exposed schema (app_private)
lesson | 2026-11-11 | step 3 | verifier found all-column update via RLS; restrict updatable columns with column grants, test with 2 students per group
lesson | 2026-11-11 | step 3 | INSERT needs column grants too (forged status/timestamps); lock both insert and update columns
lesson | 2026-11-11 | step 5 | newer Chromium scrollIntoView returns a Promise; expression-body useEffect crashed React - always use braces in effects
lesson | 2026-11-11 | step 5 | verifier: async UI state needs explicit loading/missing/error states and newest-request-wins counters; multi-row writes go through one SQL function
lesson | 2026-11-11 | step 6 | none new; counts other users must not see (slot bookings) come from a scoped security-definer function, not a wider RLS policy
lesson | 2026-11-11 | step 7 | test fixtures must cover every field a function reads (missing national ID on the 3rd test student failed the reset probe)
lesson | 2026-11-11 | step 7 | owner pasted a secret key in chat; tell owners up front to set keys only in the terminal, and to rotate any key that reached a chat
lesson | 2026-11-12 | step 4 | openpyxl ws.append on a new sheet starts at row 2 (empty row 1); a live check reading 'first row' of a table breaks for the admin, who can read all rows - filter by own user id
lesson | 2026-11-12 | step 7 | probes that flip shared TEST state must restore it in finally; deleting auth sessions does not revoke issued JWTs (up to 1 h)
lesson | 2026-11-12 | pre-launch | before deleting fixtures, check FKs without cascade (messages.sender, notes.author) for test-user rows inside real data; there were none
lesson | 2026-11-12 | step 8 | PowerShell blocks npx.ps1 on this machine; use npx.cmd instead of changing the execution policy
lesson | 2026-11-12 | post-launch review | a policy 'auth.uid() is not null' trusts anyone who can sign up; tie read policies to a profile row. Removing fixtures must also make the probe runner fail loudly (BLOCKED), not obscurely
lesson | 2026-11-12 | post-launch | keep a free dev project for permission probes; apply each migration to dev, run rls_test, then live
lesson | 2026-11-12 | stress test | load from one machine must reuse connections (keep-alive) or the client, not the server, is measured; Supabase /auth/v1/token is limited per IP (~30 burst) so one campus NAT throttles mass first logins - show a 429-specific message
- 2026-11-12: an acceptance line naming two actors (other student / other advisor) needs a probe for EACH; the verifier rejected step 9 for the missing advisor half. Reuse existing accounts across groups instead of adding fixtures.
lesson | 2026-11-13 | step 11 | Supabase sign-up rejects the internal .local login domain, so a no-profile probe account must be made with create_login + profile delete on dev; before the first commit, scan every untracked file for ID/phone/key/test-password patterns and review each hit
lesson | 2026-11-13 | step 12 | when the owner runs SQL by hand, give the project-specific SQL editor URL (/dashboard/project/<ref>/sql/new) and confirm with a schema probe; the first two manual runs landed on the live project
lesson | 2026-11-14 | step 19 | when a request type changes shape (excuse 0023, clash 0024), give it its own start_* function and close the old start_course_request path in the same migration, and move the older rls probes to the new function before running the suite
lesson | 2026-11-15 | step 17 merge | a branch from an online session can carry migrations applied to dev only; since Vercel deploys every push to master, apply them to live first, then push the merge
lesson | 2026-11-16 | 0037 | a trigger that recomputes state after a delete must never move it "forward" (open -> answered): only the event itself (a real reply) may do that; test the reopen-then-delete path, not only delete-the-last-reply
lesson | 2026-11-16 | step 18 | a new read-only role is safest when it matches no existing policy (every policy names student/advisor/admin) and gets each read through a function that checks the role; when the owner pastes SQL from a phone, the SQL Editor tab must be type SQL, not Logs (ClickHouse rejects CREATE)
lesson | 2026-11-16 | harness | harness-kit rule 19 (same failure twice: stop) was text only; an agent can rerun a failing command many times, so command_loop.py now warns on the same error twice or 3 fails in a row (hook events PostToolUse + PostToolUseFailure)
lesson | 2026-11-16 | harness | installed harness-tuning-kit: env snapshot in the brief, spiral + output-size nudges, traces in git-ignored .harness-state/; commands kept only as hashes and long digit runs masked so no ID/phone reaches a trace
lesson | 2026-11-16 | harness | traces: guard deny/ask, gate fail/stop, loop warnings and hook crashes now write masked rows (reason only, never the command); eval runs write to a temp state dir; evals E008-E010 cover the loop hooks and the trace
lesson | 2026-11-16 | harness | usage per step: Stop hook sums transcript usage per message id (a message spans several lines) and adds only the spend since the last Stop to the current step; numbers only in .harness-state/usage.json; eval E011
lesson | 2026-11-17 | step 18 | a bulk push from SQL must batch the ids and wait long enough: the push function sends one device at a time, so 200 students (336 devices) in one 10 s pg_net call timed out with delivery unknown; 0044 sends 40 students per call with a 60 s wait
lesson | 2026-11-19 | step 18 | tie report results to the selected date range so a late response cannot be displayed or printed under newer dates; keep shared helpers out of route modules to preserve code splitting
lesson | 2026-11-19 | step 19 | check the student's group for absence decisions since a course coordinator can see a routed conversation without being its student's group advisor
lesson | 2026-11-20 | step 19 | work left half-done by another tool: read STEPS.md, the uncommitted diff and the dev/live schema before continuing; 0045 was on dev only, so live had to come before the web push
lesson | 2026-11-20 | step 21 | before replacing a trigger function, grep every migration for its newest definition: 0047 first copied untouch_thread from 0035 and silently undid 0037; rls_test caught it. Also check a test account's groups before calling it unrelated (advisor_a2 shares student_a's group)
