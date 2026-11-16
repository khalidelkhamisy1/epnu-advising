# Harness Tuning Rules

The same model scored 58% and 76% on the same tasks; only the code around it changed. Before you swap the model,
tune the harness: what the model sees, what it can do, and when it stops. Eight rules, each with its why.

1. **Debug the harness before the model.** Read the traces of a failed run first. Most failures are wasted turns,
   loops or bad context, not missing intelligence.
   *Why:* a model swap costs money and changes everything at once; a trace shows the one thing that broke.
2. **Bootstrap the environment.** Before the first model call, one script puts OS, working folder, tool versions
   and free disk into the session brief (`scripts/tuning.py --env`). Time-boxed, fails silently.
   *Why:* without it the agent spends its first 2-5 turns on "where am I" and "is X installed".
3. **Prefer additive changes.** Add information, a check or a nudge before you rewrite the prompt or the
   completion logic. Change one thing per try and keep the score of each try.
   *Why:* in the search that found the best harness, the first six tries rewrote prompts and control flow and all
   scored lower; the winner only added information.
4. **Watch for verification spirals.** The same check run again with nothing changed since gives the same answer.
   The hook counts identical shell runs with no file edit between and nudges at `{{SPIRAL_CAP}}`.
   *Why:* agents that had solved the task spent 30-60 steps re-verifying it; the fix is the "done" logic.
5. **Cap and clean tool output.** A tool response over `{{OUTPUT_CAP_BYTES}}` bytes gets a nudge to narrow the
   next call. Strip terminal control markers before they reach the model.
   *Why:* raw logs flood the context, and leaked markers confuse the model about what the tool said.
6. **Keep every trace.** Full rows, not summaries: each nudge, deny and crash in a state file the next session
   and the eval library can replay.
   *Why:* the search that beat hand-built harnesses worked because it read full history (a median of 82 files per
   try); a summary drops the line that explains the failure.
7. **Make your evals hard.** If every setup passes the same cases, the suite cannot tell them apart. Keep cases
   from real failures and add the ones that still split setups.
   *Why:* 14 of 20 tasks scored the same on seven setups; that test measured nothing.
8. **Track cost per solved task.** Total spend divided by tasks closed in the period, next to the pass rate.
   *Why:* two harnesses at the same pass rate cost more than 2x apart per solved task on the same model.

**Honest limit:** a harness tuned on the same tasks it is scored on is "found on this suite", not proven on yours.
Re-check on tasks it has not seen before you claim a gain.

**Will not do:** block work. Every check here is a nudge; blocks belong to the project's guard and gates.
