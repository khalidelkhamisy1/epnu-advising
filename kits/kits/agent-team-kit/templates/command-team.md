---
description: Team run for one job - brief, research, draft, cold review, one fix, one re-review, file handoffs
---
<!-- TEMPLATE: copy into {{COMMANDS_DIR}}, named for the job. -->
Run the team for: $ARGUMENTS

Agents return text; only the lead writes files, all in {{JOB_DIR}}.

0. One agent first: if a single pass by {{WRITER_AGENT}} would do, say so and stop.
1. Write `brief.md` from `templates/brief.md`, with a `## Done when` list. Show the person; wait for yes.
2. {{EVIDENCE_AGENT}} researches -> `research.md`. If `## Gaps` blocks the job, one more round only.
3. {{WRITER_AGENT}} drafts -> `draft.md`. Every spawn prompt states objective, output format, files to read, and what
   not to cover. Any `[NEEDS RESEARCH]`: back to step 2 once, else leave it for the person.
4. {{CRITIC_AGENT}} reviews cold -> `review.md`. Facts per sentence: {{FACT_CHECK_STEP}}.
5. Verdict not SHIP: {{WRITER_AGENT}} fixes HIGH and MEDIUM -> `final.md` with `## Resolutions`; {{CRITIC_AGENT}} once
   more -> `review-2.md`. No third round; what is left goes to the person.
6. `python team_check.py {{JOB_DIR}}`.
7. Read the final yourself. Report: the final, its sources, open items, and "format check passed" (never "verified").
8. Record each agent's words, what was taken, and the job's cost. A person's correction becomes one line in
   {{LEARNINGS_DIR}}/<agent>.md.
