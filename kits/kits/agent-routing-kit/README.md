# Agent Routing Kit

Sends every task to the right specialist from your whole agent list, and makes skipping that step fail.

1. Copy this folder into your project root (keep the name `agent-routing-kit`).
2. Works on its own; works best beside `harness-kit` (guard, evals) and `cost-control-kit` (model tiers).
3. Open your CLI AI tool in the project and say: `Read agent-routing-kit/START-HERE.md and follow it.`
4. Answer its questions. It changes nothing until you approve its design.
5. Needs Python 3.9+. Nothing is installed.

| File | What |
|---|---|
| `ROUTING-RULES.md` | the method: 18 rules, each with its why |
| `scripts/` | `agent_query.py` search and checks, `route_guard.py` hook and CI check, `route_audit.py` daily report, `agent_frontmatter.py` read-only specialists |
| `templates/` | `routing.json` settings, plus card, plan and outcome samples |
