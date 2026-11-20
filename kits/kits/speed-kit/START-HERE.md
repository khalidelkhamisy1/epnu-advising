# START HERE - Speed Kit Install Protocol (for the AI)

You are adding speed habits to this project: a tier profile, an advisory static check, and an audit. Read
`SPEED-RULES.md` now; read `skill/` and `scripts/` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create no file, change no setting, before the Phase 3 yes.
- Plug into the existing harness: the check becomes an advisory line in its step-done or gate command and an eval
  case; never a blocking check on old files. Gates and evals: `harness-kit`. Budget: `cost-control-kit`.
- Any database command in this protocol is read-only (row counts, the performance advisor). Never write.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Stack and schema:** the migrations glob -> `{{MIGRATIONS}}`; folders with client data code -> `{{CLIENT_DIRS}}`.
2. **Real size:** row counts of the biggest tables (read-only query, if the user allows) and the user's answers to
   SPEED-RULES 1 (users, biggest table, freshness, images, budget) -> `{{TIER}}`.
3. **Rules file** that holds the profile -> `{{RULES_FILE}}`; the harness command that ends a step -> `{{DONE_COMMAND}}`.

## Phase 2 - Design (in chat, compact)
- The profile block for `{{RULES_FILE}}` (tier `{{TIER}}`, the answers, "use speed-kit on DB, lists, data fetching,
  images, loading states").
- Where `speed_check.py` lands and how `{{DONE_COMMAND}}` prints its findings for changed files (advisory).
- Install `skill/SKILL.md` as an agent skill, or keep it as a read-on-demand file; ask.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `scripts/speed_check.py` next to the harness scripts; set `MIGRATIONS = {{MIGRATIONS}}` and
  `CLIENT_DIRS = {{CLIENT_DIRS}}`; run `--selftest`, show the output.
- Add the profile to `{{RULES_FILE}}` and the advisory line to `{{DONE_COMMAND}}`; add one eval case with a bad
  migration and a bad query as its input.

## Phase 4 - Prove (an audit, read-only)
- Run `speed_check.py` on the project and the database's performance advisor; check each finding in the code and
  mark false positives. Report per `skill/SKILL.md` Audit mode: results table, top problems first, fix order.
Report what was measured; fix nothing until the user picks an item.
