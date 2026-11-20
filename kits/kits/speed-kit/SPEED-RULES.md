# Speed Rules

An app feels fast with one tester and ten rows; it slows down when real users and thousands of rows arrive.
Build and review for the real load, never more. Full detail and examples: `skill/SKILL.md`.

**Tiers** (choose by the biggest growing table and freshness needs, not today's user count; when unsure, the smaller):
S = under 1,000 users, biggest table under 100k rows, free tier. M = 1,000-50,000 users, 100k-5M rows.
L = 50,000+ users, millions of rows. The S column is the baseline for every project; M and L add to it.

1. **Right-size first.** Read the stack, the schema and the real row counts, then ask the user only what the code
   cannot answer (users, biggest table, freshness, images, budget). Save the answers as a profile in the rules file.
   *Why:* a 50-user app does not need a shared cache; a 50k-user app cannot live without indexes.
2. **Index every foreign key and every filtered, sorted or RLS column, in a migration.** The database does not
   index foreign keys on its own; a filter + sort pattern gets one composite index in that order.
   *Why:* without an index every lookup scans the whole table: invisible at 100 rows, painful at 100k.
3. **No query per row.** Related rows come in one query (join, nested select, `in(...)` batch, one server function),
   on the server and in the UI. *Why:* N+1 turns one page view into a hundred round trips.
4. **Every list has a server-enforced limit and a stable order** (a unique tie-breaker). Offset is fine for small
   admin tables; feeds and big tables use keyset pagination from tier M. Filter and search on the server.
   *Why:* an unbounded list grows every day, and an unstable order repeats or drops rows between pages.
5. **Select only the columns the page shows.** *Why:* wide rows and large text columns cost bandwidth on every poll.
6. **Never serve the original image.** Resize and compress on upload, serve the displayed size, set width and
   height, lazy-load below the fold, never the main image. *Why:* one phone photo outweighs the whole page.
7. **Cache by data type, each with an invalidation path.** Static: long. Public, changing: short. Per-user: client
   cache only. Money, stock, chat: not cached. *Why:* wrong caching shows stale or another user's data.
8. **Every async view has loading, empty and error states, and independent requests run in parallel.**
   *Why:* a blank screen feels broken even when the data takes the same time.
9. **Evidence before and after.** Read the code before calling it slow; measure (row counts, the database's own
   performance advisor, query plans, the Network tab) and report before -> after.
   *Why:* a guessed bottleneck gets fixed while the real one stays.
10. **Never trade behaviour or security for speed.** Same rows, order and permissions; ask before a new
    dependency, a paid service or a schema change beyond indexes. *Why:* a faster page that leaks a row is a bug.

**Will not do:** block work. `scripts/speed_check.py` is advisory; an audit reports and waits for the user.
