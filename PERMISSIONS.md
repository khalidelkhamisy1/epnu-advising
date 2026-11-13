# Permission Lanes

| Lane | Rule | Actions | Enforced by |
|---|---|---|---|
| Free | runs without asking, always traced | read, search, run checks, edit `web/`, `harness/`, `supabase/migrations/` files locally, local build/test, read-only SQL (`select`) | default permissions; `harness/guard.py` allows `select`-only SQL |
| Approval | the user says yes first, every time | spawn agents, apply a migration, any SQL that writes, import data to Supabase, create the TA password sheet, `git push`, deploy (`vercel`), install a package, send anything | `.claude/settings.json` `permissions.ask` + `guard.py` returns `ask`; taint guard asks on network commands after a sensitive read |
| Closed | never, whatever the reason; the user does it by hand | edit/delete `sources/raw/`, `drop`/`truncate` on the live database, `delete` without `where`, commit/force-add `data/`, `private/`, `sources/`, put a secret key in a file, force-push | `guard.py` returns `deny`; `.gitignore`; gate secret check |

A closed lane is not a high threshold. Moving an action out of it is a decision the user records in memory.

Note: in *bypass permissions* mode Claude Code skips `ask` rules; the `deny` decisions from `guard.py` still apply.
Run normal or auto mode while working on this project so the approval lane works.
