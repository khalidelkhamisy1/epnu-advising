"""Daily routing report: cards, specialists, skips, and where the work left the plan. Report only, never blocks.
Cards are named <YYYY-MM-DD-slug>.card.json. Reads tool calls from jsonl transcripts when transcripts_dir is set.
Usage: python route_audit.py [YYYY-MM-DD] | --selftest
"""
import datetime, glob, json, os, re, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_query as aq  # noqa: E402

EDIT_TOOLS = ("Write", "Edit", "MultiEdit", "NotebookEdit")


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def events(day, folder):
    """Main-thread spawns and edits of the day, per transcript: [[(time, kind, agent), ...], ...]."""
    out = []
    # ponytail: transcript times are UTC, day is local; late edits can land on the next day's report
    for f in glob.glob(os.path.join(glob.escape(folder), "*.jsonl")) if folder else []:
        rows = []
        for line in open(f, encoding="utf-8", errors="ignore"):
            try:
                r = json.loads(line)
            except ValueError:
                continue
            content = (r.get("message") or {}).get("content") if isinstance(r, dict) else None
            if not isinstance(r, dict) or r.get("isSidechain") or not (r.get("timestamp") or "").startswith(day) or not isinstance(content, list):
                continue
            for b in content:
                if isinstance(b, dict) and b.get("type") == "tool_use":
                    if b.get("name") in ("Agent", "Task"):
                        rows.append((r["timestamp"], "spawn", (b.get("input") or {}).get("subagent_type") or "(none)"))
                    elif b.get("name") in EDIT_TOOLS:
                        rows.append((r["timestamp"], "edit", ""))
        out.append(sorted(rows))
    return out


def summary(day, folder=None, transcripts=None):
    folder = folder or aq.CFG["routing_dir"]
    cards = sorted(glob.glob(os.path.join(glob.escape(folder), f"{day}*.card.json")))
    runs = events(day, aq.CFG["transcripts_dir"] if transcripts is None else transcripts)
    flat = sorted(x for r in runs for x in r)
    named, mains, planned, missing, skipped = [], 0, set(), [], []
    for c in cards:
        base = c[:-len(".card.json")]
        items = load(base + ".plan.json")
        items = [i for i in items.get("items") or [] if isinstance(i, dict)] if isinstance(items, dict) else []
        rows = load(base + ".outcome.json")
        rows = [r for r in rows if isinstance(r, dict)] if isinstance(rows, list) else []
        planned |= {i.get("agent") for i in items}
        here = [i for i in items if isinstance(i, dict) and i.get("dimension") and i.get("agent") not in (None, "main")]
        named += here
        mains += sum(1 for i in items if i.get("agent") == "main")
        missing += [i["agent"] for i in here if i["agent"] not in {r.get("agent") for r in rows}]
        skipped += [r.get("agent") for r in rows if r.get("skipped")]
    late = []
    for r in runs:
        last_edit = max((x[0] for x in r if x[1] == "edit"), default="")
        late += [x[2] for x in r if x[1] == "spawn" and x[0] < last_edit
                 and any(i.get("agent") == x[2] and i.get("moment") == "after" for i in named)]
    total, trivial = len(named) + mains, sum(1 for c in cards if load(c).get("scope") == "trivial")
    return {"cards": len(cards), "trivial": trivial, "specialists": len(named), "distinct": len({i["agent"] for i in named}),
            "trivial_share": trivial / len(cards) if cards else 0, "main_share": mains / total if total else 0,
            "skip_share": len(skipped) / len(named) if named else 0,
            "unplanned_spawns": sorted({x[2] for x in flat if x[1] == "spawn" and x[2] not in planned}),
            "missing_outcomes": sorted(set(missing)), "moment_mismatch": sorted(set(late))}


def lines(day, folder=None, transcripts=None):
    s = summary(day, folder, transcripts)
    out = [f"routing {day} (tier {aq.CFG['enforcement_tier']}): {s['cards']} cards ({s['trivial']} trivial), "
           f"{s['specialists']} specialists, {s['distinct']} distinct, main {s['main_share']:.0%}, skipped {s['skip_share']:.0%}"]
    for key, limit in aq.CFG["limits"].items():
        if s.get(key, 0) > limit:
            out.append(f"[review] {key} {s[key]:.0%} is over the limit {limit:.0%}")
    for key, label in (("unplanned_spawns", "spawns outside a plan"), ("missing_outcomes", "outcome missing"),
                       ("moment_mismatch", "'after' agent spawned before the last edit")):
        if s[key]:
            out.append(f"[note] {label}: " + ", ".join(s[key][:10]))
    return out


def selftest():
    r, t = tempfile.mkdtemp(suffix="[x]"), tempfile.mkdtemp()
    day = "2026-01-15"
    write = lambda name, obj: json.dump(obj, open(os.path.join(r, name), "w", encoding="utf-8"))
    write(f"{day}-a.card.json", {"scope": "full"})
    write(f"{day}-b.card.json", {"scope": "trivial", "reason": "typo"})
    write(f"{day}-a.plan.json", {"items": [{"dimension": "d1", "agent": "Widget Pricer", "moment": "during"},
                                           {"dimension": "d2", "agent": "Code Checker", "moment": "after"},
                                           {"dimension": "d3", "agent": "main"}, {"dimension": "d4"}]})
    write(f"{day}-a.outcome.json", [{"agent": "Code Checker", "skipped": "no time"}])
    use = lambda ts, name, **i: json.dumps({"timestamp": ts, "message": {"content": [{"type": "tool_use", "name": name, "input": i}]}})
    rows = [use(day + "T08:00:00Z", "Agent", subagent_type="Code Checker"), use(day + "T09:00:00Z", "Edit", file_path="x"),
            use(day + "T09:10:00Z", "Agent", subagent_type="Other Agent"), use("2026-01-01T09:10:00Z", "Agent", subagent_type="Old")]
    open(os.path.join(t, "s.jsonl"), "w", encoding="utf-8").write("\n".join(rows + ["[1]"]))
    s = summary(day, r, t)
    assert (s["cards"], s["trivial"], s["specialists"], s["distinct"]) == (2, 1, 2, 2), s    # d4 has no agent
    assert s["unplanned_spawns"] == ["Other Agent"] and s["missing_outcomes"] == ["Widget Pricer"], s
    assert s["moment_mismatch"] == ["Code Checker"] and s["main_share"] == 1 / 3 and s["skip_share"] == 0.5, s
    assert summary("2020-01-01", r, t)["cards"] == 0
    aq.CFG["limits"] = {"skip_share": 0.3}
    assert any("2 cards" in x for x in lines(day, r, t)) and any("[review] skip_share" in x for x in lines(day, r, t))
    print("route_audit selftest ok")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    days = [a for a in sys.argv[1:] if re.fullmatch(r"\d{4}-\d{2}-\d{2}", a)]
    print("\n".join(lines(days[0] if days else datetime.date.today().isoformat())))
