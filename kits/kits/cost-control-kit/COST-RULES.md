# Cost Rules

A bill is price times volume. A cheaper token never makes a long session short; fewer tokens is the part you control.
Four meters run at once: **input** (read fresh), **output** (written, thinking included), **cache write** (stored
for reuse), **cache read** (reused). Each rule below attacks one of them.

1. **Measure one real session before changing anything.** Record total, the four-meter split, and how many
   corrections the output needed (`templates/baseline.md`, `scripts/cost.py`).
   *Why:* the dominant meter differs per workload; fixing the wrong one saves nothing.
2. **The tool's dollar figure is an estimate; the vendor's billing page is the number.**
   *Why:* local estimates use list price and miss discounts, credits and caps.
3. **Effort starts at the model's default and goes up one task at a time, on evidence.** Know the override order
   (environment variable > flag/session command > saved setting > model default) and check the variable first.
   *Why:* thinking is billed as output, the most expensive meter; a stray variable silently outranks every saved setting.
4. **Search and summary agents run on the cheapest tier, read-only.** Override the tool's built-in search agent by
   its exact name, not with a new one beside it. An agent with no model field inherits the main session's model.
   *Why:* a file search does not need the top tier; a cheap model with write tools costs more in rework than it saves.
5. **Match the model to the job.** Mid tier for routine turns; top tier for architecture and multi-step reasoning;
   above-top only after the top tier failed. An advisor pattern (cheap main, strong advisor at decision points)
   is measured, not assumed.
   *Why:* every advisor call re-reads the whole conversation uncached; if it fires every turn the saving is gone.
6. **Shrink what is resent.** Clear between unrelated tasks; compact only while the cache is warm and say what to
   keep; keep the always-loaded rules file short and move workflow detail into on-demand skills; disable unused
   tool servers; write specific prompts and stop a wrong direction at once.
   *Why:* every request carries the whole conversation; a one-line question late in a long session pays for all of it.
7. **Filter noisy command output before the model reads it, and keep the exit code.** Rewrite only an exact, bare
   command (no `; & | $` quotes or newlines); save the full log to disk and say where.
   *Why:* `cmd | head` reports head's status, so a failing run looks green; a prefix match would auto-approve
   whatever is chained after it.
8. **Keep the cache warm.** Pick the model at session start; do not resume a huge idle session with a one-line
   question; read the cache-hit line in the usage report and chase the cause it names.
   *Why:* rewriting a cached context costs many times reading it; long pauses, model switches, compaction,
   speed-mode toggles and changed tool definitions all force a rewrite.
9. **Pay for speed or discount only on purpose.** Fast mode for a short sprint, then off; batch for work that can wait.
   *Why:* fast mode multiplies every meter; left on overnight it doubles a whole day.
10. **Find the spenders that run while you are away:** scheduled tasks, loops, goal check-ins, cross-session
    messages, sub-agents, agent teams, background daemons. Each firing resends the full context.
    *Why:* nobody is at the keyboard to notice; the usage report's attribution rows are the only witness.
11. **Put a hard ceiling on unattended runs** (budget cap + max turns) and a spend limit on shared accounts.
    *Why:* lowering spend is steering; only a limit is a seatbelt. Caps check an estimate, so leave headroom.
12. **(Optional) Move fixed-choice decisions off the top tier.** A call qualifies when every valid answer can be
    listed in advance, a person would settle it at a glance, and it runs often. Shadow-run at least 30 real past
    cases and explain every disagreement before switching.
    *Why:* a decision model can be confidently wrong; vendor accuracy claims are claims.
13. **Prove each change on one checkable task.** Fresh session, same prompt, same acceptance check; change exactly
    one thing; run each side twice; keep it only if cost fell and corrections did not rise.
    *Why:* rework is cost, and a single run is noise. Repricing the same tokens on another model is arithmetic,
    not a forecast; models spend different token counts on the same task.

14. **Escalate in order, never skip a rung:** add a check (test, build, script) first, then raise effort, then
    change the model. The same failure twice at raised effort: stop and ask before the above-top tier.
    *Why:* a check catches the bug on the turn it was written; a bigger model without one just fails more expensively.
