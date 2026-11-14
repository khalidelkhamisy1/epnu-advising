# START HERE - Security Audit Kit Install Protocol (for the AI)

You are adding a defensive security-audit capability to a project whose agent works behind a guard hook. Read
`AUDIT-RULES.md` now; read `skill/security-audit/SKILL.md` in Phase 2 and `templates/audit-scope.md` in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create no file, change no setting, before the Phase 3 yes.
- Plug into the existing harness; never replace a hook. Failure library and guard: `harness-kit`. Secrets, untrusted
  content and the control review: `zero-trust-kit`. Spawn budget: `cost-control-kit`.
- Copy the skill as published; do not edit its files. Project choices live in the scope sheet and the rules file.
- Installing a runtime or a Linux layer asks the user first, naming what and how big.
- Never run a full audit during install. The pilot in Phase 4 is guidance mode only.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Skill home:** user-level (every project) or this project only -> `{{SKILL_HOME}}`. Recommend user-level when the
   user has several repositories.
2. **Runtime:** is Node 18+ installed? The validators also need no-follow file protection: Linux or macOS, or a Linux
   layer on Windows. If none is present, say the validators will not run and the report must say so (rule 11).
3. **Target:** the repository to audit first -> `{{TARGET_REPO}}`, a short name -> `{{TARGET_NAME}}`.
4. **Output:** a folder outside the repository for run files -> `{{OUTPUT_DIR}}` (recommend a sibling folder per repo).
5. **Sandbox:** what can run target code with no network and a read-only target (container, VM, OS sandbox)
   -> `{{SANDBOX}}`. "None" is a valid answer: execution is then off and facts become `needs_validation`.
6. **Never touch:** live sites, production databases, real accounts, paid services -> `{{OUT_OF_SCOPE}}`.
7. **Known boundaries:** who uses the system, what data is sensitive, what is public -> `{{KNOWN_BOUNDARIES}}`.
8. **Budget:** most agents (or spend) one full audit may use -> `{{AGENT_BUDGET}}`.
9. **Owner and cadence:** who triages findings -> `{{FINDINGS_OWNER}}`; when to audit again -> `{{AUDIT_CADENCE}}`.
10. **Rules file:** the always-loaded rules file -> `{{RULES_FILE}}`.

Ask all open questions in one batch. Stop for the answers.

## Phase 2 - Design (in chat, compact)
- Where the skill folder goes (`{{SKILL_HOME}}/security-audit`) and whether the validators can run there.
- The filled scope sheet, as it will be saved next to `{{OUTPUT_DIR}}`.
- The one line for `{{RULES_FILE}}`: "Security questions use the security-audit skill in guidance mode; a full audit
  only on an explicit ask, scope in <scope file>, output outside the repo."
- How results come back: one failure-library case per fixed finding (`harness-kit`), control-review updates for
  findings about the agent's own setup (`zero-trust-kit`), the budget stop (`cost-control-kit`).
- A method-vs-domain table: what came from the skill as published, what was filled from this project.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `skill/security-audit/` to `{{SKILL_HOME}}/security-audit` unchanged, with its `LICENSE` and `SOURCE.md`.
- Validators: from the skill folder run `node --test validate-findings.test.cjs validate-coverage-ledger.test.cjs`
  and show the pass / fail / skipped counts. On native Windows the file-protection tests fail by design; say so and
  name the fix (a Linux layer) instead of calling the install done.
- Save `templates/audit-scope.md` filled with the Phase 1 answers next to `{{OUTPUT_DIR}}`; no placeholder left.
- Add the line to `{{RULES_FILE}}`.
- Failure library: one case that a full audit is not started from a plain security question (rule 1). Stop.

## Phase 4 - Prove
- Run one guidance-mode review on a small, real part of `{{TARGET_REPO}}` the user picks (for example, sign-in or
  one permission rule). Show the answer: each lead with principal, resource, outcome and verdict (rules 3-5).
- Confirm nothing was written into the repository and no target code ran outside `{{SANDBOX}}`.
- Hand the user the next step: when to run the first full audit and with what budget. Stop.
