# Tool Access Kit

Gives every tool an AI agent can reach a lane: free, approval or closed. Finds the routes your guard does not see,
closes them, and keeps a trail of what was asked.

1. Copy this folder into your project root (keep the name `tool-access-kit`).
2. Works on its own; works best beside `harness-kit` (guard, permission lanes, evals).
3. Open your CLI AI tool in the project and say: `Read tool-access-kit/START-HERE.md and follow it.`
4. Answer its questions. It changes nothing until you approve its design.
5. Needs Python 3.9+. Nothing is installed.

| File | What |
|---|---|
| `TOOL-RULES.md` | the method: 12 rules, each with its why |
| `scripts/lane_check.py` | classify a tool against the lanes file; test that the hook trigger covers the tools |
| `templates/tool-register.md` | one row per tool: read or write, reversible, external, money, lane |
| `templates/tool_lanes.json` | the lanes file the guard reads |
