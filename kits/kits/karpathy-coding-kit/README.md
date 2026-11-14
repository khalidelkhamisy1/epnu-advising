# Karpathy Coding Kit

Four habits for AI coding tools (think first, simplest code, surgical changes, a check per goal), plus a script
that flags changed files outside the plan and lines changed only in formatting.

1. Copy this folder into your project root (keep the name `karpathy-coding-kit`).
2. Works on its own; best with `harness-kit` (gates, review seat) and `agent-loop-kit` (loops that end on a check).
3. Open your AI tool in the project and say: `Read karpathy-coding-kit/START-HERE.md and follow it.`
4. It interviews you, shows a design, and builds nothing until you approve.
5. Needs Python 3.9+ and git. Nothing is installed.

| File | For |
|---|---|
| `START-HERE.md` | the AI: install protocol |
| `CODING-RULES.md` | everyone: 11 rules in four groups, each with its why |
| `templates/SKILL.md` | the rules as an always-available skill for the AI tool |
| `scripts/diff_scope.py` | files outside the plan + format-only lines in the current diff |
