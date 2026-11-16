"""Usage per step (harness-tuning-kit rule 8): tokens spent per STEPS.md step, so a step's cost is visible next to
whether it closed. Stop hook: reads the session transcript, sums the usage numbers of each assistant message once
(by message id), and adds what was spent since the last Stop to the current step. Stores numbers only, never text,
in the git-ignored .harness-state/usage.json. Advisory: prints nothing on Stop; a crash or missing transcript is silent.
Free plan: tokens, not money (RULE 0).
Usage: python harness/usage.py < event.json   |   python harness/usage.py --report   |   python harness/usage.py --selftest
"""
import json, os, re, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STATE_DIR = os.environ.get("HARNESS_STATE_DIR") or os.path.join(ROOT, ".harness-state")
FIELDS = ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")


def current_step(steps_file=os.path.join(ROOT, "STEPS.md")):
    """Number of the first unchecked step, or 'none'."""
    try:
        for line in open(steps_file, encoding="utf-8"):
            if line.lstrip().startswith("- [ ]"):
                m = re.search(r"\*\*(\d+)\.", line)
                return m.group(1) if m else "?"
    except OSError:
        pass
    return "none"


def transcript_totals(path):
    """Sum of FIELDS over assistant messages; a message spread over several lines counts once (max per field)."""
    per_msg = {}
    with open(path, encoding="utf-8", errors="replace") as f:
        for n, line in enumerate(f):
            if '"usage"' not in line:
                continue
            try:
                r = json.loads(line)
            except ValueError:
                continue
            m = r.get("message")
            if r.get("type") != "assistant" or not isinstance(m, dict) or not isinstance(m.get("usage"), dict):
                continue
            u, key = m["usage"], m.get("id") or f"line{n}"
            seen = per_msg.setdefault(key, dict.fromkeys(FIELDS, 0))
            for k in FIELDS:
                if isinstance(u.get(k), (int, float)):
                    seen[k] = max(seen[k], int(u[k]))
    return {k: sum(m[k] for m in per_msg.values()) for k in FIELDS}


def load(state_dir):
    try:
        return json.load(open(os.path.join(state_dir, "usage.json"), encoding="utf-8"))
    except (OSError, ValueError):
        return {"sessions": {}, "steps": {}}


def record(session, totals, step, state_dir=STATE_DIR):
    """Add what this session spent since its last Stop to `step`. Returns the delta."""
    data = load(state_dir)
    prev = data["sessions"].get(session, dict.fromkeys(FIELDS, 0))
    delta = {k: max(totals[k] - prev.get(k, 0), 0) for k in FIELDS}
    row = data["steps"].setdefault(step, dict(dict.fromkeys(FIELDS, 0), sessions=[]))
    for k in FIELDS:
        row[k] += delta[k]
    if any(delta.values()) and session not in row["sessions"]:
        row["sessions"].append(session)
    row["updated"] = time.strftime("%Y-%m-%d")
    data["sessions"][session] = totals
    os.makedirs(state_dir, exist_ok=True)
    tmp = os.path.join(state_dir, "usage.json.tmp")
    json.dump(data, open(tmp, "w", encoding="utf-8"))
    os.replace(tmp, os.path.join(state_dir, "usage.json"))
    return delta


def mtok(n):
    return f"{n / 1e6:.1f}M" if n >= 1e5 else f"{n / 1e3:.0f}k"


def line_for(step, row):
    fresh = row["input_tokens"] + row["cache_creation_input_tokens"]
    return (f"step {step}: {mtok(fresh)} new input, {mtok(row['cache_read_input_tokens'])} cache read, "
            f"{mtok(row['output_tokens'])} output, {len(row['sessions'])} session(s)")


def report(state_dir=STATE_DIR):
    steps = load(state_dir)["steps"]
    if not steps:
        return "Usage: nothing recorded yet"
    order = sorted(steps, key=lambda s: (not s.isdigit(), int(s) if s.isdigit() else 0, s))
    return "Usage per step (tokens):\n" + "\n".join("  " + line_for(s, steps[s]) for s in order)


def brief_line(state_dir=STATE_DIR):
    """One line for the session brief: what the current step has cost so far."""
    step, row = current_step(), load(state_dir)["steps"].get(current_step())
    return "Usage: " + (line_for(step, row) if row else f"step {step}: nothing recorded yet")


def main():
    ev = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    path = ev.get("transcript_path")
    if path and os.path.isfile(path):
        record(ev.get("session_id") or "nosession", transcript_totals(path), current_step())
    return 0


def selftest():
    d = tempfile.mkdtemp()
    tr = os.path.join(d, "t.jsonl")
    msg = lambda i, out, text="item_x": json.dumps({"type": "assistant", "message": {"id": i, "content": text,  # noqa
              "usage": {"input_tokens": 10, "cache_creation_input_tokens": 5, "cache_read_input_tokens": 100,
                        "output_tokens": out, "service_tier": "x"}}})
    open(tr, "w", encoding="utf-8").write("\n".join([msg("a", 3), msg("a", 7), "not json", msg("b", 2),
                                                      json.dumps({"type": "user", "message": {"content": "hi"}})]))
    t = transcript_totals(tr)
    assert t == {"input_tokens": 20, "cache_creation_input_tokens": 10, "cache_read_input_tokens": 200,
                 "output_tokens": 9}, t                                  # msg a counted once, max output
    assert record("s1", t, "4", d)["output_tokens"] == 9
    t2 = dict(t, output_tokens=15)
    assert record("s1", t2, "5", d)["output_tokens"] == 6               # only the new spend goes to step 5
    assert record("s1", t2, "5", d)["output_tokens"] == 0               # same totals: nothing added
    data = load(d)
    assert data["steps"]["4"]["output_tokens"] == 9 and data["steps"]["5"]["output_tokens"] == 6
    assert "item_x" not in open(os.path.join(d, "usage.json"), encoding="utf-8").read()   # numbers only
    assert report(d).splitlines()[1].strip().startswith("step 4:")
    s = os.path.join(d, "steps.md")
    open(s, "w", encoding="utf-8").write("- [x] **1.** a\n- [ ] **12.** b\n")
    assert current_step(s) == "12" and current_step(os.path.join(d, "no.md")) == "none"
    print("usage selftest ok")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    if sys.argv[1:] == ["--report"]:
        sys.stdout.reconfigure(encoding="utf-8")
        print(report())
        sys.exit(0)
    try:
        sys.exit(main())
    except Exception:  # advisory: never block or nag on Stop
        sys.exit(0)
