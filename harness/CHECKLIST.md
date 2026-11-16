# Harness Checklist

Run before giving an agent more autonomy, on a model change, and monthly (prune cadence approved 2026-11-11).

| # | Question | Principle | Evidence (2026-11-11) |
|---|---|---|---|
| 1 | Is "done" defined before a step starts? | 8 | yes - every step in `STEPS.md` has deliverable, non-goals, acceptance |
| 2 | Short rules file = map? | 2 | yes - `CLAUDE.md` 45 lines, points to files |
| 3 | One purpose per script, clear failure message? | 4 | yes - `harness/*.py` each prints `file:line: check: message` or a decision reason |
| 4 | Decisions stored in files? | 3 | yes - `memory/` (7 decisions), `LESSONS.md` |
| 5 | Completion needs evidence? | 4, 5 | yes - `step_done.py` prints PASS/FAIL per part |
| 6 | Checking done by someone other than the builder? | 7 | yes - gate scripts + `VERIFIER.md` run by the Code Reviewer agent |
| 7 | Risky actions blocked by a guard, not a sentence? | 18 | partly - `guard.py` denies closed-lane actions; approval lane relies on `ask`, which bypass-permissions mode skips |
| 8 | Retry cap, edit-loop warning, command-loop stop, budget? | 1, 6, 19, 20 | yes - `hook.py` cap 3, `edit_loop.py` 5, `command_loop.py` (same error twice or 3 in a row), `tuning.py` spiral (same command 3x, no edit) - both added 2026-11-16, RULE 0 |
| 9 | Resume after a fresh session? | 13 | yes - `session_start.py` brief + `STEPS.md` + `memory/` |
| 10 | Each real failure leaves a check and an eval? | 14, 15 | yes - `harness/evals/E001-E010` (E008-E010 cover the loop hooks and traces), `LESSONS.md`; guard/gate/loop decisions and hook crashes are traced in `.harness-state/tuning.jsonl` (2026-11-16) |

## Prune
For each rule in the rules file and each gate check: which incident is it for, and did it fire since the last audit?
- No incident named: find it or delete the rule.
- Never fired across a month and the model changed: propose deletion to the user (an eval still covers it).
