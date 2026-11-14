# Start Here: Install Protocol

You are the AI installing this kit. Read `ROUTING-RULES.md` first.

## Hard rules
- Create or change nothing before the Build yes. Each phase ends by stopping for the user.
- Plug into an existing guard or hook setup; never replace it. `route_guard.py` runs beside it.
- Never edit an agent file before the user has seen how many will change.

## Phase 1: Interview
Ask together, in one batch:
1. Where do the agent files live? ({{AGENTS_DIR}}) How many, and do they have names and descriptions? Use an absolute path, or one relative to the folder that will hold `routing.json`.
2. Where should cards, results, plans and outcomes live? ({{ROUTING_DIR}}) Same path form.
3. Which agents are fixed seats, not specialists? ({{SEATS}}) Which of them are read-only search or check seats that need no card? ({{FREE_SEATS}})
4. Which files or folders need no card, such as logs and notes? ({{EXEMPT_PATHS}}) Use absolute paths.
5. How many edits may a small fix take per session? ({{TRIVIAL_CAP}})
6. What fields does a card need beyond dimensions and risks, such as customer, audience, output type? ({{CARD_FIELDS}}) Which risks matter here, and which words mark each one? ({{RISKS}})
7. Which model and tools should specialists have? ({{SPECIALIST_MODEL}}, {{SPECIALIST_TOOLS}}) Who edits files? ({{EDITOR_POLICY}})
8. Do any agents serve a market this project does not? List words that mark them. ({{OTHER_MARKET_WORDS}})
9. Does your tool have pre-tool hooks? That sets the tier: hook, check or advisory. ({{ENFORCEMENT_TIER}})
10. Where are session transcripts kept, if anywhere? ({{TRANSCRIPTS_DIR}})

Stop.

## Phase 2: Design
Show one table: each setting and its value, the tier, the agent count, and how many files `agent_frontmatter.py` would change. To get that count, copy `scripts/` and a filled `routing.json` to a scratch folder and run `python agent_frontmatter.py --dry-run` there; it writes nothing. If the roster has `small_roster` agents or fewer, say the search and wild cards do not apply (rule 4). If terms in agent files are not English, set `english_terms` to false. Stop for a yes.

## Phase 3: Build
1. Copy `scripts/` and `templates/routing.json` together into one folder, for example `tools/routing/`. Fill {{CARD_FIELDS}}, {{RISKS}} (the names only) and {{EDITOR_POLICY}} in your copy of `ROUTING-RULES.md`.
2. Fill `routing.json` as JSON, not text: `trivial_cap` is a bare number; `seats`, `free_seats` and `exempt_paths` are lists of strings; `risks` maps each risk to a pipe-separated word list, such as `{"financial": "price|budget|tax"}`; `other_market_words` is one pipe-separated string, or `""` for none; `transcripts_dir` is `""` if you have none.
3. Create the routing folder. If tasks may hold private text, ignore `*.json` there for the hook and advisory tiers. For the check tier commit them all, because `--ci` reads cards, plans and outcomes.
4. Run `python agent_query.py --roster`; show the findings and fix what the user approves.
5. Run `python agent_frontmatter.py`, then rerun it: the second run must report 0 files changed.
6. Tier hook: register `python <folder>/route_guard.py` as a PreToolUse command hook with matcher `Write|Edit|MultiEdit|NotebookEdit|Agent|Task|Workflow|Read|Bash|PowerShell`. If your tool uses other tool names, show them in the Phase 2 table and ask. Tier check: add `route_guard.py --ci` to pre-commit or CI.
7. Add `route_audit.py` to the daily or weekly close.
8. Add the flow to the project's rules file in one sentence. If a session brief or opening line names agents, replace it.

Stop.

## Phase 4: Prove
The working loop, all files in the routing folder:
1. Write `YYYY-MM-DD-slug.card.json` with the tool's Write tool (`templates/card.json`). The hook registers a task from that call, and the audit counts cards by that date. A small fix is `{"scope": "trivial", "reason": "typo"}` and needs no query.
2. Run `python agent_query.py <card path>`. It writes `<slug>.result.json`.
3. Write `<slug>.plan.json` (`templates/plan.json`), copying `card_sha256` from the result, and check it: `python agent_query.py --check <plan path>`.
4. Show the plan, work, then write `<slug>.outcome.json` (`templates/outcome.json`).

Run each selftest. Then on one real task show these real results:
1. An edit with no card is denied.
2. A card, a query and a valid plan let the edit through.
3. A spawn outside the plan is denied.
4. A commit with an outcome missing is denied.
5. `route_audit.py` reports the day.

Keep a failed check as a test case in the harness.
