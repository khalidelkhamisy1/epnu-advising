# START HERE - Cache Kit Install Protocol (for the AI)

You are making this project's AI sessions keep their prompt cache warm. Read `CACHE-RULES.md` now; read
`scripts/` and `templates/` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create no file, change no setting, before the Phase 3 yes.
- If the project has a harness (rules file, session-start hook, gates), plug into it; never replace a hook.
  Meters and prices: `cost-control-kit`. Hooks and gates: `harness-kit`.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Calls:** does the project call a model API itself, or only through an agent CLI, or both? (API callers get
   rules 1, 5, 6 applied to their request code; CLI-only projects get rules 2, 3, 4, 8.)
2. **Cache lifetime** on this plan or key, and the model's minimum cacheable length, if known.
3. **Session start:** the hook or script that briefs a new session -> `{{SESSION_START_SCRIPT}}`; does its event
   carry cache fields (expired flag, context tokens, write estimate)?
4. **Threshold:** context size worth a warning -> `{{COLD_CACHE_TOKENS}}` (default 50000).
5. **Handoff:** where a one-line handoff goes before clearing -> `{{HANDOFF_FILE}}`; the clear command -> `{{CLEAR_CMD}}`.
6. **Rules file:** the always-loaded rules file -> `{{RULES_FILE}}`.
7. **Own engine or response cache?** (rules 9-10; skip if no).

## Phase 2 - Design (in chat, compact)
- Table: rule 1-10 -> applies here? -> evidence (file, line) -> fine / fix.
- For API code: the request order you will set and where the cache marker goes.
- The cold-resume check: where it goes in `{{SESSION_START_SCRIPT}}`, or why it is skipped.
- The line for `{{RULES_FILE}}` (one line: no model switch, tool-server change or effort change mid-task).
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `scripts/prefix_diff.py` next to the project's other scripts; run `--selftest`, show the output.
- Add the cold-resume check from `templates/cold-resume-check.md` to `{{SESSION_START_SCRIPT}}` with the filled
  values; add a selftest line for a cold and a warm event.
- API code: reorder stable-first and place the marker, one call site at a time, after reading each file.
- Add the one line to `{{RULES_FILE}}`.

## Phase 4 - Prove
- API code: run the same request twice; show the usage counters (call 1 writes, call 2 reads). Both zero = under
  the minimum (rule 5); say so.
- CLI: show the brief's warning with a sample cold event, and a `prefix_diff.py` run on two real dumps.
Report what was measured; claim no saving you did not measure.
