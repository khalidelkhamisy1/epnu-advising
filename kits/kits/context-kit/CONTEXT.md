# Context Rules

**Join before the model asks. Code groups, the model only words it. Generated context is read-only.**

An agent's answer is bounded by what it knows before it acts. Connecting the agent to every system gives it
access; it does not give it context. Two failures follow: the model joins raw results from separate sources at
answer time, and the memory recalls every fact while missing the shape the facts form together.

1. **Precompute the joins.** Resolve how records, people, decisions and notes relate before any question:
   derived notes over raw sources, a link graph, a short brief at session start. The agent reads joined context,
   not five raw tool results to reconcile.
   *Why:* joining at answer time burns tokens on every query and gets the join wrong in ways nobody sees.
2. **Retrieval cannot return what was never stored.** A pattern that spans records ("three blockers, one root
   cause") is in no single record. Find it with a step that analyses the stored facts as a structure, and write
   the result down as its own note: an observation.
   *Why:* a better ranker or more results still return facts one at a time.
3. **Group by structure, not by similarity.** A fact is a link between two things; its signature is the pair.
   Records that share a signature are joined; connected components are the clusters. No embeddings in the
   grouping step (`scripts/observe.py`).
   *Why:* similarity clusters everything "about the same topic"; shared pairs follow the actual chain, even
   across records that share no name end to end.
4. **The model only words the cluster.** It gets the cluster's records and evidence lines and writes one
   summary line, saying nothing the evidence does not state. Which records belong together is decided by code.
   *Why:* a model that both groups and narrates can invent the pattern it then describes.
5. **Observations are read-only and follow the evidence.** Same evidence keeps the summary; changed evidence
   resets it for rewriting; a cluster that no longer forms is marked superseded, never deleted. Guard the folder
   against hand edits.
   *Why:* a hand-edited observation becomes an opinion with a citation.
6. **Pick the record grain on purpose.** One record = one event (a log entry, a status update, a message), not a
   whole day or file. A daily file joins unrelated work done the same day.
   *Why:* too coarse a grain glues unrelated topics; too fine loses the link between a fact and its context.
7. **Skip boilerplate facts.** Frontmatter source lists, navigation lines made only of links, and pairs that
   appear in a large share of all records are not patterns.
   *Why:* they join every record to every other and collapse the graph into one cluster.
8. **One context layer carries the permissions.** When context flows through one shared layer, it keeps each
   source's access rules (a reader who cannot open the source cannot read it through the layer) and screens
   tool results for injected instructions.
   *Why:* access checks bolted on per integration drift apart; one layer is one place to get them right.

**Will not do:** invent a pattern the records do not support. Few links in the records = few observations;
that is a signal to write better-linked records, not to loosen the grouping.
