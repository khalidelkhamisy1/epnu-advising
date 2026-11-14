<!-- TEMPLATE: merge into the agent's settings; never replace existing hooks. -->
Deny edits on raw (path rules apply to Edit/Read tool rules only; a Write path rule is accepted and never used):
  "permissions": { "deny": ["Edit(/{{RAW_DIR}}/**)"] }

Post-edit hook (matcher Edit|Write): if the edited path is under {{WIKI_DIR}}, run `python wiki_lint.py lint`,
print problems to stderr and exit 2. The edit is not undone; the text reaches the agent, which fixes the page.

Session-start hook (matcher startup|resume|clear|compact): print {{HOT_FILE}}, then `python wiki_lint.py status`.
Exit 0 always; a crash never blocks the session.
