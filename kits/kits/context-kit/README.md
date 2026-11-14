# Context Kit

Gives an AI agent context that is joined before it asks: derived notes over raw sources, and observations,
read-only notes about patterns that no single record states, found by graph structure and worded from evidence.

1. Copy this folder into your project root (keep the name `context-kit`).
2. Works on its own; works best on top of `harness-kit` (guard, session brief) and `graph-workflow-kit`.
3. Open your CLI AI tool in the project and say: `Read context-kit/START-HERE.md and follow it.`
4. Answer its questions. It builds nothing until you approve its design.
5. Needs Python 3.9+. Nothing is installed.

| File | What |
|---|---|
| `CONTEXT.md` | the method: 8 rules, each with its why |
| `scripts/observe.py` | records in, clusters out (shared link pairs, connected components), one read-only note each |
