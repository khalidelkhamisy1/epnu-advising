# Team Rules

How to split one job across a lead and a few specialist agents, and when not to. Each rule has its *Why:*.
The lead is your main session on {{TOP_MODEL}}; it plans, delegates, writes the files and makes the final call.

## When to use a team at all
1. **Start with one agent. Add one only at a failure you can name and measure.**
   *Why:* teams cost several contexts and handoffs; better prompting on one agent often matches them. The failure point tells you which agent to add.
2. **Multi-agent earns its cost in three cases only:** context protection (a subtask produces material the main task does not need), true parallelism (independent searches), or specialisation (conflicting system prompts, or too many tools for one agent).
   *Why:* outside these, agents keep passing context back and forth and the overhead beats the gain.
3. **Sub-agents for work that splits cleanly; peer teams only for work that must negotiate.** A sub-agent runs in its own context, returns a summary and ends. A peer team persists, messages teammates and shares a task list with dependencies. Keep peer teams off until a person opens them (see `cost-control-kit` rule on agent teams).
   *Why:* most jobs need fire-and-forget workers; a persistent team adds cost and, in some tools, launches teammates with no confirmation.

## How to split
4. **Split by context, not by role.** Ask what context each subtask needs. If two need much of the same context, one agent does both: the one that builds a thing also writes its checks. Split only where the context is truly isolated and the interface between pieces is a file.
   *Why:* a planner, implementer and tester chain loses what each one knew at every handoff.
5. **One owner per task type, and descriptions are routing rules.** Each agent's description says what it does, when to use it, and what it never does.
   *Why:* if two agents could both take a task, the lead picks at random; a vague description routes nothing (`agent-routing-kit` searches them).
6. **No two agents write the same thing at once.** Parallel agents answer questions and explore; one writer per file or section.
   *Why:* parallel writers make different hidden assumptions that clash when merged.
7. **Least privilege.** Each agent gets only the tools its job needs; reviewers and researchers never edit. Where your rules allow only the lead to edit, agents return text and the lead writes the files.
   *Why:* an agent that cannot search must use the research; one that cannot run commands cannot run the wrong one.

## How to brief and hand off
8. **Every spawn prompt states four things:** the objective, the output format, the files or sources to read, and what not to cover.
   *Why:* vague briefs make agents duplicate each other's work and neither notices.
9. **Hand off through files, not chat.** One job folder: `brief.md`, `research.md`, `draft.md`, `review.md`, `final.md`, `review-2.md`.
   *Why:* chat handoffs bloat context and lose detail; files show exactly where the chain broke.
10. **The brief carries a `## Done when` list of checkable lines.**
    *Why:* a reviewer with no concrete criteria declares victory on taste; the lead also needs to know when to stop.
11. **The writer uses only what the research file holds, and marks a gap `[NEEDS RESEARCH: what]` instead of filling it.**
    *Why:* this one rule removes most invented facts; the gap goes back to research, not into the text.

## How to review
12. **A separate critic reviews cold, never rewrites, and may say the work is good.** One line per issue: severity (HIGH / MEDIUM / LOW), where, problem, why it matters; one line per done item, met or not met; a verdict: SHIP, FIX THEN SHIP or REWRITE.
    *Why:* an author mostly agrees with itself; a reviewer told only to find problems invents them.
13. **Cap the loops: one extra research round, one fix, one re-review.** What is left after that goes to a person (`agent-loop-kit`: two exits, check or cap).
    *Why:* without caps the lead keeps polishing and the cost doubles with each round.
14. **A format check is not verification.** `scripts/team_check.py` checks the handoffs (done list, verdict, a resolution per issue, no HIGH left). Report its pass as "format check passed". Facts still go through your fact check ({{FACT_CHECK_STEP}}), and a person reads the final.
    *Why:* the critic shares the writer's blind spots; a SHIP plus a clean format check feels like proof and is not.

## Memory and cost
15. **One learnings file per agent, written only by the lead after a person's correction:** dated, one line each, max 20 lines; the agent reads it at the start of every run.
    *Why:* a correction given once sticks; an agent that writes its own lessons can reinforce a wrong one, and an unpruned file bloats every call.
16. **Strong model where judgment lives, cheaper where volume lives:** {{TOP_MODEL}} leads, {{MID_MODEL}} writes and reviews, {{CHEAP_MODEL}} gathers evidence. Record each job's cost in its outcome (`cost-control-kit`).
    *Why:* token cost compounds per agent and per loop; a tier that does not change the result is waste.

## Five orchestration patterns (pick the smallest that fits)
- **Chaining:** each step processes the last one's output; order matters.
- **Routing:** a classifier sends each task to the right handler; easy ones to cheaper models.
- **Parallelization:** the same task several times for a vote, or different subtasks at once (`graph-workflow-kit`).
- **Orchestrator-worker:** a lead splits, delegates and merges. The default for this kit.
- **Evaluator-optimizer:** one generates, one evaluates, in a capped loop (rules 12-13).
