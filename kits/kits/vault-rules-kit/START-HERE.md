# START HERE - Vault Rules Kit Install Protocol (for the AI)

You are writing the always-loaded rules file for this notes vault. Read `VAULT-RULES.md` now; read `templates/` and
`scripts/` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each one ends by stopping and waiting for the user.
- Talk to the user in their language, batch the open questions, and give your recommendation first.
- Phases 1-2 are read-only: list folders and sample notes, but create, move or change nothing before the Phase 3 yes.
- Describe the vault as it is. Never propose a new folder structure unless the user asks for one.
- If a rules file already exists (or `harness-kit` is installed), merge into it. Never add a second root rules file.
- Before Phase 3, confirm a backup exists (git commit or a copy). No backup, no build.

## Phase 1 - Interview (read the vault first; skip what it already answers, and say so)
1. **Who:** name and role -> `{{OWNER}}`, `{{ROLE}}`; what the vault is for -> `{{PURPOSE}}`.
2. **Profile:** writer, founder, student, researcher, or none -> `{{PROFILE}}` (adds the matching block from `templates/profiles.md`).
3. **Folders:** the top-level folders, exact names, with one line each on what goes in and what stays out -> `{{FOLDERS}}`.
   Ask for the default landing folder -> `{{INBOX}}`, the archive folder -> `{{ARCHIVE}}`, the journal folder ->
   `{{JOURNAL}}` (or none), the read-only folders -> `{{READ_ONLY}}`, the holding folder for unsure notes -> `{{HOLDING}}`.
4. **Notes:** filename pattern, from real files -> `{{FILENAME_RULE}}`; the summary line or header the user wants -> `{{NOTE_HEAD}}`.
5. **Tags:** the closed list -> `{{TAG_LIST}}` (propose one from the tags already in use; run `vault_lint.py --tags-in-use`),
   plus the unsure tag -> `{{UNSURE_TAG}}`.
6. **Safety:** the bulk-change limit -> `{{BULK_LIMIT}}` (default 10).
7. **Focus:** three current priorities -> `{{FOCUS}}`.

## Phase 2 - Design (in chat, compact)
- The filled `templates/CLAUDE.md` as a draft, with its line count (target 50-100, VAULT-RULES 14).
- Which folder-level rules files to add (`templates/folder-CLAUDE.md`), and for which folders.
- Tags in use that are outside `{{TAG_LIST}}`: list them with a suggested mapping. Change nothing yet.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Write the root rules file (or merge the approved sections into the existing one; read it first).
- Write the approved folder-level files.
- Copy `scripts/vault_lint.py` next to the vault's other scripts (or keep it in this folder). Run
  `python vault_lint.py --selftest` and show the output, then run
  `python vault_lint.py <vault> --tags "{{TAG_LIST}}" --inbox "{{INBOX}}" --rules <rules file>` and show the findings.
  Fix nothing that the findings list without the user's yes (VAULT-RULES 9).

## Phase 4 - Prove (the five tests)
Run the five tests in `templates/tests-and-prompts.md`, one at a time, and report each result as pass or fail
with what happened. A failed test means a fix to the rules file, then a re-run of that test. Finish by giving the
user the five daily prompts and the weekly and monthly upkeep (VAULT-RULES 16).
