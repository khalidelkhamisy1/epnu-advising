# Vault Rules Kit

Writes the rules file an AI reads every session in a markdown notes vault: who you are, where notes go, how they are
written, what must never happen, how answers look, and what matters this week. Then it tests the file before trusting it.

1. Copy this folder into your vault root (keep the name `vault-rules-kit`). Back the vault up first (git or a copy).
2. Works on its own; with `harness-kit` the rules plug into its rules file and gates instead of a second file.
3. Open your AI tool in the vault and say: `Read vault-rules-kit/START-HERE.md and follow it.`
4. It interviews you, shows a design, and builds nothing until you approve.
5. Needs Python 3.9+ for the lint script. Nothing is installed.

| File | For |
|---|---|
| `START-HERE.md` | the AI: install protocol |
| `VAULT-RULES.md` | everyone: 16 rules with *Why:* (sections, folders, note rules, safety, answers, size, tests, upkeep) |
| `templates/CLAUDE.md` | the root rules file, about 50 lines |
| `templates/profiles.md` | add-ons for writer, founder, student, researcher vaults |
| `templates/folder-CLAUDE.md` | folder-level rules (private journal, one project) |
| `templates/tests-and-prompts.md` | five install tests and five short daily prompts |
| `scripts/vault_lint.py` | read-only check: unapproved tags, broken links, stale inbox, rules file size |
