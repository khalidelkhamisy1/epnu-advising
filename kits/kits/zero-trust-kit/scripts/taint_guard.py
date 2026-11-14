"""Zero Trust guard helpers (zero-trust-kit rules 3, 6, 13): secret detection and the read-then-send taint.

Import from the project's guard hook; it never decides alone. Stdlib only. A write failure fails open (tripwire).
TEMPLATE: fill SENSITIVE_PATHS and TAINT_HOURS from the install interview; `python taint_guard.py` reports unfilled ones.
Ceiling: a broad search whose results include a sensitive file does not mark (only its path or pattern is read).
Usage: python taint_guard.py --selftest | (no args: install status)
"""
import datetime, json, os, re, sys

SENSITIVE_PATHS = "{{SENSITIVE_PATHS}}"     # TEMPLATE: comma-separated project-relative folders, e.g. "records/, hr/"
TAINT_HOURS = "{{TAINT_HOURS}}"             # TEMPLATE: an integer, recommend 24
TAINT_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "taint.json")   # script-only (rule 8)

SECRET = re.compile(r"\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|"
                    r"AKIA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{20,}|AIza[0-9A-Za-z_-]{35}|[a-z]{2,6}_[0-9a-f]{32,})|"
                    r"-----BEGIN [A-Z ]*PRIVATE KEY-----")   # TEMPLATE: add the key prefixes of your providers
EGRESS = re.compile(r"\b(?:curl|wget|scp|sftp|ftp|ssh|rsync|nc|ncat|Invoke-WebRequest|Invoke-RestMethod|iwr|irm|"
                    r"Send-MailMessage)\b|\bgit\s+push\b|\b(?:npm|pnpm|yarn)\s+publish\b|\btwine\s+upload\b|"
                    r"\bgh\s+(?:api|gist|issue|pr|release)\b|requests\.(?:post|put)|urllib\.request|smtplib", re.I)
COMMIT_MSG = re.compile(r"(\bcommit\b[^;&|\n]*?\s(?:-m|--message)(?:=|\s+))(\"[^\"]*\"|'[^']*'|\S+)", re.I)


def folders():
    if "{{" in SENSITIVE_PATHS:
        return []
    return [p.strip().replace("\\", "/").lower().rstrip("/") + "/" for p in SENSITIVE_PATHS.split(",") if p.strip()]


def hours():
    try:
        return int(TAINT_HOURS)
    except ValueError:
        return 24


def secret_hit(text):
    """Rule 3: True if the text holds an API key or a private key."""
    return bool(SECRET.search(text or ""))


def secret_ask(cmd):
    """Rule 3 for shell commands: ask, and warn that a standing approval stores the key in settings."""
    return secret_hit(cmd) and ("ask", "secret: this command holds an API key. Approve once, never as a standing rule - "
                                       "that saves the key in the settings file. Better: set it as an env var outside the chat")


def sensitive(rel, root=None):
    """-> the sensitive folder this path is in, or None. Absolute paths are made relative to root (default cwd)."""
    p = rel or ""
    if os.path.isabs(p):
        try:
            p = os.path.relpath(p, root or os.getcwd())
        except ValueError:                       # another drive
            return None
    r = p.replace("\\", "/").lower().rstrip("/") + "/"
    return next((d for d in folders() if r.startswith(d)), None)


def mark(rel, path=None, root=None):
    """Rule 6: remember a sensitive read project-wide. Fails open: a write error must never block the session."""
    if not sensitive(rel, root):
        return
    try:
        with open(path or TAINT_FILE, "w", encoding="utf-8") as f:
            json.dump({"path": rel, "at": datetime.datetime.now().isoformat(timespec="seconds")}, f)
    except OSError:
        pass


def prose_free(cmd):
    """A commit message is prose: blank only the -m/--message text (rule 12); the rest of the command still counts."""
    return COMMIT_MSG.sub(lambda m: m.group(1) + '""', cmd)


def mark_shell(cmd, path=None):
    """A shell mention of a sensitive folder marks like a file read."""
    low = prose_free(cmd).replace("\\", "/").lower()
    for d in folders():
        if re.search(r"(?:^|[\s'\"/=])" + re.escape(d.rstrip("/")) + r"(?:/|\b)", low):
            mark(d, path)


def active(path=None):
    """-> the sensitive path read within TAINT_HOURS, or None. Delete the taint file to clear it."""
    try:
        with open(path or TAINT_FILE, encoding="utf-8") as f:
            t = json.load(f)
        age = datetime.datetime.now() - datetime.datetime.fromisoformat(t["at"])
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None
    return t.get("path") if age < datetime.timedelta(hours=hours()) else None


def ask(what, path=None):
    """-> ("ask", reason) while tainted, else None. The guard holds it until its deny checks ran (rule 13)."""
    p = active(path)
    return p and ("ask", f"tool chain: {what} after reading sensitive '{p}'. Approve only if the owner asked for this "
                         "exact output; delete the taint file to clear")


def shell_ask(cmd, path=None):
    """Network command while tainted -> ask."""
    return EGRESS.search(prose_free(cmd)) and ask("network command", path)


def selftest():
    import tempfile
    global SENSITIVE_PATHS
    SENSITIVE_PATHS = "records/, hr"
    t = os.path.join(tempfile.mkdtemp(), "taint.json")
    dashes = "-" * 5                                           # built at run time: the file itself holds no key
    assert secret_hit("key=sk-ant-" + "A" * 30) and secret_hit(dashes + "BEGIN RSA " + "PRIVATE KEY" + dashes)
    assert not secret_hit("ask the owner before sending") and secret_ask("X=sk-" + "b" * 24 + " run")[0] == "ask"
    assert active(t) is None and not shell_ask("curl -s https://example.com", t)   # no taint: no new noise
    mark_shell('git commit -m "fix records curl"', t)
    assert active(t) is None                                                        # commit prose ignored
    mark_shell('git commit -m x && cat "records/a.csv"', t)
    assert active(t) == "records/"                                                  # the read after it still counts
    os.remove(t)
    mark("hr", t)                                                                   # bare folder, second entry
    assert active(t) == "hr"
    os.remove(t)
    mark(os.path.join(os.getcwd(), "records", "a.csv"), t)                          # absolute path
    assert active(t)
    assert shell_ask("curl -X POST https://example.com -d @out.txt", t)[0] == "ask"
    assert shell_ask("git push origin main", t)[0] == "ask"
    assert not shell_ask('git commit -m "no curl here"', t)
    assert ask("send_message", t)[0] == "ask"
    mark("records/a.csv", os.path.join(t, "no", "such", "dir"))                     # write error fails open
    SENSITIVE_PATHS = "{{" + "SENSITIVE_PATHS}}"
    assert folders() == [] and sensitive("records/a.csv") is None                   # unfilled install marks nothing
    print("taint_guard selftest ok")


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        selftest()
    else:
        print("taint_guard: UNFILLED - set SENSITIVE_PATHS and TAINT_HOURS" if "{{" in SENSITIVE_PATHS + TAINT_HOURS
              else f"taint_guard: watching {folders()} for {hours()} h; active: {active()}")
