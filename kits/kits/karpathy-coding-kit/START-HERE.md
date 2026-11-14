# START HERE - Karpathy Coding Kit Install Protocol (for the AI)

You are installing four coding habits and one diff check into this project. Read `CODING-RULES.md` now; read
`templates/` and `scripts/` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create or change nothing before the Phase 3 yes.
- If the project has a harness (rules file, review agent, gate), plug into it: one pointer line in the rules file,
  the checks in the existing review agent, the script next to the other check scripts. Never add a second rules file.
  Loops that end on a check: `agent-loop-kit`. Gates and retry caps: `harness-kit`.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Rules file:** the always-loaded rules file -> `{{RULES_FILE}}`.
2. **Skills:** the folder the AI tool loads skills from -> `{{SKILLS_DIR}}` (none: skip the skill).
3. **Review seat:** the agent or prompt that reviews a finished change -> `{{REVIEW_AGENT}}` (none: the rules file).
4. **Plan:** where a task names the files it may change -> `{{PLAN_SOURCE}}` (a plan file, a ticket, or the chat).
5. **Scripts:** where check scripts live -> `{{SCRIPTS_DIR}}`.

## Phase 2 - Design (in chat, compact)
- Which of the 11 rules the project already has (quote the line) -> skip; the rest -> install.
- One pointer line for `{{RULES_FILE}}`; two review questions for `{{REVIEW_AGENT}}`
  ("does every changed line trace to the request?", "was anything added that was not asked?").
- How `diff_scope.py --allow` gets its paths from `{{PLAN_SOURCE}}`.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `templates/SKILL.md` to `{{SKILLS_DIR}}/karpathy-guidelines/SKILL.md`.
- Add the two review questions to `{{REVIEW_AGENT}}` (read it first) and the pointer line to `{{RULES_FILE}}`.
- Copy `scripts/diff_scope.py` to `{{SCRIPTS_DIR}}`; run `python {{SCRIPTS_DIR}}/diff_scope.py --selftest`, show output.

## Phase 4 - Prove (one real change)
Make one small requested change, then `python {{SCRIPTS_DIR}}/diff_scope.py --allow <files from the plan>` and
show the output. Report the result as measured.
