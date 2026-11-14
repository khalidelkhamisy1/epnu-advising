# Second Brain Kit

A markdown wiki that an AI agent writes and a no-model script checks, so sessions stop starting cold.

1. Read `SECOND-BRAIN.md` (method, 18 rules, where it breaks).
2. Point the AI at `START-HERE.md`; it interviews you and designs before building anything.
3. It installs `scripts/wiki_lint.py` (or adds its checks to your existing gate) and runs `--selftest`.
4. It adds the hot cache, the ingest command and the two hooks from `templates/`.
5. It proves the linter by planting faults in a copy and showing them caught.

| File | Purpose |
|---|---|
| `SECOND-BRAIN.md` | the method |
| `START-HERE.md` | AI install protocol |
| `scripts/wiki_lint.py` | status / done / lint / index, stdlib only |
| `scripts/skill_overlap.py` | rival-skill pairs (same name or same job words), stdlib only |
| `templates/` | hot cache, ingest command, one-brain pointer block, hooks |
