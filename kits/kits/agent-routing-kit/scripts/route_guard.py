"""PreToolUse hook: no edit, spawn or commit outside a valid routing plan. Stands beside any other guard.
A crash never blocks (exit 0, no decision). Without hooks, run --ci as a pre-commit or CI step.
Usage: python route_guard.py < event.json | --ci | --selftest
"""
import json, os, re, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_query as aq  # noqa: E402

EDIT_TOOLS = {"Write", "Edit", "MultiEdit", "NotebookEdit"}
SPAWN_TOOLS = {"Agent", "Task"}
COMMIT = re.compile(r"\bgit(?:\s+-C\s+(?:\"[^\"]*\"|'[^']*'|\S+))?\s+commit\b")
GATED = EDIT_TOOLS | SPAWN_TOOLS | {"Workflow"}
FLOW = "Task flow: card > agent_query.py > choose > plan to a person > work > outcome. Editing or spawning needs a valid plan."
STATE = None                                     # selftest override; default = temp dir, one file per session


def state_path(session):
    sid = re.sub(r"\W", "", session or "nosession")
    return os.path.join(STATE or tempfile.gettempdir(), f"route_{sid}.json")


def read_state(session):
    """ValueError on a corrupt file: the caller asks instead of blocking the work."""
    try:
        with open(state_path(session), encoding="utf-8") as f:
            st = json.load(f)
    except FileNotFoundError:
        return {"slugs": [], "trivial_edits": 0}
    except OSError as e:
        raise ValueError(str(e))
    if not isinstance(st, dict) or not isinstance(st.get("slugs"), list):
        raise ValueError("bad route state")
    return st


def write_state(session, st):
    # ponytail: no lock, so parallel calls can lose a count and pass the trivial cap by a few; add a lock if the audit shows it
    tmp = f"{state_path(session)}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(st, f)
    os.replace(tmp, state_path(session))


def mark(session, slug):
    st = read_state(session)
    st["slugs"] = [x for x in st["slugs"] if x != slug] + [slug]
    write_state(session, st)


def adopt(session, slug):
    """Reading a card continues its task only in a session with none: reading never switches the task."""
    if not read_state(session)["slugs"]:
        mark(session, slug)


def full(path, cwd):
    return os.path.abspath(os.path.join(cwd or os.getcwd(), path.strip().strip('"\'')))


def slug_of(path, cwd):
    p = full(path, cwd)
    same = os.path.normcase(os.path.dirname(p)) == os.path.normcase(aq.CFG["routing_dir"])
    return os.path.basename(p)[:-len(".card.json")] if same and p.lower().endswith(".card.json") else None


def exempt_roots():
    """Exempt folders; a filesystem root, or a folder holding the routing folder, would exempt the whole project."""
    routing = os.path.normcase(aq.CFG["routing_dir"]) + os.sep
    given = [full(e, os.path.dirname(aq.CFG["routing_dir"])) for e in aq.CFG["exempt_paths"]]
    given = [r for r in given if os.path.dirname(r) != r and not routing.startswith(os.path.normcase(r) + os.sep)]
    return [os.path.abspath(tempfile.gettempdir()), aq.CFG["routing_dir"]] + given


def exempt(path, cwd):
    p = os.path.normcase(full(path, cwd))
    return any(p == os.path.normcase(r) or p.startswith(os.path.normcase(r) + os.sep) for r in exempt_roots())


def machine_file(path, cwd):
    """Files only the scripts write: a hand-made result skips the search, a hand-edited state resets the cap."""
    p = os.path.normcase(full(path, cwd))
    in_routing = os.path.dirname(p) == os.path.normcase(aq.CFG["routing_dir"]) and p.endswith(".result.json")
    in_state = os.path.dirname(p) == os.path.normcase(os.path.abspath(STATE or tempfile.gettempdir()))
    return in_routing or (in_state and bool(re.match(r"route_.*\.json", os.path.basename(p))))


