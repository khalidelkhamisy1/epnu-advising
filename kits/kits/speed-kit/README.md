# Speed Kit

Keeps an app built with AI fast under real users: indexes and N+1, pagination, images, caching and loading states,
sized to the project's real tier (S / M / L) so a small app is never over-engineered.

1. Copy this folder into your project root (keep the name `speed-kit`).
2. Works on its own; best beside `harness-kit` (gates, evals, step-done) and `cost-control-kit` (budget answers).
3. Open your CLI AI tool in the project and say: `Read speed-kit/START-HERE.md and follow it.`
4. Answer its questions. It changes nothing until you approve its design; an audit never edits code.
5. Needs Python 3.9+. Nothing is installed.

| File | What |
|---|---|
| `SPEED-RULES.md` | the method: tiers, 10 rules, each with its why |
| `skill/SKILL.md` | the full method as an agent skill (Build / Audit / Fix-slow modes, self-check) |
| `scripts/speed_check.py` | read-only static check: unindexed FKs, unbounded lists, `select *`, N+1, `<img>` size; `--selftest` |
