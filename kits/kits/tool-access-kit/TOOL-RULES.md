# Tool Rules

**Without tools an agent gives advice; with them it acts. Every tool is a key, so every key has a lane, and the lane is
enforced outside the model.** This kit is the tool layer of `harness-kit` PRINCIPLES 18: it turns "outward actions need
a yes" into a register, a wall and a log.

## Register
1. **List every tool the agent can reach, on every route.** One row per tool: system, action, read or write, reversible,
   external, money, lane (`templates/tool-register.md`).
   *Why:* an unlisted tool is an ungoverned tool; a new connector arrives with no one deciding what it may do.
2. **Sort by the worst outcome, not by how often it runs.** Reversible and internal = free, leaves a trail. External,
   money, or hard to undo = approval. Cannot be undone at all = closed, a person does it by hand.
   *Why:* a rare action that cannot be taken back costs more than a frequent one that can.
3. **Match by verb as well as by name.** Lanes hold patterns such as `send`, `share`, `publish`, `delete`, so a new
   connector with the same verbs falls in the right lane on its first call.
   *Why:* a list of exact names is out of date the day a connector is added.

## Walls
4. **The wall must see the tool.** Check that the guard's trigger covers every tool in the register, and test it
   (`scripts/lane_check.py --coverage`). A branch for a tool the trigger never fires on is dead code.
   *Why:* a rule that never runs passes every review and every selftest while the door stands open.
5. **Audit the second routes.** A guard on the shell is bypassed by a tool server that also runs commands, fetches URLs
   or spawns agents. A blanket allow on a server allows all of them. Remove blanket allows; allow by tool.
   *Why:* one wildcard permission can undo every wall built on the main route.
6. **Instruction is a wish; a permission boundary is a guardrail.** Agents do not get production credentials: they get
   their own scoped ones, read-only where the job allows, against a staging or test system.
   *Why:* an agent told not to touch production can still reach it if the credential works there.

## Untrusted input
7. **Three together is a data-theft risk: private data + untrusted content + a way to send out.** Any workflow that has
   all three sends nothing out without a person's yes. The cheap form: every outward tool is in the approval lane,
   always, so the third leg never runs alone.
   *Why:* text inside a page or email can tell the agent to send your data; the model cannot reliably tell it apart
   from a real request.

## Tool contracts
8. **Each tool says when to use it and when not to.** If a person cannot say which of two tools fits a case, the agent
   cannot either. Merge or rename the pair.
   *Why:* overlapping tools produce wrong calls that look like model mistakes.
9. **Make inputs strict:** ids, absolute paths, fixed date formats; reject the rest.
   *Why:* a loose input lets the error surface three steps later, far from its cause.

## Approval
10. **Enforce approval in the path, and keep the trail.** The action runs only after the yes; each request is logged with
    tool, time and lane in `{{APPROVAL_LOG}}`.
    *Why:* an approval that is only a habit disappears under load, and without a log nobody can say what was approved.
11. **Autonomy is earned per action, not granted per agent.** Move one action down a lane only after
    `{{DEMOTE_AFTER}}` approvals with no edits, and record the move as a decision. `{{HIGH_TIER_ACTIONS}}` never move.
    *Why:* a good record on drafts says nothing about deleting; and the short list a person will always sign stays short.
12. **Rate a new tool before its first use.** A new connector stops at the register, gets a lane, then gets used.
    *Why:* the moment a tool is connected is the only moment nobody is yet depending on it.

**Will not do:** make a model trustworthy. It limits what a wrong decision can reach.
