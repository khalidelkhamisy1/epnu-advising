#!/usr/bin/env python3
"""Price local session logs: where the money went, and the same work on a model team. Read-only.

Usage:
  python log_audit.py <logs dir> --cheap <model> --mid <model> [--prices prices.json] [--since YYYY-MM-DD]
  python log_audit.py --selftest

Reads every *.jsonl under <logs dir>, assistant lines only, and takes the model, the usage counts and the tool
names; message text is never read out. One message spans several lines, so each is counted once by its id, last
line wins. A message is sorted by the strongest thing it did: edit > command > read > other > answer.

The team price moves read messages to --cheap and edit messages to --mid, never up. It is arithmetic, not a
forecast: models spend different token counts on the same task, and a sub-agent starts with a shorter prompt than
the one priced here. A log line with a model missing from prices.json is listed, never guessed.
"""
import argparse
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cost import parts, tier  # noqa: E402

# Fill with the tool's own tool names (START-HERE Phase 3).
EDIT = {"Write", "Edit", "MultiEdit", "NotebookEdit"}
RUN = {"Bash", "PowerShell"}
READ = {"Read", "Grep", "Glob", "WebFetch", "WebSearch"}
USAGE = {"input": "input_tokens", "output": "output_tokens", "cache write": "cache_creation_input_tokens",
         "cache read": "cache_read_input_tokens"}


def load(root, since=None):
    """-> ({message id: (model, usage, tool names)}, unreadable line count)."""
    msgs, tools, bad = {}, {}, 0
    for f in Path(root).rglob("*.jsonl"):
        with f.open(encoding="utf-8", errors="ignore") as lines:
            for line in lines:
                try:
                    r = json.loads(line)
                except ValueError:
                    bad += 1
                    continue
                m = r.get("message") if isinstance(r, dict) and r.get("type") == "assistant" else None
                if not isinstance(m, dict) or not m.get("id") or not m.get("usage"):
                    continue
                if since and str(r.get("timestamp", ""))[:10] < since:
                    continue
                seen = tools.setdefault(m["id"], set())
                for block in m.get("content") or []:
                    if isinstance(block, dict) and block.get("type") == "tool_use":
                        seen.add(block.get("name"))
                msgs[m["id"]] = (m.get("model") or "?", m["usage"], seen)
    return msgs, bad


def kind(names):
    for label, group in (("edit", EDIT), ("command", RUN), ("read", READ)):
        if names & group:
            return label
    return "other" if names else "answer"


def find(model, prices):
    """Exact id, else the longest price id the logged id starts with (logs may add a date)."""
    if model in prices:
        return model
    hits = [p for p in prices if model.startswith(p)]
    return max(hits, key=len) if hits else None


def dollars(price, t):
    return sum(parts(tier(price, t["input"] + t["cache write"] + t["cache read"]), t).values())


def audit(msgs, prices, cheap, mid):
    by_model, by_kind, unknown, team = {}, {}, {}, 0.0
    for model, usage, names in msgs.values():
        key = find(model, prices)
        if key is None:
            unknown[model] = unknown.get(model, 0) + 1
            continue
        t = {k: usage.get(v) or 0 for k, v in USAGE.items()}
        d, label = dollars(prices[key], t), kind(names)
        by_model[key] = by_model.get(key, 0) + d
        by_kind[label] = by_kind.get(label, 0) + d
        seat = {"read": cheap, "edit": mid}.get(label)
        team += min(d, dollars(prices[seat], t)) if seat else d
    return by_model, by_kind, unknown, team


def report(msgs, bad, prices, cheap, mid):
    by_model, by_kind, unknown, team = audit(msgs, prices, cheap, mid)
    total = sum(by_model.values())
    share = lambda d: f"{d / total:>4.0%}" if total else " n/a"
    lines = [f"{len(msgs)} messages, ${total:,.2f} at list price"]
    for title, rows in (("by model", by_model), ("by job", by_kind)):
        lines += ["", title]
        lines += [f"  {k:<24} ${d:>10,.2f}  {share(d)}" for k, d in sorted(rows.items(), key=lambda r: -r[1])]
    lines += ["", f"team price (read on {cheap}, edit on {mid}): ${team:,.2f}  {share(team)}",
              "arithmetic, not a forecast"]
    if unknown:
        lines.append("no price, left out: " + ", ".join(f"{m} x{n}" for m, n in sorted(unknown.items())))
    if bad:
        lines.append(f"unreadable lines skipped: {bad}")
    return "\n".join(lines)


def selftest():
    prices = {"top": {"input": 10, "output": 10, "cache_write": 10, "cache_read": 1},
              "mid": {"input": 5, "output": 5, "cache_write": 5, "cache_read": 0.5},
              "low": {"input": 1, "output": 1, "cache_write": 1, "cache_read": 0.1}}
    u = {"input_tokens": 1_000_000, "output_tokens": 0}

    def row(mid_, model, tool=None, day="2026-01-02"):
        content = [{"type": "tool_use", "name": tool}] if tool else [{"type": "text", "text": "secret"}]
        return json.dumps({"type": "assistant", "timestamp": day + "T00:00:00Z",
                           "message": {"id": mid_, "model": model, "usage": u, "content": content}})

    with tempfile.TemporaryDirectory() as d:
        sub = Path(d, "project")
        sub.mkdir()
        sub.joinpath("a.jsonl").write_text("\n".join([
            row("m1", "top", "Read"), row("m1", "top", "Edit"),          # one message, two lines: counted once, edit wins
            row("m2", "top-20260101", "Grep"), row("m3", "top", "Bash"), row("m4", "top"),
            row("m5", "low", "Read"), row("m6", "ghost", "Read"), row("m7", "top", "Read", "2025-12-31"),
            "not json", json.dumps({"type": "user"})]), encoding="utf-8")
        msgs, bad = load(d, since="2026-01-01")
    assert bad == 1 and set(msgs) == {"m1", "m2", "m3", "m4", "m5", "m6"}, msgs
    assert kind(msgs["m1"][2]) == "edit" and kind(msgs["m4"][2]) == "answer" and kind({"Task"}) == "other"
    by_model, by_kind, unknown, team = audit(msgs, prices, "low", "mid")
    assert by_model == {"top": 40.0, "low": 1.0} and unknown == {"ghost": 1}, by_model
    assert by_kind == {"edit": 10.0, "read": 11.0, "command": 10.0, "answer": 10.0}, by_kind
    assert team == 5.0 + 1.0 + 10.0 + 10.0 + 1.0, team                  # edit on mid, read on low, the rest stays
    out = report(msgs, bad, prices, "low", "mid")
    assert "ghost x1" in out and "secret" not in out and "not a forecast" in out
    capped = dict(prices, mid=prices["top"], low=prices["top"])
    assert audit({"x": ("low", u, {"Read"})}, capped, "top", "top")[3] == 10.0
    assert audit({"x": ("low", u, {"Read"})}, prices, "top", "top")[3] == 1.0   # never moved up
    print("selftest OK")


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        selftest()
        sys.exit(0)
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("logs")
    a.add_argument("--cheap", required=True)
    a.add_argument("--mid", required=True)
    a.add_argument("--prices", default=str(Path(__file__).with_name("prices.json")))
    a.add_argument("--since")
    args = a.parse_args()
    table = json.loads(Path(args.prices).read_text(encoding="utf-8"))["models"]
    print(report(*load(args.logs, args.since), table, args.cheap, args.mid))
