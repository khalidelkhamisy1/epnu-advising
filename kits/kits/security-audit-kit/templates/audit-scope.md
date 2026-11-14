# Audit scope - {{TARGET_NAME}}
<!-- TEMPLATE: filled once at install (Phase 3) and copied per run. Keep it short; the agent reads it before Phase 1 of a full audit. -->

| Field | Value |
|---|---|
| Target repository | {{TARGET_REPO}} |
| Output folder (outside the repo) | {{OUTPUT_DIR}} |
| Mode for this run | guidance / full audit |
| Sandbox for running target code | {{SANDBOX}} |
| Never touch | {{OUT_OF_SCOPE}} |
| Agent budget | {{AGENT_BUDGET}} |
| Findings owner | {{FINDINGS_OWNER}} |
| Focus this run (optional) | e.g. sign-in and permissions, file uploads, the new webhook |

## Trust boundaries the owner already knows
<!-- TEMPLATE: 3-6 lines from the interview: who the users are, which data is sensitive, which parts are public. -->
- {{KNOWN_BOUNDARIES}}

## After the run
- Fixed `confirmed` findings -> one regression case each in the failure library.
- `needs_validation` items -> listed for {{FINDINGS_OWNER}} with the missing fact.
