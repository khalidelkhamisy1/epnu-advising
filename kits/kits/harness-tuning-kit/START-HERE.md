# START HERE - Harness Tuning Kit Install Protocol (for the AI)

You are tuning this project's AI harness: an environment snapshot in the session brief, two nudges (verification
spiral, oversized tool output), full traces, and cost per solved task. Read `TUNING-RULES.md` now; read `scripts/`
and `templates/` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create no file, change no setting, before the Phase 3 yes.
- Plug into the existing harness: add a hook entry, never replace one. Session brief and hooks: `harness-kit`.
  Meters and prices: `cost-control-kit`. Loop caps: `agent-loop-kit`.
- Additive only (rule 3): this kit adds information and nudges; it changes no prompt and no gate.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Session brief:** the script the session-start hook runs -> `{{SESSION_START_SCRIPT}}` (none: offer
   `harness-kit`, or print `tuning.py --env` from the hook directly).
2. **Tools the work needs:** which versions belong in the snapshot -> `{{ENV_TOOLS}}` (comma list).
3. **State folder** (git-ignored) for hook state and traces -> `{{STATE_DIR}}`.
4. **Caps:** spiral repeat count -> `{{SPIRAL_CAP}}` (default 3); output bytes -> `{{OUTPUT_CAP_BYTES}}` (default 30000).
5. **Settings file** that holds the hooks -> `{{SETTINGS_FILE}}`; the folder of harness scripts -> `{{SCRIPTS_DIR}}`;
   the tool's edit and shell tool names.
6. **Cost:** a log-pricing script or cost meter already in place? Where closed tasks are recorded (one file per
   closed task, a log line, a ticket list) -> `{{CLOSED_TASKS}}`.
7. **Evals:** is there a failure library? Which cases pass on every setup (rule 7)?

## Phase 2 - Design (in chat, compact)
- Table: rule 1-8 -> applies here? -> evidence (file, line) -> already done / add / skip with reason.
- The snapshot line as it will print (run nothing yet; list the tools).
- The hook entry for `{{SETTINGS_FILE}}` from `templates/settings-snippet.json`, matcher filled.
- Cost per solved task: the formula and where `{{CLOSED_TASKS}}` is counted.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `scripts/tuning.py` next to the project's other harness scripts; fill the four TEMPLATE values;
  run `--selftest`, show the output.
- `{{SESSION_START_SCRIPT}}`: append one line, the output of `env_line()`; add its selftest assertion.
- `{{SETTINGS_FILE}}`: add the PostToolUse entry (ask the user first: it is a settings change).
- Cost: add "total / closed tasks in the period" to the existing cost report; if there is none, say so.
- Evals: one case that runs `tuning.py --selftest`.

## Phase 4 - Prove
- Show the brief's snapshot line from a real session start.
- Run one identical check command `{{SPIRAL_CAP}}` times with no edit: show the nudge and the trace row.
- Show the cost-per-solved-task line on real logs, or say why it cannot be computed yet.
Report what was measured; claim no saving you did not measure (rule: "found on this suite").
