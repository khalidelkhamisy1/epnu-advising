# Cache Rules

Four things get called "cache" and they store four different objects:

| Layer | Stores | Key | A miss costs | A hit can be wrong? |
|---|---|---|---|---|
| KV cache | attention state for one request | position in the request | compute (inside the engine) | no |
| Prefix cache | that state kept after the request, on a server you run | hash chain over token ids | prefill time | no |
| Prompt cache | the vendor's prefix cache, billed | exact rendered prefix up to a marker | money (write premium, then full price) | no |
| Response cache | finished answers | exact request bytes, or embedding similarity | a model call | exact: no. similarity: **yes** |

The first three are exact-match and correctness-neutral: a miss costs money and latency, never a wrong answer.
Rules 1-8 are for anyone calling a hosted model (agent CLIs included); 9-10 for teams that run their own
serving engine or add a response cache.

1. **Stable first, variable last, marker on the boundary.** Order every request: tool definitions, system
   rules, long reference text, history, then the new question. Put the cache marker on the last stable block.
   *Why:* reuse needs an identical prefix; one timestamp, request id or user name near the top invalidates
   every block after it.
2. **Know what silently rewrites the prefix.** Reordered or edited tool definitions, connecting or dropping a
   tool server, toggling search/citations/thinking/tool choice, changing effort (on some platforms), switching
   model, compacting or summarizing history, and pausing longer than the cache lifetime. Set these at the start
   and leave them while a task runs.
   *Why:* each one turns the next cheap read into a full-price write of the whole context.
3. **Trim in place, do not summarize.** To shrink history, cut old tool outputs where they are, keeping the
   earlier bytes identical; summarize only at a natural break, and say what to keep.
   *Why:* a summary rewrites the prefix, so the next call pays for every token cold.
4. **A cheaper model starts cold.** Cache entries belong to one model. Hand a long session to a cheaper model
   only with a short handoff, not the whole history.
   *Why:* routing to the cheap model re-reads the full history at its full input price.
5. **Below the minimum, nothing is cached and nothing says so.** Check the usage counters on the second call:
   write on call 1, read on call 2. Both zero = the prefix was under the model's minimum cacheable length.
   *Why:* the request succeeds either way; only the counters show the cache never worked.
6. **Mind the lookback.** A read finds only an entry that an earlier call wrote at a marker, within a limited
   number of blocks back (one vendor: 20). Add markers in long conversations so the last write stays in range.
   *Why:* past the lookback window the hits stop without an error.
7. **Find the divergence on what was sent, not on what you logged.** Diff the rendered prompts
   (`scripts/prefix_diff.py`), or the token ids when you have the tokenizer, and read the few characters around
   the first difference.
   *Why:* a default system prompt, a start token, a trailing newline or a re-serialized tool list are invisible
   in pre-render logs and break the match.
8. **Resume cold sessions on purpose.** After a pause longer than the cache lifetime, a big session costs a
   full cache write on the next turn. Continue only if the next task needs that history; otherwise write a
   one-line handoff, clear, and start small.
   *Why:* one short question to a cold 100k-token session pays for the whole 100k at the write premium.
9. **(Own engine) Prefix caching saves prefill only.** Measure it on your traffic: decode time does not change,
   hashing costs something, and fully unique prompts can run slower with it on. Retrieved chunks in a different
   order share nothing under a chain hash; per-tenant salt trades hit rate for isolation.
   *Why:* crediting the whole speed-up to the cache overstates it, and mixed traffic evicts the long prefixes that
   mattered most.
10. **A similarity response cache can return a wrong answer with a success status.** "X" and "not X", or two
    plans that differ in one value, score almost the same. Use it only where a near-miss answer is harmless;
    measure the exact byte-identical repeat rate first and prefer an exact-match response cache.
    *Why:* no threshold separates a paraphrase from a negation; the cache checks similarity, never correctness.

**Will not do:** make a cold cache warm. When the prefix truly changed, the full price is the price.
