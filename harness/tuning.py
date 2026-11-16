#!/usr/bin/env python3
"""Harness tuning hook: give the agent what it would spend turns finding, and tell it when it is burning turns.
Additive only: nudges, never a block. Stdlib only. A crash never blocks the session.

  env_line()        one line for the session-start brief: OS, tool versions, free disk. ENV_BUDGET s, never raises.
  PostToolUse hook  reads the tool event on stdin, prints at most one nudge as additionalContext:
     spiral   the same shell command run SPIRAL_CAP times with no file edit in between -> stop re-checking
     output   a tool response over OUTPUT_CAP bytes -> narrow the next call
  Every nudge is one JSON row in STATE_DIR/tuning.jsonl (kept, never summarized: rule 6).
Usage: python tuning.py            (hook, event on stdin)
       python tuning.py --env      (print the snapshot line)
       python tuning.py --selftest
"""
# Installed from kits/kits/harness-tuning-kit (2026-11-16). Local change: commands are kept only as hashes in the
# state file and long digit runs are masked in trace rows (CLAUDE.md: no national ID / phone in logs).
import hashlib, json, os, platform, re, shutil, subprocess, sys, tempfile, time


def _fill(value, default):
    """An unfilled {{...}} value falls back to the default, so --selftest runs before Phase 3."""
    return default if value.startswith("{{") else value


ROOT = os.path.abspath(os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd())
STATE_DIR = os.environ.get("HARNESS_STATE_DIR") or os.path.join(ROOT, _fill(".harness-state", ".harness-state"))   # git-ignored folder for hook state
TOOLS = tuple(_fill("python,node,npm,git", "python,git").split(","))            # versions the brief prints
SPIRAL_CAP = int(_fill("3", "3"))           # identical runs with no edit between = spiral
OUTPUT_CAP = int(_fill("30000", "30000"))  # bytes of one tool response
ENV_BUDGET = 15.0                                        # seconds for the whole snapshot
EDITS = {"Write", "Edit", "MultiEdit", "NotebookEdit"}
SHELLS = {"Bash", "PowerShell"}


def version(exe, timeout):
    path = shutil.which(exe)
    if not path:
        return None
    try:
        r = subprocess.run([path, "--version"], capture_output=True, text=True, timeout=max(timeout, 0.5),
                           encoding="utf-8", errors="replace")
        m = re.search(r"\d+(?:\.\d+)+", (r.stdout or r.stderr))
        return m.group(0) if m else "?"
    except (OSError, subprocess.SubprocessError):
        return "?"


def env_line(root=ROOT, tools=TOOLS, budget=ENV_BUDGET):
    """'Environment (snapshot ...): <os>; cwd <root>; python 3.12.4, node -; free disk 120 GB' (- = not on PATH)."""
    try:
        start, parts = time.monotonic(), []
        for t in (t.strip() for t in tools if t.strip()):
            left = budget - (time.monotonic() - start)
            if left <= 0:
                parts.append(f"{t} (no time)")
                continue
            parts.append(f"{t} {version(t, min(left, 3.0)) or '-'}")
        disk = shutil.disk_usage(root).free // 2**30
        return (f"Environment (snapshot, do not re-discover): {platform.platform(terse=True)}; cwd {root}; "
                + ", ".join(parts) + f"; free disk {disk} GB")
    except Exception as e:
        return f"Environment snapshot failed: {e!r}"


def mask(text):
    """Long digit runs (ID, phone) never reach the trace."""
    return re.sub(r"\d{10,}", "#", str(text))


def log(**row):
    row = {k: mask(v) if isinstance(v, str) else v for k, v in row.items()}
    os.makedirs(STATE_DIR, exist_ok=True)
    with open(os.path.join(STATE_DIR, "tuning.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%S"), **row}, ensure_ascii=False) + "\n")


def _state(session):
    os.makedirs(STATE_DIR, exist_ok=True)
    p = os.path.join(STATE_DIR, "tuning-" + re.sub(r"[^\w-]", "_", str(session or "none"))[:80] + ".json")
    try:
        return p, json.load(open(p, encoding="utf-8"))
    except (OSError, ValueError):
        return p, {"runs": {}}


