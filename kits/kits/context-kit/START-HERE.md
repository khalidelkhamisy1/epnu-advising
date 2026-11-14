# START HERE - Context Kit Install Protocol (for the AI)

You are giving this project's agent precomputed context and observations. Read `CONTEXT.md` now; read
`scripts/observe.py` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions; your recommendation first.
- Phases 1-2 are read-only: create no file before the Phase 3 yes.
- Plug into an existing harness (guard, session brief, end-of-day routine); never replace one. Guard and hooks:
  `harness-kit`. Link graph audits: `graph-workflow-kit`.

## Phase 1 - Interview (skip what the files already answer, and say so)
1. **Records:** which files are raw records of what happened (logs, decisions, meeting notes, status
   updates)? -> `{{EPISODE_GLOBS}}`. Which of them hold one event per line? -> `{{LINE_EPISODE_GLOBS}}`.
2. **Links:** how do records name things: `[[wikilinks]]`, ids, paths? (`observe.py` reads `[[links]]`; other
   forms need its `LINK` pattern changed.)
3. **Output:** the folder for generated observations -> `{{OBS_DIR}}`; the tags its notes may carry -> `{{OBS_TAGS}}`.
4. **Routine:** where it runs (end-of-day script, scheduled job, by hand) -> `{{RUN_HOOK}}`; where its summary
   lines get written (the main session, from evidence only).
5. **Guard:** the file that blocks hand edits -> `{{GUARD_FILE}}`, or none.
6. **Brief:** does a session-start brief exist that should list the newest observations?

## Phase 2 - Design (in chat, compact)
- Run a dry count: records found, lines with two or more links, shared pairs. Few links means few
  observations; say so before building (CONTEXT rule "Will not do").
- Table: rule 1-8 -> applies here? -> where -> fine / fix.
- Where `observe.py` runs, where the folder is guarded, who writes summaries.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Copy `scripts/observe.py` next to the project's scripts; set `ROOT`, `EPISODES` = `{{EPISODE_GLOBS}}`,
  `LINE_EPISODES` = `{{LINE_EPISODE_GLOBS}}`, `OUT` = `{{OBS_DIR}}`, `TAGS` = `{{OBS_TAGS}}`; run `--selftest`.
- Protect `{{OBS_DIR}}` in `{{GUARD_FILE}}` and add a replay case: a hand edit there is denied.
- Call `observe.py` from `{{RUN_HOOK}}`; print the clusters that need a summary.

## Phase 4 - Prove
Run it on the real records. Show each cluster's records and evidence; write each summary with
`observe.py --summary <id> "<line>"` from the evidence only; run again and show the summaries were kept. Ask the
user whether each cluster is a real pattern; a cluster they reject points at a grain or boilerplate fix (rules 6-7).
