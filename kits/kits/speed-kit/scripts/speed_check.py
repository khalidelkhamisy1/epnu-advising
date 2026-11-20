"""Speed check (SPEED-RULES 1-3): the deterministic part of a speed audit. Read-only, advisory, stdlib only.

  fk_no_index      a foreign-key column whose table has no index starting with that column (Postgres does not
                   index FKs on its own). Reads every migration in order: create table, alter table add column,
                   create index, primary key / unique (they make an index).
  list_no_limit    a client query on a growing table (it has a created_at/sent_at-style timestamp) with no limit,
                   range, single row, head count, or equality filter on its primary key.
  select_star      select("*") on a client query.
  query_in_loop    a client query inside .map(async ...) or a for loop: one round trip per row (N+1).
  img_no_size      an <img> without width and height (layout jumps) - plain <img> only.
Output: one line per finding `file:line: check: message`, then a count. Exit 0 always (advisory), 2 on bad usage.
TEMPLATE: set MIGRATIONS, CLIENT_DIRS and CLIENT_EXT to the project's schema folder and client code.
Usage: python speed_check.py [ROOT]   |   python speed_check.py --selftest
"""
import glob, os, re, sys, tempfile

MIGRATIONS = "supabase/migrations/*.sql"        # TEMPLATE: the project's ordered migration files
CLIENT_DIRS = ("web/src",)                      # TEMPLATE: folders with client data-fetching code
CLIENT_EXT = (".ts", ".tsx", ".js", ".jsx")
GROWS = re.compile(r"\b(created_at|sent_at|inserted_at|logged_at)\b")   # a timestamped table keeps growing
BOUNDED = re.compile(r"\.(limit|range|single|maybeSingle)\(|head:\s*true")


def strip_sql(sql):
    keep = lambda m: "\n" * m.group(0).count("\n")              # same line numbers as the file  # noqa: E731
    sql = re.sub(r"\$(\w*)\$.*?\$\1\$", keep, sql, flags=re.S)   # function bodies
    sql = re.sub(r"--[^\n]*", "", sql)
    return re.sub(r"/\*.*?\*/", keep, sql, flags=re.S)


def split_top(body):
    """Split a create-table body on commas that are not inside parentheses."""
    out, depth, cur = [], 0, ""
    for ch in body:
        depth += (ch == "(") - (ch == ")")
        if ch == "," and depth == 0:
            out.append(cur)
            cur = ""
        else:
            cur += ch
    return out + [cur]


def name(t):
    return t.strip().strip('"').split(".")[-1].strip('"').lower()


