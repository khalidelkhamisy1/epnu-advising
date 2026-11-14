# Security Audit Kit
Defensive security review of a codebase by an AI agent: guidance for focused questions, a full six-phase audit when
asked. Wraps the open-source `security-audit` skill (MIT). Plugs into `harness-kit`, `zero-trust-kit`, `cost-control-kit`.
1. Give your AI `START-HERE.md`.
2. Answer the interview (where the skill lives, target repo, output folder, sandbox, agent budget).
3. Approve the design: install place, scope file, the rules-file line, how findings feed your harness.
4. Let it build; check the validator tests (Linux / macOS, or a Linux layer on Windows).
5. Run one guidance-mode review first; ask for a full audit only when you want the report files.

| File | What |
|---|---|
| `AUDIT-RULES.md` | 14 rules with their reasons |
| `START-HERE.md` | install protocol for the AI |
| `skill/security-audit/` | the skill as published (guides, schema, two Node validators with tests), its license and source |
| `templates/audit-scope.md` | scope sheet for one audit run |
