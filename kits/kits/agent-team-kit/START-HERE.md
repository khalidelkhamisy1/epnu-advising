# Start Here: Install Protocol

You are the AI installing this kit. Read `TEAM-RULES.md` first.

## Hard rules
- Create or change nothing before the Build yes. Each phase ends by stopping for the user.
- Reuse agents the project already has for a role (a researcher, a writer, a reviewer) instead of adding copies.
- Plug into an existing routing, guard or fact-check setup; never replace it.

## Phase 1: Interview
Ask together, in one batch:
1. Which job repeats often enough for a team? Write its steps as a numbered list. If one agent already does it well, stop here (rule 1).
2. Where do agent files and command files live? ({{AGENTS_DIR}}, {{COMMANDS_DIR}})
3. Which existing agents already research, write or review? Their names fill {{EVIDENCE_AGENT}}, {{WRITER_AGENT}}, {{CRITIC_AGENT}}; a missing role gets a template.
4. Which models for lead, writer and reviewer, and evidence work? ({{TOP_MODEL}}, {{MID_MODEL}}, {{CHEAP_MODEL}})
5. Where does each job's folder go? ({{JOB_DIR}}, for example `jobs/<job>/team`) Where do learnings files go? ({{LEARNINGS_DIR}}; keep it outside the agent folder if your tool loads every file there as an agent)
6. Which style or writing rules file must the writer and critic follow? ({{STYLE_RULES}}, or "none")
7. How are facts checked sentence by sentence, if at all? ({{FACT_CHECK_STEP}}, for example a quote check or a skeptic workflow; "a person reads every fact" is a valid answer)
8. May agents edit files, or does only the lead edit? (sets rule 7 and the templates' tools line)

Stop.

## Phase 2: Design
Show one table: the job's steps mapped to agents (existing or new from a template), each agent's model and tools, the job folder layout, the caps (rule 13), and which project rules file gets the one-line pointer. Mark any step where two agents would need the same context: merge them (rule 4). Stop for a yes.

## Phase 3: Build
1. For each missing role, copy its template from `templates/` into {{AGENTS_DIR}} and fill its placeholders. An existing agent gets only two lines: read its learnings file first; mark gaps `[NEEDS RESEARCH: what]` (writer) or use the critic output format (reviewer).
2. Copy `templates/command-team.md` into {{COMMANDS_DIR}} (name it for the job) and fill it.
3. Create {{LEARNINGS_DIR}} with one file per team agent from `templates/learnings.md`, {{AGENT_NAME}} set to that agent.
   Keep `templates/brief.md` for the lead: it fills {{JOB_NAME}} per job at run time.
4. Copy `scripts/team_check.py` next to your other check scripts. Run `python team_check.py --selftest`.
5. Fill {{TOP_MODEL}}, {{MID_MODEL}}, {{CHEAP_MODEL}} and {{FACT_CHECK_STEP}} in your copy of `TEAM-RULES.md`.
6. Add one line to the project's rules file: the command's name, and "one agent first; team only at a measured failure".
7. If you keep a failure test library, add one case: a job folder whose second review still has a HIGH must fail `team_check.py`.

Stop.

## Phase 4: Prove
Run the command once on a real, small job and watch it. Open every file in the job folder and show the user:
1. Is the brief's `## Done when` list checkable?
2. Does research cite every fact? Does the draft use only those facts, or `[NEEDS RESEARCH]`?
3. Is the critic specific (where and why), and did it give one line per done item?
4. `team_check.py <job folder>` output, reported as "format check passed" or the findings.
Fix the weakest agent only, one change per run, and compare the next run. A person's correction becomes one line in that agent's learnings file.
