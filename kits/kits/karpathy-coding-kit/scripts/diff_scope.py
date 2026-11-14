"""Diff scope check (CODING-RULES 7-9): files changed outside the plan, and lines changed only in whitespace.

Usage: python diff_scope.py --allow <path> [--allow <path> ...] [--repo DIR] [--base REF]
       python diff_scope.py --selftest
An --allow entry ending in / allows a whole folder. With no --allow, only the whitespace check runs.
Exit 1 on a finding; any git or decode error prints a note and exits 0 (never blocks the session).
"""
import argparse
import subprocess
import sys


def git(repo, *args):
    # quotepath off: non-ASCII names come back as text, not octal escapes; utf-8 so Arabic content never crashes
    return subprocess.run(["git", "-C", repo, "-c", "core.quotepath=off", *args], capture_output=True,
                          encoding="utf-8", errors="replace", check=True).stdout


def changed_files(repo, base):
    out = git(repo, "diff", "--name-only", base)
    new = git(repo, "ls-files", "--others", "--exclude-standard", "--full-name")  # new files are not in git diff
    return [f for f in (out + new).split("\n") if f]


def norm(path):
    path = path.replace("\\", "/")
    return path[2:] if path.startswith("./") else path


def outside(files, allow):
    allow = [norm(a) for a in allow]

    def ok(f):
        return any(f == a or (a.endswith("/") and f.startswith(a)) for a in allow)
    return [f for f in files if not ok(f)]


def whitespace_only(diff):
    """Added lines equal to a removed line of the same hunk except for whitespace -> [(file, line text)]."""
    hits, current, header, minus = [], None, False, []
    for line in diff.split("\n"):
        if line.startswith("diff --git "):
            header, minus = True, []
        elif line.startswith("@@"):
            header, minus = False, []
        elif header:
            if line.startswith("+++ "):
                current = (line[6:] if line.startswith("+++ b/") else line[4:]).rstrip("\t")  # git tabs names with spaces
        elif line.startswith("-"):
            minus.append(line[1:])
        elif line.startswith("+"):
            new = line[1:]
            squeezed = "".join(new.split())
            match = next((o for o in minus if o != new and o.lstrip() != new.lstrip()   # re-indent is not format-only
                          and "".join(o.split()) == squeezed), None)
            if match is not None:
                minus.remove(match)
                hits.append((current, new.strip()))
    return hits


def report(files, allow, diff):
    bad = outside(files, allow) if allow else []
    ws = whitespace_only(diff)
    for f in bad:
        print(f"OUTSIDE PLAN  {f}")
    for f, text in ws:
        print(f"FORMAT ONLY   {f}: {text[:70]}")
    if not bad and not ws:
        print(f"ok  {len(files)} changed file(s), all in scope, no format-only lines")
    return bool(bad or ws)


def selftest():
    diff = "\n".join([
        "diff --git a/app/widget.py b/app/widget.py", "--- a/app/widget.py", "+++ b/app/widget.py",
        "@@ -3 +3 @@", "-x = 1", "+x = 2",
        "@@ -9,2 +9 @@", "-a = 0", "-def f(a,b):", "+def f(a, b):",
        "diff --git a/docs/item_x.md b/docs/item_x.md", "--- a/docs/item_x.md", "+++ b/docs/item_x.md",
        "@@ -1 +1 @@", "--- old rule", "++++ new rule",
    ])
    files = ["app/widget.py", "app/other.py", "docs/item_x.md"]
    assert outside(files, ["app\\widget.py", "./docs/"]) == ["app/other.py"]
    assert whitespace_only(diff) == [("app/widget.py", "def f(a, b):")], whitespace_only(diff)
    assert whitespace_only("diff --git a/w b/w\n+++ b/w\n@@ -1 +1 @@\n-x = 1\r\n+x = 1") == [("w", "x = 1")]
    assert whitespace_only("diff --git a/a b/a\n+++ b/a b.py\t\n@@ -1 +1 @@\n-f(a,b)\n+f(a, b)") == [("a b.py", "f(a, b)")]
    assert whitespace_only("diff --git a/w b/w\n+++ b/w\n@@ -1 +1 @@\n-x = 1\n+    x = 1") == []        # wrapped in a block
    print("selftest ok")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--allow", action="append", default=[])
    p.add_argument("--repo", default=".")
    p.add_argument("--base", default="HEAD")
    p.add_argument("--selftest", action="store_true")
    a = p.parse_args()
    if a.selftest:
        return selftest()
    try:
        files, diff = changed_files(a.repo, a.base), git(a.repo, "diff", "-U0", a.base)
    except Exception as e:  # never block the session
        print(f"diff_scope: git not readable ({e}); skipped")
        return
    sys.exit(1 if report(files, a.allow, diff) else 0)


if __name__ == "__main__":
    main()
