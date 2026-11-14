# Control review: impossible or tedious? (rules 1, 14)

TEMPLATE: one row per rule the guard, hooks or settings enforce. Run after each batch of new guard rules.
Verdicts: **impossible** (the tool or path is denied outright), **tedious** (a text match, a rate limit, a second route
passes), **owner** (an ask: as strong as the person's attention), **tripwire** (detects, does not stop), **friction**
(a warning or process rule).

| Control | Enforced by | Verdict | Bypass that still works | Upgrade to impossible |
|---|---|---|---|---|
| Protected paths, file tools | guard deny | impossible | - | - |
| Protected paths, shell | guard text match | tedious | a script that writes the path | sandbox write roots |
| No secrets in files | guard deny | impossible for file tools | shell write | sandbox + secret scan before commit |
| Read-then-send taint | guard ask | owner | a tool the trigger does not see | trigger coverage case (rule 7) |
| Memory / tool-server baselines | session brief | tripwire | shell rewrite of the hash file | hash store outside the user's tree |
| Settings widening | guard ask | tedious | shell write to the settings file | deny shell writes to settings |

The owner picks which rows move up a level. Each change gets a failure-library case.
