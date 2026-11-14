# START HERE - Tool Access Kit Install Protocol (for the AI)

You are putting every tool this project's agent can reach into a lane, enforced outside the model. Read `TOOL-RULES.md`
now; read `scripts/` and `templates/` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create no file, change no setting, before the Phase 3 yes.
- If the project has a harness (guard, hooks, permission settings), plug into it; never replace a hook.
  Guard and lanes: `harness-kit`. Spawn and model rules: `cost-control-kit`.
- A change that widens a permission asks the user, every time.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Tools:** list every tool and tool server the agent can reach, from the settings files, every scope -> `{{TOOL_LIST}}`.
2. **High tier:** which actions always wait for a yes -> `{{HIGH_TIER_ACTIONS}}`. Recommend: send, publish and share,
   delete, schedule.
3. **Closed:** any action a person must always do by hand?
4. **Log:** where approval requests are logged -> `{{APPROVAL_LOG}}`.
5. **Demotion:** how many clean approvals before an action may move down a lane -> `{{DEMOTE_AFTER}}` (default 30, a
   rule of thumb). Never for the high tier.
6. **Rules file:** the always-loaded rules file -> `{{RULES_FILE}}`.

## Phase 2 - Design (in chat, compact)
- `{{TOOL_LIST}}` as the register, each row with its lane.
- Rule 4 finding: tools the guard's trigger does not cover (run the check read-only).
- Rule 5 finding: blanket allows and second routes (shell, fetch, spawn, browser), with what each one bypasses.
- Rule 7 finding: workflows with all three legs.
- The lanes file you will write, and the one line for `{{RULES_FILE}}`.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `scripts/lane_check.py` next to the guard; run `--selftest`, show the output.
- Fill `templates/tool-register.md` and `templates/tool_lanes.json`; save them beside the guard.
- Make the guard read the lanes file: on a match return the lane's decision; log asks to `{{APPROVAL_LOG}}`.
- Widen the hook trigger so it fires on every tool in the register.
- Remove each blanket allow the user approved removing.
- Add one failure-library case per closed gap, and the coverage check, so the gap cannot come back.
- Add the line to `{{RULES_FILE}}`.

## Phase 4 - Prove
- `lane_check.py --coverage <settings> <tool> ...` on the register's tools: all covered.
- Feed the guard one sample event per lane; show the decisions (no real send, no real delete).
Report what was tested and what cannot be seen (a pre-call hook logs the ask, not the answer).
