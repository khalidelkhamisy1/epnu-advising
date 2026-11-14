# START HERE - Zero Trust Kit Install Protocol (for the AI)

You are adding Zero Trust controls to a project whose agent works behind a guard hook. Read `ZERO-TRUST-RULES.md` now;
read `templates/control-review.md` in Phase 2, `scripts/` and `templates/untrusted-marker.md` in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create no file, change no setting, before the Phase 3 yes.
- Plug into the existing harness; never replace a hook. Guard and failure library: `harness-kit`. Tool lanes and the
  three-part data-theft check: `tool-access-kit` (rules 4, 7, 12). Spawn and model rules: `cost-control-kit`.
- Never print, copy or commit a real secret you find; name the file and line, and tell the user to revoke it.
- A settings change that widens a permission or turns on a sandbox asks the user, every time.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Secrets now:** search settings files (every scope), config and history for key-shaped strings; report file and line only.
2. **Sensitive data:** which folders hold data that must not leave (pay, health, customer records, internal reports)
   -> `{{SENSITIVE_PATHS}}`. Recommend the smallest set; a broad set makes the taint fire on daily work (rule 12).
3. **Taint window:** hours a sensitive read keeps outward actions asking -> `{{TAINT_HOURS}}` (recommend 24).
4. **Memory:** the always-loaded memory folder that version control does not track -> `{{MEMORY_DIR}}`.
5. **Tool servers:** the file that lists them -> `{{MCP_CONFIG}}`.
6. **Source copies:** where converted outside sources are stored -> `{{SOURCE_COPIES_DIR}}`.
7. **Brief and log:** the session-start brief script -> `{{SESSION_BRIEF}}`; the agent/spawn log -> `{{AGENT_LOG}}`.
8. **Rules file:** the always-loaded rules file -> `{{RULES_FILE}}`.
9. **Sandbox:** can the platform run the agent's sandbox? If not, say so; it stays a known gap in the control review.

Ask all open questions in one batch. Stop for the answers.

## Phase 2 - Design (in chat, compact)
- Secrets found (file:line, never the value) and what the user must revoke.
- The control review table (`templates/control-review.md`) filled for the existing harness: each rule's verdict.
- Where each new piece plugs in: secret and taint checks into the guard's file-write, read, search and shell branches;
  the marker into the source converter; the baseline check into `{{SESSION_BRIEF}}`.
- The hook trigger list after the change (rule 7) and one failure-library case per new branch.
- The one line for `{{RULES_FILE}}`.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `scripts/taint_guard.py` and `scripts/baseline.py` next to the guard; fill their TEMPLATE constants; run both
  `--selftest`, show the output.
- Guard: deny a file write whose text `secret_hit()`; ask on a shell command that holds one; deny file-tool edits to
  `taint.json`, `memory_hashes.json`, `mcp_bom.json`; call `mark()` on file reads and searches (path and pattern) and
  `mark_shell()` on shell commands; hold `ask()` / `shell_ask()` and return them only after every deny check (rule 13).
- Hook trigger: add every tool the new branches read (file read, search, glob); add a coverage case that fails if one drops out.
- Source converter: write the markers from `templates/untrusted-marker.md` into every copy in `{{SOURCE_COPIES_DIR}}`;
  add the reading-agent line to the agent prompts.
- `{{SESSION_BRIEF}}`: put `baseline.check()` lines first, as one stop line. If the harness has no reader for
  `{{AGENT_LOG}}`, write a small one that lists yesterday's agents run outside a plan or reviewers run before the last
  edit (rule 10), and add its lines to the same stop line.
- Failure library: one case per branch (secret in a file, secret in a command, sensitive read marks, network after a
  read asks, network without a read unchanged, baseline file denied).
- Guard shell branch: hold `secret_ask()` with the other asks.
- Add the line to `{{RULES_FILE}}`. The user runs `baseline.py --accept` for the first baseline. Stop.

## Phase 4 - Prove
- Show: both selftests, the failure library passing, one real session brief with the stop line, and a dry run where a
  sensitive read followed by a network command asks with the path named.
- Re-fill the control review with the new verdicts and hand it to the user to pick the next upgrades. Stop.