def load(slug, ext):
    try:
        with open(os.path.join(aq.CFG["routing_dir"], f"{slug}.{ext}.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def valid(session):
    """(latest slug, card, None), or (None, None, decision) when the flow is not done."""
    try:
        slugs = read_state(session)["slugs"]
    except ValueError:
        return None, None, ("ask", "route: session state unreadable - check the plan yourself")
    if not slugs:
        return None, None, ("deny", "route: no card. " + FLOW)
    bad = aq.check_slug(slugs[-1])
    if bad:
        return None, None, ("deny", f"route: {slugs[-1]} is not ready: " + "; ".join(bad[:5]))
    return slugs[-1], load(slugs[-1], "card"), None


def gate_edit(session):
    slug, card, stop = valid(session)
    if stop or card.get("scope") != "trivial":
        return stop
    st = read_state(session)
    if st.get("trivial_edits", 0) >= aq.CFG["trivial_cap"]:
        return "deny", f"route: trivial cap of {aq.CFG['trivial_cap']} edits used this session - write a full card"
    st["trivial_edits"] = st.get("trivial_edits", 0) + 1
    write_state(session, st)
    return None


def gate_named(session, key, value):
    slug, card, stop = valid(session)
    if stop:
        return stop
    if card.get("scope") == "trivial":
        return "deny", "route: a trivial card allows no spawn - write a full card"
    if not any(i.get(key) == value for i in load(slug, "plan").get("items") or []):
        return "deny", f"route: {value or '(unnamed)'} is not in {slug}.plan.json - add it and show the person the changed row"
    return None


def missing(slugs):
    """Specialists with no outcome entry, plus unreadable plans and outcomes."""
    out = []
    for slug in slugs:
        plan, rows = load(slug, "plan"), load(slug, "outcome")
        broken = [f"{slug}.{e}.json (unreadable)" for e, v in (("plan", plan), ("outcome", rows))
                  if v == {} and os.path.isfile(os.path.join(aq.CFG["routing_dir"], f"{slug}.{e}.json"))]
        if broken:
            out += broken
            continue
        if not isinstance(plan, dict) or not isinstance(rows, (list, dict)) or not isinstance(plan.get("items") or [], list):
            out.append(f"{slug}.plan.json or {slug}.outcome.json (malformed)")
            continue
        items = [i for i in plan.get("items") or [] if isinstance(i, dict)]
        want = [i["agent"] for i in items if i.get("dimension") and isinstance(i.get("agent"), str) and i["agent"] != "main"]
        rows = rows if isinstance(rows, list) else []
        done = {r.get("agent") for r in rows if isinstance(r, dict) and (r.get("quote") or r.get("skipped"))}
        out += [a for a in want if a not in done]
    return out


def workflow_name(ti):
    m = re.search(r"\bname\s*:\s*['\"`]([\w.-]+)", ti.get("script") or "")
    return ti.get("name") or (m and m.group(1)) or os.path.splitext(os.path.basename(ti.get("scriptPath") or ""))[0]


def decide(ev):
    """-> (decision, reason) or None."""
    tool, ti, cwd, session = ev.get("tool_name", ""), ev.get("tool_input") or {}, ev.get("cwd"), ev.get("session_id")
    if aq.CFG["config_error"] and tool in GATED:
        return "ask", aq.CFG["config_error"] + " - routing checks are off until it is fixed"
    if tool in SPAWN_TOOLS:
        who = ti.get("subagent_type") or "general-purpose"   # name is a label, not what runs
        return None if who in aq.CFG["free_seats"] else gate_named(session, "agent", who)
    if tool == "Workflow":
        return gate_named(session, "workflow", workflow_name(ti))
    path = ti.get("file_path") or ti.get("notebook_path") or ""
    if tool == "Read" and slug_of(path, cwd):
        try:
            adopt(session, slug_of(path, cwd))
        except ValueError:
            pass
        return None
    if tool in EDIT_TOOLS:
        if tool == "Write" and slug_of(path, cwd):
            try:
                mark(session, slug_of(path, cwd))
            except ValueError:
                write_state(session, {"slugs": [slug_of(path, cwd)], "trivial_edits": aq.CFG["trivial_cap"]})
            return None
        if machine_file(path, cwd):
            return "deny", "route: this file is written by the scripts only"
        return None if exempt(path, cwd) else gate_edit(session)
    if tool in ("Bash", "PowerShell") and COMMIT.search(ti.get("command") or ""):
        try:
            left = missing(read_state(session)["slugs"])
        except ValueError:
            return "ask", "route: session state unreadable - check outcomes yourself"
        if left:
            return "deny", "route: outcome missing for " + ", ".join(left) + " - record it in <slug>.outcome.json"
    return None


def ci():
    """No-hook tier: every plan must validate and carry its outcomes. Old plans are not failed for a later roster change."""
    folder, bad = aq.CFG["routing_dir"], []
    if aq.CFG["config_error"] or not os.path.isdir(folder):
        print(aq.CFG["config_error"] or f"routing folder missing: {folder}")
        return 1
    slugs = sorted({re.sub(r"\.(card|plan)\.json$", "", f) for f in os.listdir(folder) if re.search(r"\.(card|plan)\.json$", f)})
    for s in slugs:
        bad += [f"{s}: {p}" for p in aq.check_slug(s, roster=False)]
    bad += [f"outcome missing: {x}" for x in missing(slugs)]
    print("\n".join(bad) or f"routing ok: {len(slugs)} plans")
    return 1 if bad else 0


def selftest():
    global STATE
    STATE, d = tempfile.mkdtemp(), tempfile.mkdtemp()
    SRC, NOTES = os.path.abspath("/proj/src/x.py"), os.path.abspath("/proj/notes")   # outside the exempt temp dir
    aq.CFG.update(agents_dir=d, routing_dir=os.path.join(d, "routing"), seats=["Seat"], free_seats=["Finder"], small_roster=3,
                  wild=0, exempt_paths=[NOTES], trivial_cap=3)
    os.mkdir(aq.CFG["routing_dir"])
    r_dir = aq.CFG["routing_dir"]
    for n, t in (("Widget Pricer", "pricing margin widget"), ("Ledger Analyst", "pricing margin ledger"), ("Spare", "gardening"),
                 ("Summary Writer", "report decision summary"), ("Report Maker", "report decision")):
        with open(os.path.join(d, n.split()[0] + ".md"), "w", encoding="utf-8") as f:
            f.write(f"---\nname: {n}\ndescription: {t}\n---\n")
    card = {"task": "t", "scope": "full", "dimensions": [{"id": "d1", "name": "price", "terms": ["pricing", "margin", "widget"]},
                                                         {"id": "d2", "name": "rep", "terms": ["report", "decision", "summary"]}]}
    path = os.path.join(r_dir, "t.card.json")
    json.dump(card, open(path, "w", encoding="utf-8"))
    ev = lambda tool, s="s", **ti: {"tool_name": tool, "tool_input": ti, "cwd": d, "session_id": s}
    deny = lambda r: r is not None and r[0] == "deny"
    edit = ev("Edit", file_path=SRC)
    assert deny(decide(edit)) and "card" in decide(edit)[1]
    assert decide(ev("Write", file_path=path)) is None and read_state("s")["slugs"] == ["t"]
    assert decide(ev("Read", "s2", file_path=path)) is None and read_state("s2")["slugs"] == ["t"]
    assert deny(decide(edit)) and "result" in decide(edit)[1]
    sha = aq.card_sha(path)
    json.dump(aq.search(card, aq.load_agents(), sha), open(os.path.join(r_dir, "t.result.json"), "w", encoding="utf-8"))
    assert deny(decide(edit)) and "plan" in decide(edit)[1]
    plan = {"card_sha256": sha, "items": [
        {"dimension": "d1", "agent": "Widget Pricer", "moment": "during", "why": "w", "over": [{"agent": "Ledger Analyst", "why_not": "n"}]},
        {"dimension": "d2", "agent": "main", "why": "w", "over": [{"agent": "Summary Writer", "why_not": "n"}, {"agent": "Report Maker", "why_not": "n"}]},
        {"agent": "Seat", "why": "checks"}, {"workflow": "panel", "why": "attacks"}]}
    json.dump(plan, open(os.path.join(r_dir, "t.plan.json"), "w", encoding="utf-8"))
    assert decide(edit) is None, decide(edit)
    assert deny(decide(ev("Agent", subagent_type="Spare"))) and decide(ev("Agent", subagent_type="Widget Pricer")) is None
    assert decide(ev("Agent", subagent_type="Seat")) is None and decide(ev("Agent", "s3", subagent_type="Finder")) is None
    assert deny(decide(ev("Agent", "s3", subagent_type="Seat")))
    assert deny(decide(ev("Workflow", name="other"))) and decide(ev("Workflow", name="panel")) is None
    commit = ev("Bash", command='git -C "x" commit -m a')
    assert deny(decide(commit)) and "Widget Pricer" in decide(commit)[1]
    assert ci() == 1
    out = os.path.join(r_dir, "t.outcome.json")
    json.dump([{"agent": "Widget Pricer", "quote": "use tiered pricing", "taken": "added tiers"}], open(out, "w", encoding="utf-8"))
    assert decide(commit) is None and ci() == 0
    assert decide(ev("Bash", "s3", command="git commit -m a")) is None
    open(out, "w", encoding="utf-8").write("{bad")
    assert deny(decide(commit)) and "t.outcome.json" in decide(commit)[1]
    json.dump([{"agent": "Widget Pricer", "quote": "q"}], open(out, "w", encoding="utf-8"))
    keep = open(os.path.join(r_dir, "t.plan.json"), encoding="utf-8").read()
    open(os.path.join(r_dir, "t.plan.json"), "w", encoding="utf-8").write('[1]')
    assert deny(decide(commit)) and "t.plan.json" in decide(commit)[1]
    open(os.path.join(r_dir, "t.plan.json"), "w", encoding="utf-8").write(keep)
    assert deny(decide(ev("Write", file_path=os.path.join(r_dir, "t.result.json"))))    # only the script writes a result
    assert deny(decide(ev("Edit", file_path=state_path("s"))))                          # the cap is not editable
    assert deny(decide(ev("Agent", "s3", name="Finder")))                               # a label is not an agent type
    aq.CFG["config_error"] = "bad"
    assert decide(edit)[0] == "ask"
    aq.CFG["config_error"] = ""
    assert os.path.dirname(r_dir) not in exempt_roots()
    saved, aq.CFG["exempt_paths"] = aq.CFG["exempt_paths"], [os.path.dirname(r_dir), os.path.abspath(os.sep)]
    assert [os.path.normcase(x) for x in exempt_roots()].count(os.path.normcase(os.path.dirname(r_dir))) == 0
    assert os.path.abspath(os.sep) not in exempt_roots()
    aq.CFG["exempt_paths"] = saved
    original = globals()["decide"]
    globals()["decide"] = lambda e: 1 / 0
    assert respond(edit)[0] == "ask" and respond(ev("Read", file_path="x")) is None     # a crash asks, it never waves edits through
    globals()["decide"] = original
    json.dump([{"agent": "Widget Pricer", "skipped": "owner said no"}], open(out, "w", encoding="utf-8"))
    other = os.path.join(r_dir, "o.card.json")
    json.dump(card, open(other, "w", encoding="utf-8"))
    assert decide(ev("Read", file_path=other)) is None and read_state("s")["slugs"] == ["t"]
    assert ci() == 1                                                                    # a card with no plan
    os.remove(other)
    open(path, "a", encoding="utf-8").write(" ")
    assert deny(decide(edit)) and "stale" in decide(edit)[1]
    tiny = os.path.join(r_dir, "tiny.card.json")
    json.dump({"scope": "trivial", "reason": "typo"}, open(tiny, "w", encoding="utf-8"))
    decide(ev("Write", "s3", file_path=tiny))
    small = ev("Edit", "s3", file_path=SRC)
    assert [decide(small) for _ in range(3)] == [None] * 3 and deny(decide(small))
    decide(ev("Write", "s3", file_path=tiny))
    assert deny(decide(small)) and deny(decide(ev("Agent", "s3", subagent_type="Widget Pricer")))
    with open(state_path("s4"), "w", encoding="utf-8") as f:
        f.write("{broken")
    assert decide(ev("Edit", "s4", file_path=SRC))[0] == "ask"
    assert exempt(os.path.join(NOTES, "a.md"), d) and exempt(os.path.join(tempfile.gettempdir(), "x.md"), d)
    assert not exempt(NOTES + "x", d) and not exempt(SRC, d)
    aq.CFG["routing_dir"] = os.path.join(d, "missing")
    assert ci() == 1
    print("route_guard selftest ok")
    return 0


def respond(ev):
    """A crash asks on the tools this guard gates; it never blocks work and never waves it through."""
    try:
        return decide(ev)
    except Exception as e:
        return ("ask", f"route guard error: {e!r}") if ev.get("tool_name") in GATED else None


def main():
    ev = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    d = respond(ev)
    if d:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": d[0],
                                                 "permissionDecisionReason": d[1]}}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    if sys.argv[1:] == ["--ci"]:
        sys.exit(ci())
    try:
        sys.exit(main())
    except Exception as e:
        print(f"route guard error (no decision): {e!r}", file=sys.stderr)
        sys.exit(0)