15. **The cheapest tier never runs at max effort.** It runs at low or medium; a step that only works at max
    belongs on a bigger model at lower effort (price both with `scripts/cost.py`).
    *Why:* thinking is billed as output; a small model at max can spend more output tokens than the top tier.
16. **Count tokens with the model you will call, and watch price cliffs.** Tokenizers differ between model
    generations; some tiers jump in price above a prompt size (`"long"` in `prices.json`, `cost.py --prompt N`).
    Split a job that crosses the cliff, or cap the compaction window below it.
    *Why:* a budget built on another model's counts is wrong by the tokenizer gap; one prompt over the cliff can cost
    several times two prompts under it.
17. **Log every routing decision with its reason** (model, effort, job). Read the log weekly: each top-tier job
    that came back trivial is money to move down.
    *Why:* routing nobody reviews drifts back to "top tier for everything".
18. **Earn a cheaper model on real tasks, one step at a time.** Split the job into steps; reach the target on the
    strongest model first; then move one step down and rerun about 20 real past tasks, ugly ones included. Keep the
    move only if the pass rate holds. Never move two steps at once. Pin exact model versions in config, not aliases.
    *Why:* two changes at once hide which one broke the result, and an alias can change the model under a passing eval.
19. **Give each routine job its own seat.** Tests, builds and linters: cheapest tier, shell plus read tools, failures
    only back. Review of a finished change: mid tier, read-only, real problems only. Top tier at three moments: before
    a plan is final, after the same error twice, before a big change is called done. If your rules forbid top-tier
    sub-agents, the main session is that seat. Write each description like a job ad: what it does and exactly when.
    Seats are the routine jobs; which specialist a task needs is decided by `agent-routing-kit`.
    *Why:* the tool picks an agent from its description; a 400-line test log read by the top tier pays twice, now and
    in every later message that carries it.
20. **Set a default for agents with no model, and check what it reaches.** Read the vendor's resolution order for
    sub-agents. A default variable may lose to definitions and may skip built-in agents, so also refuse a spawn that
    resolves to no model in the guard. A force switch puts every agent on one model, your top seat included: only
    when the limit is nearly gone.
    *Why:* a built-in agent with no model takes the main session's, so one plain spawn silently runs on the top tier.
21. **(Optional) A one-switch mode: top tier plans, mid tier builds.** Plan once, approve, build once. Skip it where a
    rule keeps one model and one editor.
    *Why:* each model keeps its own cache; bouncing between modes pays a full re-read each time.
22. **Price the logs before and after.** `scripts/log_audit.py` splits local logs by model and by job and reprices the
    work on a team. Compare the same window length, and pair it with the tool's attribution report.
    *Why:* the job split shows what could move down; the team price is an upper guess until rule 13 measures it.
23. **Know what a team does not fix.** A session or weekly limit shared across models does not come back by switching
    down. Agent teams cost several times a normal session, so leave them off unless a job needs them. Check the
    sub-agent cache lifetime against the main session's: an agent called rarely starts cold every time. Keep cheap-tier
    prompts under the price cliff (rule 16). More agents means more tokens, not fewer.
    *Why:* routing moves work to a cheaper seat, and the moved work still spends.
24. **Keep agent teams off; let the need raise the question, and let a person open them.** Open only on four yes: the
    job splits into parts that can run alone; the parts must talk to each other mid-work; each part owns its own files;
    a check can judge the result. Show the four answers with the agent plan, and have the guard raise the question
    after a set number of spawns in one session. A person flips the setting. While open: a teammate cap, a mid-tier
    model named at each spawn, one recorded job, and a session-start warning if the setting is on with no job.
    *Why:* a setting that opens itself bypasses the approval it exists for; a setting nobody is reminded of stays open,
    and on some tools a named agent silently becomes a teammate while it is.

**Will not do:** make a hard task easy. If a task needs the top tier at high effort, lowering either moves the cost
from the bill to your afternoon.