def nudge(ev):
    """-> message or '' for one PostToolUse event; keeps the per-session run counts."""
    tool, ti, resp = ev.get("tool_name"), ev.get("tool_input") or {}, ev.get("tool_response")
    p, st = _state(ev.get("session_id"))
    msg = ""
    if tool in EDITS:
        st["runs"] = {}
    elif tool in SHELLS:
        cmd = " ".join(str(ti.get("command") or "").split())
        if cmd:
            key = hashlib.sha1(cmd.encode("utf-8", "replace")).hexdigest()[:16]
            n = st["runs"][key] = st["runs"].get(key, 0) + 1
            if n >= SPIRAL_CAP:
                msg = (f"VERIFICATION SPIRAL: this command ran {n} times with no file edit in between ({cmd[:80]}). "
                       "Its answer will not change: stop re-checking, report the result, or change something first.")
                log(check="spiral", runs=n, cmd=cmd[:300])
    size = len(json.dumps(resp, ensure_ascii=False).encode("utf-8")) if resp is not None else 0
    if size > OUTPUT_CAP and not msg and tool not in EDITS:   # an edit's response echoes the file; the model never reads it
        msg = (f"TOOL OUTPUT {size // 1000} KB > {OUTPUT_CAP // 1000} KB cap ({tool}): raw output floods the context. "
               "Narrow the next call (head/tail, grep, a quiet flag, offset+limit) instead of reading it all.")
        log(check="output", tool=tool, bytes=size)
    try:
        json.dump(st, open(p, "w", encoding="utf-8"))
    except OSError:
        pass
    return msg


def main():
    try:
        ev = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
        msg = nudge(ev)
        if msg:
            print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": msg}},
                             ensure_ascii=False))
    except Exception as e:
        try:
            log(check="crash", error=repr(e))
        except Exception:
            pass
    return 0


def selftest():
    global STATE_DIR, SPIRAL_CAP, OUTPUT_CAP
    STATE_DIR, SPIRAL_CAP, OUTPUT_CAP = tempfile.mkdtemp(prefix="tuning-"), 3, 30_000
    run = {"session_id": "s1", "tool_name": "Bash", "tool_input": {"command": "run  check --all"},
           "tool_response": {"stdout": "ok"}}
    assert nudge(run) == "" and nudge(run) == ""
    assert "VERIFICATION SPIRAL" in nudge(dict(run, tool_input={"command": "run check   --all"}))
    assert nudge({"session_id": "s1", "tool_name": "Edit", "tool_input": {"file_path": "a"}}) == ""
    assert nudge(run) == "" and nudge(run) == ""                     # the edit reset the count
    assert nudge(dict(run, session_id="s2")) == ""                   # counts are per session
    big = {"session_id": "s3", "tool_name": "Read", "tool_input": {}, "tool_response": "x" * 30_010}
    assert "TOOL OUTPUT" in nudge(big) and nudge(dict(big, tool_response="x")) == ""
    assert nudge(dict(big, tool_name="Edit")) == ""                  # an edit echoes the file: not output the model reads
    rows = [json.loads(l) for l in open(os.path.join(STATE_DIR, "tuning.jsonl"), encoding="utf-8")]
    assert [r["check"] for r in rows] == ["spiral", "output"], rows
    secret = {"session_id": "s4", "tool_name": "Bash", "tool_input": {"command": "echo 12345678901234"}}
    assert "SPIRAL" in [nudge(secret) for _ in range(3)][-1]          # local: no long digits in trace or state
    assert "12345678901234" not in open(os.path.join(STATE_DIR, "tuning.jsonl"), encoding="utf-8").read()
    assert "12345678901234" not in open(os.path.join(STATE_DIR, "tuning-s4.json"), encoding="utf-8").read()
    line = env_line(tempfile.gettempdir(), tools=("python", "no-such-tool-xyz"), budget=15)
    assert line.startswith("Environment (snapshot") and "no-such-tool-xyz -" in line and "free disk" in line, line
    assert "(no time)" in env_line(tempfile.gettempdir(), tools=("python",), budget=0)
    assert env_line(os.path.join(tempfile.gettempdir(), "no", "such", "dir")).startswith("Environment snapshot failed")
    print("tuning selftest ok")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    if sys.argv[1:] == ["--env"]:
        sys.stdout.reconfigure(encoding="utf-8")
        print(env_line())
        sys.exit(0)
    sys.exit(main())
