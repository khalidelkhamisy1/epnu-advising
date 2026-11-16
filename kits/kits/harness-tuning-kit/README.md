# Harness Tuning Kit
Tunes the code around the model before anyone swaps the model: an environment snapshot in the first prompt, nudges
for verification spirals and oversized tool output, full traces, and cost per solved task. Additive, never a block.
1. Copy this folder into your project root (keep the name `harness-tuning-kit`).
2. Works on its own; best beside `harness-kit` (session brief, hooks, evals) and `cost-control-kit` (prices).
3. Open your CLI AI tool in the project and say: `Read harness-tuning-kit/START-HERE.md and follow it.`
4. Answer its questions. It changes nothing until you approve its design.
5. Needs Python 3.9+. Nothing is installed.

| File | What |
|---|---|
| `TUNING-RULES.md` | the method: 8 rules, each with its why, and the honest limit |
| `scripts/tuning.py` | env snapshot line + PostToolUse nudges (spiral, output cap) + trace rows; `--selftest` |
| `templates/settings-snippet.json` | the hook entry to merge into the settings file |