def schema(paths):
    """-> fks {(table, col): (file, line)}, indexed {table: set(leading cols)}, grows {table}, pk {table: col}."""
    fks, indexed, grows, pk = {}, {}, set(), {}
    for path in paths:
        raw = open(path, encoding="utf-8", errors="replace").read()
        sql = strip_sql(raw)
        at = lambda pos: sql.count("\n", 0, pos) + 1  # noqa: E731
        for m in re.finditer(r"create\s+table\s+(?:if\s+not\s+exists\s+)?([\w.\"]+)\s*\(", sql, re.I):
            t, i, depth = name(m.group(1)), m.end(), 1
            j = i
            while j < len(sql) and depth:
                depth += (sql[j] == "(") - (sql[j] == ")")
                j += 1
            off = i
            for item in split_top(sql[i:j - 1]):
                pos, off = off + len(item) - len(item.lstrip()), off + len(item) + 1
                it = item.strip()
                low = it.lower()
                if not it:
                    continue
                cm = re.match(r"(?:constraint\s+\w+\s+)?(primary\s+key|unique|foreign\s+key)\s*\(([^)]*)\)", low)
                if cm:
                    cols = [c.strip().strip('"') for c in cm.group(2).split(",")]
                    if cm.group(1).startswith("foreign"):
                        fks.setdefault((t, cols[0]), (path, at(pos)))
                    else:
                        indexed.setdefault(t, set()).add(cols[0])
                        if cm.group(1).startswith("primary"):
                            pk[t] = cols[0]
                    continue
                if low.split()[0] in ("check", "exclude", "constraint", "like"):
                    continue
                col = it.split()[0].strip('"').lower()
                if GROWS.search(col):
                    grows.add(t)
                if re.search(r"\bprimary\s+key\b", low):
                    indexed.setdefault(t, set()).add(col)
                    pk[t] = col
                elif re.search(r"\bunique\b", low):
                    indexed.setdefault(t, set()).add(col)
                if re.search(r"\breferences\b", low):
                    fks.setdefault((t, col), (path, at(pos)))
        for m in re.finditer(r"alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?([\w.\"]+)\s+(.*?);", sql, re.I | re.S):
            t = name(m.group(1))
            for am in re.finditer(r"add\s+column\s+(?:if\s+not\s+exists\s+)?(\"?\w+\"?)([^,]*)", m.group(2), re.I):
                col, rest = am.group(1).strip('"').lower(), am.group(2).lower()
                if GROWS.search(col):
                    grows.add(t)
                if "references" in rest:
                    fks.setdefault((t, col), (path, at(m.start(2) + am.start())))
                if "unique" in rest or "primary key" in rest:
                    indexed.setdefault(t, set()).add(col)
            for cm in re.finditer(r"add\s+(?:constraint\s+\w+\s+)?(primary\s+key|unique|foreign\s+key)\s*\(([^)]*)\)",
                                  m.group(2), re.I):
                cols = [c.strip().strip('"').lower() for c in cm.group(2).split(",")]
                if cm.group(1).lower().startswith("foreign"):
                    fks.setdefault((t, cols[0]), (path, at(m.start(2) + cm.start())))
                else:
                    indexed.setdefault(t, set()).add(cols[0])
        for m in re.finditer(r"create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(?:\w+\s+)?"
                             r"on\s+(?:only\s+)?([\w.\"]+)\s*(?:using\s+\w+\s*)?\(\s*\"?(\w+)", sql, re.I):
            indexed.setdefault(name(m.group(1)), set()).add(m.group(2).lower())
        for m in re.finditer(r"drop\s+table\s+(?:if\s+exists\s+)?([\w.\"]+)", sql, re.I):
            t = name(m.group(1))
            indexed.pop(t, None)
            for k in [k for k in fks if k[0] == t]:
                fks.pop(k)
    return fks, indexed, grows, pk


def client_findings(root, grows, pk):
    out = []
    for d in CLIENT_DIRS:
        for path in glob.glob(os.path.join(root, d, "**", "*"), recursive=True):
            if not path.endswith(CLIENT_EXT):
                continue
            src = open(path, encoding="utf-8", errors="replace").read()
            rel = os.path.relpath(path, root).replace(os.sep, "/")
            ln = lambda i: src.count("\n", 0, i) + 1  # noqa: E731
            for m in re.finditer(r"\.from\(\s*[\"'`](\w+)[\"'`]\s*\)", src):
                t, chain = m.group(1).lower(), src[m.end():m.end() + 700]
                chain = re.split(r";|\n\s*\n|\bconst\b|\blet\b|\breturn\b", chain)[0]
                if ".select(" not in chain:
                    continue
                if re.search(r"\.select\(\s*[\"'`]\*[\"'`]", chain):
                    out.append(f"{rel}:{ln(m.start())}: select_star: {t}: select(\"*\") - fetch only the columns the page shows")
                key = pk.get(t, "id")
                if t in grows and not BOUNDED.search(chain) and not re.search(
                        rf"\.eq\(\s*[\"'`]{key}[\"'`]", chain):
                    out.append(f"{rel}:{ln(m.start())}: list_no_limit: {t} grows (timestamped) and this query has no "
                               "limit/range - it returns every matching row")
            for m in re.finditer(r"\.map\(\s*async\b|\bfor\s*\(", src):
                body = src[m.end():m.end() + 400]
                q = re.search(r"\.(from|rpc)\(", body)
                if q and "await" in body[:q.start() + 1] or (q and "map(async" in m.group(0).replace(" ", "")):
                    out.append(f"{rel}:{ln(m.start())}: query_in_loop: a query runs per item (N+1) - fetch the rows "
                               "in one query (in(...), a join, or one function)")
            for m in re.finditer(r"<img\b[^>]*>", src):
                tag = m.group(0)
                if not (re.search(r"\bwidth=", tag) and re.search(r"\bheight=", tag)):
                    out.append(f"{rel}:{ln(m.start())}: img_no_size: <img> without width and height - the layout jumps")
    return out


