# Agent Team Kit

A lead plus a few focused agents (research, write, cold review) that turn one request into a checked document, with file handoffs, capped loops and a rule for when not to use a team at all.

1. Copy this folder into your project root (keep the name `agent-team-kit`).
2. Works on its own; best beside `agent-routing-kit` (who gets a task), `agent-loop-kit` (caps), `cost-control-kit` (model tiers, teams off) and `agent-pipeline-kit` (fact checks).
3. Open your CLI AI tool in the project and say: `Read agent-team-kit/START-HERE.md and follow it.`
4. Answer its questions. It changes nothing until you approve its design.
5. Needs Python 3.9+ for the check script. Nothing is installed.

| File | What |
|---|---|
| `TEAM-RULES.md` | the method: 16 rules, each with its why, and five orchestration patterns |
| `templates/` | `agent-scout.md`, `agent-maker.md`, `agent-critic.md`, `command-team.md`, `brief.md`, `learnings.md` |
| `scripts/team_check.py` | format check of a job folder's handoffs (`--selftest`) |
