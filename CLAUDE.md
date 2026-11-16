# Academic Advising Portal (Faculty of Pharmacy, EPNU) — AI Operating Rules

> **RULE 0 — BUDGET:** Free tiers only (Supabase Free, Vercel Hobby). Never enable a paid plan, add-on or
> paid API. Prefer reading one file over searching the tree; no sub-agent when a direct read answers it.

> **RULE 1 — AGENTS:** Agents are allowed. Name the agent and why before spawning it. Approved roles:
> `Backend Architect` (schema, RLS), `Code Reviewer` (verifier pass, `VERIFIER.md`). Any other role: ask first.

## Session start (every new session, before any work)
- `harness/session_start.py` injects a brief (current step, gate state, sources, git changes).
- First reply opens with `Picked: <agent or inline> (<why>)`, then 2–3 lines summarizing the brief.
- No brief in context? Run `python harness/session_start.py --plain` first.

## Rules
- Do what the current step in `STEPS.md` asks; nothing more. Check its non-goals before editing.
- Never edit `sources/raw/` (originals). Regenerate `sources/md/` with `python harness/ingest.py`.
- Student names come from the Excel sheet only; the groups PDF gives ID → group (its Arabic names are broken).
- TA duties come from the per-TA reports and must agree with the summary tables (`harness/build_data.py` checks).
- TA names in different spellings map through `data/aliases.json`; an unmapped name stops the import.
- National ID and phone: never in chat, logs, web code, migrations or commits. Only admin pages read them.
  Exception (owner, 2026-11-13): a staff member's own WhatsApp number (`staff_contacts`, 0022), entered by them
  and shown to all students as a wa.me link. Student numbers never leave admin pages.
- Every new table gets RLS in the same migration; `harness/rls_test.py` must pass after any schema change.
- Fix flagged lines locally; never regenerate a whole file to fix one finding.
- Before saying "done": `python harness/step_done.py <changed files>` and show its output.
- After 3 gate failures on one file (or same findings twice): stop, show findings, wait.
- Approval lane and closed lane: see `PERMISSIONS.md` (enforced by `harness/guard.py`).

## Map (read only what the current step needs)
- `STEPS.md` — plan; the first unchecked box is the current task
- `memory/INDEX.md` — decisions; one fact per file · `LESSONS.md` — lesson ladder
- `sources/raw/` originals (read-only, sensitive) · `sources/md/` anchored copies (sensitive)
- `data/clean/` generated data with PII (sensitive, never committed) · `private/` TA passwords (sensitive)
- `harness/` gate, hook, guard, ingest, build_data, rls_test, evals, session_start
- `supabase/migrations/` schema + RLS · `web/` the site (React + Vite + Supabase JS, AR/EN)

## Gates
- Gated paths: `web/src/**`, `supabase/migrations/*.sql`, `data/clean/*.json`, `*.md` at root
- Checks: secrets, PII in code (national-ID pattern, `national_id`/`phone` outside admin), RLS on every table,
  no open policies on student data, group counts/uniqueness/cohort prefix, TA duty cross-checks, placeholders
- Wiring: `.claude/settings.json` — PreToolUse `guard.py`, PostToolUse `hook.py` + `edit_loop.py`, PostToolUse(+Failure) `command_loop.py` on shell commands, PostToolUse `tuning.py` (spiral/output nudges),
  Stop `usage.py` (tokens per step), SessionStart brief
