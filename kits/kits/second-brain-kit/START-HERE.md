# START HERE - Second Brain Kit Install Protocol (for the AI)

You are giving this project a model-maintained wiki with a no-model checker. Read `SECOND-BRAIN.md` now; read
`scripts/` and `templates/` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create no file, change no setting, before the Phase 3 yes.
- If the project already has a harness (rules file, hooks, gate, source copies), plug into it: add checks to
  its gate, never a second hook chain. Hooks and gates: `harness-kit`. Quote checks: `agent-pipeline-kit`.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Folders:** sources folder -> `{{RAW_DIR}}`; wiki folder -> `{{WIKI_DIR}}`; manifest path -> `{{MANIFEST}}`
   (default `.wiki/manifest.json`, or reuse a hash the project already stamps on source copies).
2. **Rules file** always loaded by the agent -> `{{RULES_FILE}}`.
3. **Hub pages** exempt from frontmatter and orphan checks -> `{{HUB_PAGES}}` (default index, hot, log).
4. **Hot cache** path -> `{{HOT_FILE}}`; who refreshes it (end-of-day job, ingest command, by hand).
5. **Other repos** that should read this wiki -> list; the wiki's absolute path -> `{{WIKI_PATH}}`.
6. **Size today:** number of sources. Under ~50: say the dead-zone warning plainly.
7. **Edit cap** per ingested source -> `{{EDIT_CAP}}` (default 15). **Skill folders** the agent loads (project,
   user, installed plugins list) -> the arguments for `skill_overlap.py`.

## Phase 2 - Design (in chat, compact)
- Table: rule 1-18 -> applies here? -> what exists already (file, line) -> add / skip / already covered.
- Which checks join an existing gate and which run from `wiki_lint.py`.
- The deny rule for `{{RAW_DIR}}` and where it goes.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `scripts/wiki_lint.py`; set `WIKI_RAW`, `WIKI_DIR`, `WIKI_MANIFEST`; run `--selftest`, show the output.
  Or port only the missing checks into the existing gate, with one test case each.
- `templates/hot.md` -> `{{HOT_FILE}}`, filling `{{DATE}}`, `{{CURRENT_WORK}}`, `{{LAST_CHANGE}}`,
  `{{OPEN_QUESTION}}` from today's state; make the session-start hook print it.
- `templates/ingest-command.md` -> the agent's command folder (human-triggered only).
- `templates/hooks.md` -> post-edit lint + session-start brief, merged into existing settings.
- `templates/one-brain-block.md` -> each repo from question 5, filled with `{{WIKI_PATH}}`.
- One line in `{{RULES_FILE}}`: "Every hard claim ships with a quote line; the linter decides, not the model."
- `scripts/skill_overlap.py`: run `--selftest`, then on the skill folders from question 7; show the rival pairs
  and merge each only on the user's yes. Add it to the end-of-day or lint job.
- Edit cap: write `{{EDIT_CAP}}` into the ingest command; a pre-edit hook (or the gate) asks before any change that
  adds a permission allow rule (rule 17).

## Phase 4 - Prove
- Copy two pages to a scratch folder, plant a false quote, a broken link, a missing source, a TODO, and edit a raw
  file after ingest; show the linter output listing each. Show a clean run on the real wiki (or the real findings).
Report what ran; claim nothing not shown.
