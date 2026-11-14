# Security Audit Rules

The method: look for a real broken trust boundary, try hard to disprove it, and report only what survives with
source evidence and the smallest fix. Built for a small team whose coding agent works behind a guard hook. The skill
in `skill/security-audit/` carries the full prompts; these rules are what the harness holds the agent to.

## When to audit
1. **Guidance by default, full audit only on an explicit ask.** A security question or a focused review uses the
   relevant guide only, writes no files and starts no six-phase run. The full workflow runs when the user asks for an
   audit, a pen test, a full or end-to-end review, or report files. If the ask could be either, one question first.
   *Why:* a full run spawns many agents and writes a folder of artifacts; doing that for a quick question costs time,
   money and attention for nothing.
2. **Audit at the moments that change risk.** Before a first public release, after a schema or permission change, after
   adding an outside integration (payments, sign-in, webhooks, AI tools), and on a fixed cadence (`{{AUDIT_CADENCE}}`).
   *Why:* most new holes arrive with new boundaries; a cadence catches the drift nobody announced.

## What counts as a finding
3. **A finding names who, what and the outcome.** A confirmed finding states the lower-trust principal, the resource or
   operation it should not reach, and the security result, with a complete source trace. "Looks unsafe" is a lead.
   *Why:* findings without a concrete victim waste the owner's time and train them to ignore the report.
4. **Every candidate meets a fresh agent that tries to disprove it.** The hunter never confirms its own lead.
   *Why:* the agent that found a bug wants it to be real; an independent disprover removes most false positives.
5. **Three verdicts, kept apart.** `confirmed` (full trace, bounded result, a priority), `needs_validation` (the exact
   missing fact, no priority), `rejected` (what disproved it). Never give a priority to an unconfirmed lead.
   *Why:* mixing guesses with proven bugs makes the whole report unreliable.

## Safety while auditing
6. **Read first; run target code only inside a real sandbox.** Source reading is read-only. Builds, tests, fuzzers and
   fixtures run only in an OS-enforced sandbox with no outside network, an empty allowlisted environment, a read-only
   target and hard resource limits (`{{SANDBOX}}`). No sandbox means no execution: the fact becomes `needs_validation`.
   *Why:* the code under audit is untrusted by definition; running it on the host is how an audit becomes an incident.
7. **Never touch live systems.** No probes of deployed endpoints, production accounts, other people's data, shared
   services or paid quota. Use dummy accounts, fixtures and fake secrets; stop at the smallest local effect that proves
   the defect. `{{OUT_OF_SCOPE}}` lists what is never touched.
   *Why:* an audit that causes an outage or a data leak is the breach it was meant to prevent.
8. **Secrets: file and line, never the value.** A key found in source is reported by location; the owner is told to
   revoke it. Nothing secret goes into the report files (`zero-trust-kit` rule 3).
   *Why:* audit reports get shared, pasted and committed; a value written there is leaked a second time.
9. **Output lives outside the target.** Run folders go to `{{OUTPUT_DIR}}`, not into the repository, unless version
   control ignores the whole folder. Only the coordinating agent writes the shared run files; each helper agent writes to
   its own scratch folder.
   *Why:* audit artifacts in the repo get committed; shared files written by many agents get corrupted.

## Doing the work
10. **Coverage before cleverness.** Map architecture, trust boundaries and inputs into a coverage ledger first; hunt by
    ledger unit; let a critic look for uncovered units before calling a run done.
    *Why:* clever hunting finds the interesting bug and misses the boring one; the ledger makes gaps visible.
11. **Validate the files, not the feeling.** Run the two validators after every ledger or findings change. They need
    Node and an OS with no-follow file protection (Linux, macOS, or a Linux layer on Windows); where they cannot run,
    say so in the report instead of skipping silently.
    *Why:* a schema-valid ledger and findings file is what lets the next run build on this one.
12. **Runs add up.** A later run reads the earlier ledger and findings to target gaps and re-check changed code; stale
    or unresolved work never counts as covered.
    *Why:* each run is expensive; re-auditing what is unchanged wastes it, trusting old results on new code misleads.
13. **Spend inside a budget.** A full audit spawns many agents; cap it at `{{AGENT_BUDGET}}` and stop for the user when
    the cap is near (`cost-control-kit`).
    *Why:* an unbounded fan-out can spend a month's budget on one repository.

## After the audit
14. **Close the loop in the harness.** Each fixed `confirmed` finding gets a regression case in the failure library
    (`harness-kit`); a finding about the agent's own setup updates the control review (`zero-trust-kit`). The owner
    `{{FINDINGS_OWNER}}` triages `needs_validation` items.
    *Why:* a fix without a test quietly comes back; a report nobody owns is read once and forgotten.
