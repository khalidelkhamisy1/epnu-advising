# Cold-resume check (TEMPLATE)

TEMPLATE: add this to the project's session-start hook or brief script. Fill the placeholders in Phase 3.

When a session resumes, the tool's session-start event may carry: whether the prompt cache likely expired, the
context size in tokens, and an estimated cache-write cost. Read them from the hook's stdin (JSON).

Rule (CACHE-RULES 8): if the cache likely expired AND the context is at least `{{COLD_CACHE_TOKENS}}` tokens,
print one line into the brief:

    CACHE COLD: resuming <N> tokens rewrites the cache (about $<cost>). Unless the next task needs this
    history: write a handoff line to {{HANDOFF_FILE}}, then {{CLEAR_CMD}}.

Python sketch (stdlib):

```python
import json, sys
event = {} if sys.stdin.isatty() else json.loads(sys.stdin.read() or "{}")
if event.get("prompt_cache_likely_expired") and event.get("context_tokens", 0) >= {{COLD_CACHE_TOKENS}}:
    print(f"CACHE COLD: resuming {event['context_tokens']:,} tokens rewrites the cache "
          f"(about ${event.get('estimated_cache_write_usd', 0):.2f}). Unless the next task needs this "
          "history: write a handoff line to {{HANDOFF_FILE}}, then {{CLEAR_CMD}}.")
```

If the tool's event has no such fields, skip this check and say so; do not guess the cache state from timestamps.
