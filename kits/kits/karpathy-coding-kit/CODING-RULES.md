# Coding Rules

Four habits that stop an AI coding tool from guessing, overbuilding and editing what it was not asked to touch.
From Andrej Karpathy's public notes on LLM coding mistakes (MIT-licensed guideline file). Bias: caution over
speed; on a trivial task, use judgment.

## 1. Think before coding
1. **State the assumptions** before the first edit; if one is uncertain, ask.
   *Why:* a model picks one reading silently and runs with it; the error shows up only after the work is done.
2. **Two readings, two options.** When a request can mean two things, show both with their cost; never pick silently.
   *Why:* "make it faster" can mean speed, throughput or felt speed, and each is a different change.
3. **Say when a simpler way exists**, and push back when the request is the wrong fix.
   *Why:* the user cannot see the trade-off the tool sees.
4. **Confused means stop.** Name what is unclear and ask; do not code around it.
   *Why:* hidden confusion becomes hidden bugs.

## 2. Simplicity first
5. **Minimum code for the problem.** No feature, option, abstraction or config that was not asked for; no
   error handling for cases that cannot happen.
   *Why:* every unasked line is code someone must read, test and keep.
6. **The senior-engineer test:** if 200 lines could be 50, rewrite before showing it.
   *Why:* models produce the long version first; the reviewer should not have to ask.

## 3. Surgical changes
7. **Every changed line traces to the request.** No drive-by refactors, no reformatting, no rewording of
   comments next to the change; match the existing style even when you would write it differently.
   *Why:* side edits hide the real change in the diff and break code the tool did not understand.
8. **Clean up only your own mess.** Remove imports, variables and functions your change made unused; mention
   older dead code, do not delete it.
   *Why:* pre-existing code may be used in ways the tool cannot see.
9. **Files outside the plan are a finding.** A changed file the plan did not name is reported before the change
   is called done (`scripts/diff_scope.py`).
   *Why:* scope creep is easiest to catch as a file list, not by reading every line.

## 4. Goal-driven execution
10. **Turn the task into a check.** "Fix the bug" -> a test that reproduces it, then passes. "Refactor" -> the
    same tests pass before and after.
    *Why:* a real check lets the tool loop alone; "make it work" needs the user at every step.
11. **Multi-step work gets a plan with a verify per step:** `1. <step> -> verify: <check>`.
    *Why:* a step with no check cannot be called done.

## Working signs
Fewer unrelated lines in diffs, fewer rewrites for overbuilding, and questions asked before the code, not after the mistake.

## Example (rule 7)
Asked: "fix the empty-name crash in `save_item`".
- Wrong: fixes the crash, also renames two variables, reorders imports, turns quotes from `'` to `"`.
- Right: one guard line `if not name: raise ValueError("name required")`, plus the test that failed before it.