def run(root):
    fks, indexed, grows, pk = schema(sorted(glob.glob(os.path.join(root, MIGRATIONS))))
    out = []
    for (t, col), (path, line) in sorted(fks.items()):
        if col not in indexed.get(t, set()):
            rel = os.path.relpath(path, root).replace(os.sep, "/")
            out.append(f"{rel}:{line}: fk_no_index: {t}.{col} references another table and has no index starting "
                       f"with it{' (table grows)' if t in grows else ''}")
    return out + client_findings(root, grows, pk)


def main(argv):
    root = os.path.abspath(argv[0] if argv else os.getcwd())
    found = run(root)
    print("\n".join(found))
    print(f"SPEED: {len(found)} advisory finding(s)")
    return 0


def selftest():
    d = tempfile.mkdtemp()
    os.makedirs(os.path.join(d, "supabase", "migrations"))
    os.makedirs(os.path.join(d, "web", "src"))
    open(os.path.join(d, "supabase", "migrations", "0001.sql"), "w").write(
        "create table public.widgets (id uuid primary key, owner uuid references owners(id), kind text);\n"
        "create table items (id bigint primary key, widget_id uuid not null references widgets(id) on delete cascade,\n"
        "  created_at timestamptz default now(), note text, unique (note));\n"
        "create function f() returns void language plpgsql as $$ begin create table x (a int references y); end $$;\n")
    open(os.path.join(d, "supabase", "migrations", "0002.sql"), "w").write(
        "create index if not exists widgets_owner_idx on public.widgets (owner);\n"
        "alter table items add column acme_id uuid references acme(id);\n")
    open(os.path.join(d, "web", "src", "a.tsx"), "w").write(
        'const a = await supabase.from("items").select("*").order("created_at");\n'
        'const b = await supabase.from("items").select("id").limit(20);\n'
        'const c = await supabase.from("items").select("id").eq("id", x).single();\n'
        'const d = await supabase.from("widgets").select("id");\n'
        'await Promise.all(ids.map(async (i) => supabase.from("items").select("id").eq("widget_id", i)));\n'
        '<img src="/a.webp" alt="" />  <img src="/b.webp" width={4} height={4} />\n')
    found = run(d)
    checks = sorted(f.split(": ")[1] for f in found)
    assert checks == ["fk_no_index", "fk_no_index", "img_no_size", "list_no_limit", "list_no_limit",
                      "query_in_loop", "select_star"], found
    assert any("items.widget_id" in f and "(table grows)" in f for f in found), found
    assert any("items.acme_id" in f for f in found) and not any("widgets.owner" in f for f in found), found
    assert not any("x.a" in f for f in found), found                         # function bodies are skipped
    assert sum("list_no_limit" in f for f in found) == 2, found              # line 1 and the map loop, not b/c/d
    print("speed_check selftest ok")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.exit(main(sys.argv[1:]))
    except Exception as e:  # advisory: a crash never blocks anyone
        print(f"speed_check error (skipped): {e!r}", file=sys.stderr)
        sys.exit(0)
