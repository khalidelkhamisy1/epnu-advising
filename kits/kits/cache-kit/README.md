# Cache Kit

Keeps an AI agent's prompt cache warm: what each cache layer stores, what silently breaks it, and how to find
the exact character where two prompts stop sharing a prefix.

1. Copy this folder into your project root (keep the name `cache-kit`).
2. Works on its own; works best beside `cost-control-kit` (meters, prices) and `harness-kit` (session brief, hooks).
3. Open your CLI AI tool in the project and say: `Read cache-kit/START-HERE.md and follow it.`
4. Answer its questions. It changes nothing until you approve its design.
5. Needs Python 3.9+. Nothing is installed.

| File | What |
|---|---|
| `CACHE-RULES.md` | the method: four cache layers, 10 rules, each with its why |
| `scripts/prefix_diff.py` | two rendered prompts in, first divergence (char, line, context) out |
| `templates/cold-resume-check.md` | session-start check: warn before resuming a big session with a cold cache |
