# Loop Rules

**An agent has a goal, not an instruction. A loop makes it reliable. A check that can fail makes it a loop.**

## Agents
1. **Know the level you run at.** 1 chat (you are the engine) -> 2 tools (it fetches what it needs) -> 3 multi-step
   (goal in, finished output out, you are not in between) -> 4 unattended (schedule or trigger, you read the result).
   *Why:* the model is the same at every level; what moves you up is what surrounds it. Add one piece at a time.
2. **An agent = tools + memory in files + a loop that runs to done.** Missing one, it is a chat with extras.
   *Why:* without tools it waits for you, without memory it repeats itself, without a loop it hands back every step.
3. **Give each agent one job and its rules in the system prompt** (`templates/agent-*.md`): what to do, in which
   order, what to refuse, what to say when it cannot find the answer.
   *Why:* the system prompt is read at the start of every session; a rule said once in chat falls out of context.
4. **Facts the agent always needs go in the system prompt or rules file; everything else is a file it reads on demand.**
   *Why:* the always-loaded text is paid for on every message; keep it short (`harness-kit` PRINCIPLES 2).
4a. **Start the instructions from a procedure people already follow** (`templates/procedure-to-agent.md`), not a blank
   page; then run about 20 real tasks and add a rule or example wherever the agent guessed.
   *Why:* the working procedure already holds the edge cases; a blank page holds only what you remember today.

## Memory
5. **The agent writes its own memory.** Mid-task: `templates/checkpoint.md`. Long session: `templates/compress.md`.
   New session: `templates/resume.md` with the last checkpoint pasted in. Checkpoints live in `{{HANDOFF_FILE}}`, not chat.
   *Why:* long tasks drop the goal out of context, closed sessions start from zero, interrupted ones forget where
   they stopped. One fix covers all three: a short, specific record on disk.

## Loops
6. **Build a loop only when all four hold:** it repeats regularly; the result can be graded without a human; it
   runs from goal to result with no human step in the middle; "done" is a fact, not a feeling.
   *Why:* miss one and the loop costs more than doing the task by hand.
7. **The check must be able to fail:** a test that passes or not, a score against a threshold, a rubric with hard
   criteria, a gate script (`{{CHECK_COMMAND}}`).
   *Why:* without a real check the loop produces drafts and calls them done.
   Write the check before the fix and run it once on the current output: it must fail there.
   *Why:* a check that already passes before the fix proves nothing; a check you cannot write is a task you do not
   understand yet.
   Output with no script check gets a judge: a rubric prompt, run with a fresh context, scores each output on hard
   criteria, and the same task set is rerun after every prompt, tool or model change.
8. **Self-scoring drafts, it never declares DONE.** The draft loop (`templates/draft-loop.md`) may score itself to
   choose the next fix; the final pass/fail comes from a script or from a checker with a fresh context that sees
   only the output (`graph-workflow-kit` skeptic panel).
   *Why:* the reasoning that made a mistake is the reasoning checking for it; a writer grading itself is lenient.
9. **Two exits, always:** the check passes, or the cap is hit (`{{MAX_TRIES}}` tries) -> stop and report what failed.
   Same findings twice -> stop early.
   *Why:* a loop that cannot solve the problem keeps spending until something stops it.
10. **Keep a record of what already ran** (attempt, what failed, what changed) and fix the weakest gap first, one
    per pass, locally. Each round back gets a feedback packet, not a verdict: EXPECTED, SAW, WHERE (file:line),
    SCOPE (what it may touch), DEAD ENDS (what was already tried).
    *Why:* without the record it retries what failed; regenerating the whole output fixes one error and adds others.
    "Red" alone gives no direction; EXPECTED vs SAW does, and DEAD ENDS stops round three from repeating round one.
11. **Build in this order:** run it by hand in one session until it works -> save it as a template -> add the check
    and the cap -> only then schedule it.
    *Why:* what is unreliable by hand fails faster and costs more on a schedule.
12. **Count kept outputs, not tokens.** Every pass resends a context that grows. Log each run as kept or discarded
    in `{{LOG_DIR}}` and run `scripts/keep_rate.py`; below `{{KEEP_RATE_MIN}}` (default 0.5, a rule of thumb) fix the
    check or go back to doing it by hand.
    *Why:* ten runs to keep four is a bill for ten; the keep rate is the one number that says the loop earns its cost.

## Graphs
13. **When the work splits into independent jobs, use a graph, not a longer loop:** `graph-workflow-kit` (fake-edge
    test, diamond, skeptic panel, loop until dry). Describe the graph to the real workflow tool; a YAML block in a
    prompt is a description, not an executor.
    *Why:* parallel jobs only run in parallel when something actually runs them.

## Owner review (the person stays the reviewer, not the rubber stamp)
14. **The person writes a one-line guess before the work starts** (task file field, or `none: skipped`). The agent never
    writes it, and the closing report puts the guess next to what happened.
    *Why:* once a well-written answer is read, no other answer seems possible; a guess written first is the only fair test.
15. **A receipt closes every task: each check command run, with its exit code.** The tool layer keeps the commands that
    really ran; a receipt may list only those, and any exit other than the expected one blocks the commit.
    *Why:* "all tests passed" with no runner behind it is the most common false finish. Exit codes stay self-reported,
    so the receipt proves the command ran, not that it passed; say so.
16. **The receipt says what the checks did not cover.** One line minimum: the device, the reader, the case, the file
    that no check touched.
    *Why:* a green check proves one property and reads as proof of all of them.
17. **The receipt lists the decisions the agent made alone:** defaults, cuts out of scope, which of two clashing
    requirements it followed. `["none"]` is allowed and should be rare.
    *Why:* these never appear in a summary that says everything went well, and they are where reviews miss things.
18. **Each task carries a turn cap** (`max_turns` tool calls). Past it the tool layer asks the person, then again every
    `{{TURN_STEP}}` calls (default 20): go on, or stop and re-plan.
    *Why:* runs that fail late fail slowly; a cap turns a drifting session into one question.
19. **A file that leaves the person passes a three-question quiz first.** The agent writes three questions on the
    file (one is a number traced to its source); the person answers; the receipt records `passed: true`.
    *Why:* the bar is "could you defend it in front of the reader". If the person cannot answer, the file is not theirs yet.
20. **Cap the paused jobs.** The session brief counts open handoff files; above `{{PAUSED_CAP}}` (default 3) no new job
    starts until the person closes or drops one (first line of the handoff says `(closed <date>)`).
    *Why:* when finished work piles up faster than the person reviews it, another job is not progress; it is hoping.
