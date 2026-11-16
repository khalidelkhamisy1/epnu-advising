"""Command-loop stop (PRINCIPLES 19): after a shell command fails, it compares the failure with the last one of the
same command in this session. Same error twice, or MAX_FAILS failures in a row, -> tells the AI to stop retrying,
classify the failure and write down what was tried. A success of that command resets it. Warns only, never blocks.
Wired in .claude/settings.json: PostToolUse and PostToolUseFailure, matcher Bash|PowerShell.
Commands and errors are stored only as hashes in the temp folder.
Usage: python harness/command_loop.py < event.json   |   python harness/command_loop.py --selftest
"""
import hashlib, json, os, re, sys, tempfile

MAX_FAILS = 3                                 # same cap as hook.py (approved in design)


def trace(**row):
    """One masked row in .harness-state/tuning.jsonl (harness-tuning-kit rule 6); never raises."""
    try:
        import tuning
        tuning.log(**row)
    except Exception:
        pass
SHELLS = ("Bash", "PowerShell", "Shell", "run_shell_command")


def h(text):
    return hashlib.sha1(text.encode("utf-8", "replace")).hexdigest()[:16]


def norm_error(err):
    """Same failure = same error tail once durations and long numbers (ids, timestamps) are masked; codes stay."""
    err = re.sub(r"\d+(\.\d+)?\s*(ms|s|sec|seconds|min)\b|\d{5,}", "#", str(err or ""))
    return re.sub(r"\s+", " ", err)[-400:].strip()


def failure(ev):
    """The error text if this event is a failed command, else None."""
    if ev.get("hook_event_name") == "PostToolUseFailure" or ev.get("error"):
        return str(ev.get("error") or "failed")
    tr = ev.get("tool_response")
    if isinstance(tr, dict):
        code = next((tr[k] for k in ("exitCode", "exit_code", "returncode") if k in tr), 0)
        if code not in (0, None) or tr.get("is_error"):
            return f"exit {code}: {tr.get('stderr') or tr.get('stdout') or ''}"
    return None


def record(session, command, err, state_dir=None):
    """Update this command's streak. Returns (fails in a row, same error in a row); err None = success."""
    sid = re.sub(r"\W", "", session or "nosession")
    state = os.path.join(state_dir or tempfile.gettempdir(), f"command_loop_{sid}.json")
    try:
        with open(state, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        data = {}
    key = h(re.sub(r"\s+", " ", command.strip()))
    if err is None:
        data.pop(key, None)
        fails = same = 0
    else:
        prev = data.get(key, {"fp": "", "fails": 0, "same": 0})
        fp = h(norm_error(err))
        fails = prev["fails"] + 1
        same = prev["same"] + 1 if fp == prev["fp"] else 1
        data[key] = {"fp": fp, "fails": fails, "same": same}
    with open(state, "w", encoding="utf-8") as f:
        json.dump(data, f)
    return fails, same


def message(command, fails, same):
    if same < 2 and fails < MAX_FAILS:
        return None
    why = "failed the same way twice" if same >= 2 else f"failed {fails} times in a row"
    short = re.sub(r"\s+", " ", command.strip())[:80]
    return (f"COMMAND LOOP: `{short}` {why}. Do not run it again unchanged. Classify the failure first "
            "(PRINCIPLES 19): timeout -> pause, retry once; bad arguments -> repair the call; missing information -> "
            "fetch it; check failure -> change the work, never the check; permission denied -> ask the user. "
            "Write in one line what each try did, then change the plan or ask the user.")


def main():
    ev = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    if ev.get("tool_name") not in SHELLS:
        return 0
    command = (ev.get("tool_input") or {}).get("command") or ""
    if not command.strip():
        return 0
    fails, same = record(ev.get("session_id", ""), command, failure(ev))
    msg = message(command, fails, same)
    if msg:
        trace(check="command_loop", fails=fails, same=same)   # no command text: it may hold data
        event = ev.get("hook_event_name") or "PostToolUse"
        print(json.dumps({"hookSpecificOutput": {"hookEventName": event, "additionalContext": msg}}))
    return 0


def selftest():
    d = tempfile.mkdtemp()
    r = lambda cmd, err, s="s": record(s, cmd, err, d)
    assert r("make test", "Error: item_x missing (12 ms)") == (1, 1)
    assert not message("make test", 1, 1)                                   # one failure: no warning
    assert r("make  test", "Error: item_x missing (40 ms)") == (2, 2)        # same error, numbers masked
    assert message("make test", 2, 2).startswith("COMMAND LOOP")            # same failure twice -> stop
    assert r("make test", None) == (0, 0)                                   # success resets
    assert [r("fetch acme", e) for e in ("timeout", "404", "500")] == [(1, 1), (2, 1), (3, 1)]
    assert message("fetch acme", 3, 1)                                      # cap reached with different errors
    assert r("fetch acme", "x", "other") == (1, 1)                          # per session
    assert failure({"hook_event_name": "PostToolUseFailure", "error": "Exit code 1"}) == "Exit code 1"
    assert failure({"tool_response": {"exitCode": 2, "stderr": "bad"}}) == "exit 2: bad"
    assert failure({"tool_response": {"stdout": "ok", "exitCode": 0}}) is None
    print("command_loop selftest ok")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    try:
        sys.exit(main())
    except Exception as e:  # a hook bug never blocks the session
        print(f"command_loop error (skipped): {e!r}", file=sys.stderr)
        sys.exit(0)
