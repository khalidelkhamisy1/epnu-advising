# Zero Trust Kit
Zero Trust for an AI-agent harness: no static secrets, untrusted content as data, a read-then-send taint, memory and
tool-server baselines, drift on the first line of each session. Plugs into `harness-kit` and `tool-access-kit`.
1. Give your AI `START-HERE.md`.
2. Answer the interview (sensitive folders, memory folder, tool-server list, brief script).
3. Approve the design: control review table, guard branches, hook trigger list.
4. Let it build; check both selftests and the failure library.
5. Run `baseline.py --accept` once; answer the stop line whenever it appears.

| File | What |
|---|---|
| `ZERO-TRUST-RULES.md` | 14 rules with their reasons |
| `START-HERE.md` | install protocol for the AI |
| `scripts/taint_guard.py`, `scripts/baseline.py` | guard helpers and baselines (stdlib, `--selftest`) |
| `templates/` | untrusted-data marker, control review table |
