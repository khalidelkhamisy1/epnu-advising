"""Agent routing: searches every agent file with a task card and validates the plan built on the result.

Flow: <slug>.card.json -> this script -> <slug>.result.json -> <slug>.plan.json -> <slug>.outcome.json.
Settings come from routing.json beside this script; relative paths in it start from that folder.
Usage: python agent_query.py <card.json> | --check <plan.json> | --roster | --selftest
"""
import hashlib, json, os, random, re, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULTS = {"agents_dir": "agents", "routing_dir": "routing", "seats": [], "free_seats": [], "exempt_paths": [],
            "trivial_cap": 3, "specialist_model": "", "specialist_tools": "Read, Grep, Glob",
            "top": 8, "broad": 3, "wild": 2, "small_roster": 20, "term_cap": 5,
            "weights": {"name": 12, "description": 3, "text": 1}, "english_terms": True, "min_description": 40,
            "risks": {"legal": "legal|contract|compliance|law", "financial": "financ|budget|account|pricing|tax",
                      "security": "security|privacy|secret|access", "reputation": "reputation|brand|public"},
            "other_market_words": "", "transcripts_dir": "", "enforcement_tier": "hook",
            "limits": {"trivial_share": 0.5, "skip_share": 0.3, "main_share": 0.7}}
MOMENTS = {"before", "during", "after"}


def load_config(path=os.path.join(HERE, "routing.json")):
    cfg = dict(DEFAULTS, config_error="")
    try:
        with open(path, encoding="utf-8-sig") as f:
            given = json.load(f)
        if not isinstance(given, dict):
            raise ValueError("routing.json must be an object")
        cfg.update(given)
    except FileNotFoundError:
        pass
    except (OSError, ValueError) as e:
        cfg["config_error"] = f"routing.json: {e}"
    base = os.path.dirname(path)
    for k in ("agents_dir", "routing_dir"):
        value = cfg[k] if isinstance(cfg[k], str) and cfg[k].strip() else DEFAULTS[k]
        cfg[k] = os.path.normpath(os.path.join(base, value))
    for k in ("seats", "free_seats", "exempt_paths"):        # a bare string or a blank entry must not widen an exemption
        value = [cfg[k]] if isinstance(cfg[k], str) else cfg[k] if isinstance(cfg[k], list) else []
        cfg[k] = [x.strip() for x in value if isinstance(x, str) and x.strip()]
    try:
        cfg["trivial_cap"] = int(cfg["trivial_cap"])
        cfg["limits"] = {k: float(v) for k, v in cfg["limits"].items()}
    except (AttributeError, TypeError, ValueError):
        cfg["trivial_cap"], cfg["limits"] = (cfg["trivial_cap"] if isinstance(cfg["trivial_cap"], int) else DEFAULTS["trivial_cap"],
                                             DEFAULTS["limits"])
    words = list(cfg["risks"].values()) if isinstance(cfg["risks"], dict) else [None]
    for w in words + ([cfg["other_market_words"]] if cfg["other_market_words"] else []):
        try:
            if re.fullmatch(w, ""):
                raise re.error("matches the empty string")
        except (re.error, TypeError) as e:
            cfg["config_error"] = f"routing.json: bad word list {w!r}: {e}"
    return cfg


CFG = load_config()


def load_agents():
    """Top-level agent files with a frontmatter name; a _TEMPLATE file is not an agent."""
    out, folder = [], CFG["agents_dir"]
    for f in sorted(os.listdir(folder)):
        if not f.endswith(".md") or f.startswith("_TEMPLATE"):
            continue
        with open(os.path.join(folder, f), encoding="utf-8", errors="replace") as fh:
            text = fh.read()
        head = text.split("\n---", 1)[0]
        n, d = re.search(r"^name:[ \t]*(.+)$", head, re.M), re.search(r"^description:[ \t]*(.+)$", head, re.M)
        if n:
            out.append({"name": n.group(1).strip().strip("\"'"), "description": d.group(1).strip().strip("\"'") if d else "",
                        "text": text, "file": f})
    return out


def card_sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def roster_sha(agents):
    h = hashlib.sha256()
    for a in sorted(agents, key=lambda x: x["name"]):
        h.update((a["name"] + a["text"]).encode("utf-8", "replace"))
    return h.hexdigest()


def roster_problems(agents):
    """Files the search cannot use well: thin descriptions, duplicate names."""
    names = [a["name"] for a in agents]
    out = [f"{a['file']}: description under {CFG['min_description']} characters" for a in agents
           if len(a["description"]) < CFG["min_description"]]
    return out + [f"duplicate agent name: {n}" for n in sorted({n for n in names if names.count(n) > 1})]


def validate_card(card):
    if card.get("scope") == "trivial":
        return [] if card.get("reason") else ["trivial card needs a reason"]
    if not isinstance(card.get("risks") or [], list):
        raise TypeError("risks must be a list")
    dims, out = card.get("dimensions") or [], []
    if len(dims) < 2:
        out.append("full card needs at least 2 dimensions")
    if len({d.get("id") for d in dims}) < len(dims):
        out.append("dimension ids must be unique")
    for d in dims:
        terms = d.get("terms") or []
        if not d.get("id") or len({t.strip().lower() for t in terms if t.strip()}) < 3:
            out.append(f"dimension {d.get('id') or d.get('name')}: needs an id and at least 3 terms")
        if CFG["english_terms"] and any(not t.isascii() for t in terms):
            out.append(f"dimension {d.get('id')}: terms must be English, the agent files are English")
    words = " ".join([d.get("name", "") + " " + " ".join(d.get("terms") or []) for d in dims]).lower()
    for r in card.get("risks") or []:
        if r != "none" and not re.search(CFG["risks"].get(r, re.escape(r)), words):
            out.append(f"risk {r} is covered by no dimension")
    return out


def score(agent, terms):
    total = 0
    for t in terms:
        hit = re.compile(r"\b" + re.escape(t.lower()))
        for field, weight in CFG["weights"].items():
            total += weight * min(len(hit.findall(agent[field].lower())), CFG["term_cap"])
    return total


def row(agent, value):
    words = CFG["other_market_words"]
    flag = bool(words and re.search(words, agent["description"] + " " + agent["file"], re.I))
    return {"name": agent["name"], "score": value, "description": agent["description"][:160], "market_flag": flag}


def ranked(agents, terms, skip=()):
    rows = [(score(a, terms), a) for a in agents if a["name"] not in skip]
    return [row(a, s) for s, a in sorted((r for r in rows if r[0]), key=lambda r: (-r[0], r[1]["name"]))]


def search(card, agents, sha):
    pool = [a for a in agents if a["name"] not in CFG["seats"]]
    result = {"card_sha256": sha, "roster_sha256": roster_sha(agents), "searched": len(pool), "broad": [], "wild": []}
    if len(pool) <= CFG["small_roster"]:                     # a small list needs no search: everyone is shown
        everyone = [row(a, 0) for a in pool]
        result["dimensions"] = {d["id"]: everyone for d in card["dimensions"]}
        return result
    dims = {d["id"]: ranked(pool, d["terms"])[:CFG["top"]] for d in card["dimensions"]}
    seen = {x["name"] for rows in dims.values() for x in rows}
    every = [t for d in card["dimensions"] for t in d["terms"]]
    result["dimensions"], result["broad"] = dims, ranked(pool, every, seen)[:CFG["broad"]]
    seen |= {x["name"] for x in result["broad"]}
    rest = sorted((a for a in pool if a["name"] not in seen), key=lambda a: a["name"])
    picks = random.Random(sha).sample(rest, min(CFG["wild"], len(rest)))  # the card's own words cannot find what it never named
    result["wild"] = [row(a, 0) for a in picks]
    return result


def validate_plan(plan, card, result):
    items, out = plan.get("items") or [], []
    if plan.get("card_sha256") != result.get("card_sha256"):
        out.append("stale plan: its card hash differs from the result; rebuild the plan")
    extra = {x["name"] for x in (result.get("broad") or []) + (result.get("wild") or [])}
    found = lambda d: {x["name"] for x in (result.get("dimensions") or {}).get(d) or []} | extra
    ids = [d["id"] for d in card.get("dimensions") or []]
    for d in ids:
        if not any(i.get("dimension") == d for i in items):
            out.append(f"dimension {d} has no item")
    named = [i for i in items if i.get("dimension")]
    if ids and all(i.get("agent") == "main" for i in named):
        out.append("main cannot cover every dimension of a full card")
    mentioned = {i.get("agent") for i in items} | {o.get("agent") for i in items for o in i.get("over") or []}
    for w in result.get("wild") or []:
        if w["name"] not in mentioned:
            out.append(f"wild card {w['name']} needs a place in the plan or a why_not in an over list")
    for i in items:
        d, who = i.get("dimension"), i.get("agent")
        if not d:                                    # extra item: a seat, a workflow, or a mechanical job
            if who == "general-purpose" and "mechanical" not in (i.get("why") or "").lower():
                out.append("general-purpose needs a why saying the job is mechanical")
            elif who != "general-purpose" and who not in CFG["seats"] and not (i.get("workflow") and who is None):
                out.append(f"extra item {who}: only seats, general-purpose or a workflow; name its dimension otherwise")
            continue
        if not i.get("why"):
            out.append(f"{d}: why is empty")
        if who != "main" and who not in found(d):
            out.append(f"{who} is not in the result for {d}")
        if who != "main" and i.get("moment") not in MOMENTS:
            out.append(f"{who}: moment must be before, during or after")
        over = i.get("over") or []
        if len(over) < (2 if who == "main" else 1):
            out.append(f"{d}: over needs {'2 candidates for main' if who == 'main' else 'a candidate'}")
        for o in over:
            if o.get("agent") not in found(d) or not o.get("why_not"):
                out.append(f"{d}: over entry {o.get('agent')} needs a why_not and a name from the result")
    return out


def check_slug(slug, folder=None, roster=True):
    """Problems with the slug's card, result and plan; [] = valid. Never raises."""
    try:
        return check_files(slug, folder or CFG["routing_dir"], roster)
    except Exception as e:                                   # any other surprise must deny, not crash the guard open
        return [f"{slug} files malformed: {e!r}"]


def check_files(slug, folder, roster):

    def load(ext):
        with open(os.path.join(folder, f"{slug}.{ext}.json"), encoding="utf-8") as f:
            return json.load(f)
    try:
        card = load("card")
    except FileNotFoundError:
        return [f"no card: {slug}.card.json"]
    except (OSError, ValueError):
        return [f"{slug}.card.json unreadable"]
    try:
        problems = validate_card(card)
        if problems or card.get("scope") == "trivial":
            return problems
    except (AttributeError, TypeError, KeyError):            # wrong shape; a crash here would let every edit through
        return [f"{slug}.card.json malformed"]
    try:
        result = load("result")
    except FileNotFoundError:
        return [f"no result: run agent_query.py on {slug}.card.json"]
    except (OSError, ValueError):
        return [f"{slug}.result.json unreadable"]
    if not isinstance(result, dict):
        return [f"{slug}.result.json malformed"]
    if result.get("card_sha256") != card_sha(os.path.join(folder, f"{slug}.card.json")):
        return ["stale result: the card changed after the query; rerun agent_query.py"]
    try:
        if roster and result.get("roster_sha256") != roster_sha(load_agents()):
            return ["stale result: the agent files changed after the query; rerun agent_query.py"]
    except OSError:
        return [f"agents folder not readable: {CFG['agents_dir']}"]
    try:
        return validate_plan(load("plan"), card, result)
    except FileNotFoundError:
        return [f"no plan: write {slug}.plan.json"]
    except (OSError, ValueError):
        return [f"{slug}.plan.json unreadable"]
    except (AttributeError, TypeError, KeyError):
        return [f"{slug}.plan.json malformed"]


def run_query(path):
    with open(path, encoding="utf-8") as f:
        card = json.load(f)
    problems = validate_card(card)
    if problems or card.get("scope") == "trivial":
        print("\n".join(problems) or "trivial card: no query needed")
        return 1 if problems else 0
    result = search(card, load_agents(), card_sha(path))
    out = path[:-len(".card.json")] + ".result.json"
    with open(out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
    groups = list(result["dimensions"].items()) + [("broad", result["broad"]), ("wild", result["wild"])]
    for d, rows in groups:
        print(f"{d}:")
        for x in rows:
            print(f"  {x['score']:>4} {x['name']}{' [other market]' if x['market_flag'] else ''} - {x['description'][:90]}")
    print(f"searched {result['searched']} agents; result: {os.path.basename(out)}")
    return 0


def selftest():
    d = tempfile.mkdtemp()
    desc = {"Widget Pricer": "Pricing models and margin work for a widget line", "Ledger Analyst": "Margin analysis and pricing checks for ledgers",
            "Summary Writer": "Executive summary report for a decision", "Report Maker": "Report creation for a decision",
            "Far Market Agent": "Pricing in farland", "Seat One": "A pricing seat for reports and decisions"}
    for i in range(3):
        desc[f"Spare {i}"] = "Unrelated gardening advice for spare hours"
    for i, (n, text) in enumerate(desc.items()):
        with open(os.path.join(d, f"a{i}.md"), "w", encoding="utf-8") as f:
            f.write(f"---\nname: {n}\ndescription: {text}\n---\nBody.\n")
    with open(os.path.join(d, "_TEMPLATE-x.md"), "w", encoding="utf-8") as f:
        f.write("---\nname: T\ndescription: pricing\n---\n")
    CFG.update(agents_dir=d, routing_dir=d, seats=["Seat One"], small_roster=3, other_market_words="farland", min_description=10)
    agents = load_agents()
    assert "T" not in [a["name"] for a in agents] and len(agents) == 9
    good = {"task": "report", "scope": "full", "risks": ["financial"],
            "dimensions": [{"id": "d1", "name": "pricing", "terms": ["pricing", "margin", "widget"]},
                           {"id": "d2", "name": "report", "terms": ["executive summary", "report", "decision"]}]}
    two = lambda second: dict(good, dimensions=[good["dimensions"][0], second])
    assert validate_card(good) == []
    assert any("dimension" in p for p in validate_card(dict(good, dimensions=good["dimensions"][:1])))
    assert any("English" in p for p in validate_card(two({"id": "d2", "name": "x", "terms": ["café", "naïve", "résumé"]})))
    assert any("3 terms" in p for p in validate_card(two({"id": "d2", "name": "x", "terms": ["a", "a", "a"]})))
    assert any("unique" in p for p in validate_card(two(dict(good["dimensions"][1], id="d1"))))
    assert validate_card({"scope": "trivial", "reason": "typo"}) == []
    assert any("reason" in p for p in validate_card({"scope": "trivial"}))
    assert any("risk" in p for p in validate_card(dict(good, risks=["legal"])))
    r = search(good, agents, "abc")
    d1 = [x["name"] for x in r["dimensions"]["d1"]]
    assert d1[0] == "Widget Pricer" and "Seat One" not in d1 and len(r["wild"]) == 2
    assert all(x["name"].startswith("Spare") for x in r["wild"]) and r["wild"] == search(good, agents, "abc")["wild"]
    assert [x for x in r["dimensions"]["d1"] if x["name"] == "Far Market Agent"][0]["market_flag"]
    pick = {"dimension": "d1", "agent": "Widget Pricer", "moment": "during", "why": "w",
            "over": [{"agent": "Ledger Analyst", "why_not": "n"}] + [{"agent": x["name"], "why_not": "n"} for x in r["wild"]]}
    main = {"dimension": "d2", "agent": "main", "why": "w",
            "over": [{"agent": "Summary Writer", "why_not": "n"}, {"agent": "Report Maker", "why_not": "n"}]}
    plan = {"card_sha256": "abc", "items": [pick, main]}
    with_items = lambda *i: dict(plan, items=list(i))
    assert validate_plan(plan, good, r) == []
    assert any("stale" in p for p in validate_plan(dict(plan, card_sha256="x"), good, r))
    assert any("not in the result" in p for p in validate_plan(with_items(dict(pick, agent="Nobody"), main), good, r))
    assert any("every dimension" in p for p in validate_plan(with_items(dict(main, dimension="d1"), main), good, r))
    assert any("over" in p for p in validate_plan(with_items(pick, dict(main, over=main["over"][:1])), good, r))
    assert any("moment" in p for p in validate_plan(with_items(dict(pick, moment="soon"), main), good, r))
    assert any("wild card" in p for p in validate_plan(with_items(dict(pick, over=pick["over"][:1]), main), good, r))
    assert validate_plan(with_items(pick, main, {"agent": "Seat One", "why": "writes"}), good, r) == []
    assert validate_plan(with_items(pick, main, {"workflow": "panel", "why": "checks"}), good, r) == []
    assert any("Far Market" in p for p in validate_plan(with_items(pick, main, {"workflow": "x", "agent": "Far Market Agent", "why": "."}), good, r))
    assert any("general-purpose" in p for p in validate_plan(with_items(pick, main, {"agent": "general-purpose", "why": "x"}), good, r))
    assert any("no item" in p for p in validate_plan(with_items(pick), good, r))
    CFG["small_roster"] = 50
    small = search(good, agents, "abc")
    assert len(small["dimensions"]["d1"]) == 8 and small["wild"] == []       # everyone is shown, seat excluded
    CFG["small_roster"] = 3
    assert any("description" in p for p in roster_problems(agents + [{"name": "Thin", "description": "x", "file": "t.md", "text": ""}]))
    assert any("duplicate" in p for p in roster_problems(agents + agents[:1]))
    p = os.path.join(d, "x.card.json")
    json.dump(good, open(p, "w", encoding="utf-8"))
    sha = card_sha(p)
    res = dict(r, card_sha256=sha)
    json.dump(res, open(os.path.join(d, "x.result.json"), "w", encoding="utf-8"))
    assert any("no plan" in q for q in check_slug("x"))
    open(os.path.join(d, "x.plan.json"), "w", encoding="utf-8").write("{broken")
    assert any("x.plan.json" in q for q in check_slug("x"))
    json.dump(dict(plan, card_sha256=sha), open(os.path.join(d, "x.plan.json"), "w", encoding="utf-8"))
    assert check_slug("x") == []
    with open(os.path.join(d, "a0.md"), "a", encoding="utf-8") as f:
        f.write("changed\n")
    assert any("agent files changed" in q for q in check_slug("x")) and check_slug("x", roster=False) == []
    open(p, "a", encoding="utf-8").write(" ")
    assert any("card changed" in q for q in check_slug("x", roster=False))
    for shape in ([], None, "x", {"dimensions": ["x", "y"]}, dict(good, risks="financial"),
                  two({"id": "d2", "name": "x", "terms": [1, 2, 3]})):
        json.dump(shape, open(os.path.join(d, "w.card.json"), "w", encoding="utf-8"))
        assert any("w.card.json" in q for q in check_slug("w")), shape
    cfg_path = os.path.join(tempfile.mkdtemp(), "routing.json")
    json.dump({"trivial_cap": "4", "agents_dir": "a"}, open(cfg_path, "w", encoding="utf-8"))
    loaded = load_config(cfg_path)
    assert loaded["trivial_cap"] == 4 and os.path.isabs(loaded["agents_dir"])     # a quoted number must not crash the guard
    json.dump({"trivial_cap": "many"}, open(cfg_path, "w", encoding="utf-8"))
    assert load_config(cfg_path)["trivial_cap"] == DEFAULTS["trivial_cap"]
    json.dump(good, open(p, "w", encoding="utf-8"))
    json.dump(dict(r, card_sha256=card_sha(p)), open(os.path.join(d, "x.result.json"), "w", encoding="utf-8"))
    CFG["agents_dir"] = os.path.join(d, "missing")
    assert any("agents folder" in q for q in check_slug("x"))                     # a wrong path denies, it does not crash open
    CFG["agents_dir"] = d
    write_cfg = lambda obj: json.dump(obj, open(cfg_path, "w", encoding="utf-8"))
    write_cfg({"exempt_paths": ["", " "], "seats": "Solo", "limits": {"skip_share": "0.5"}, "agents_dir": None})
    loaded = load_config(cfg_path)
    assert loaded["exempt_paths"] == [] and loaded["seats"] == ["Solo"] and loaded["limits"]["skip_share"] == 0.5
    assert not loaded.get("config_error") and loaded["agents_dir"].endswith("agents")
    open(cfg_path, "w", encoding="utf-8-sig").write('{"trivial_cap": 5}')
    assert load_config(cfg_path)["trivial_cap"] == 5                              # a file saved with a BOM
    for text in ("{bad", "[]", '{"risks": {"tax": "(tax"}}', '{"risks": {"tax": "tax|"}}', '{"other_market_words": "(x"}'):
        open(cfg_path, "w", encoding="utf-8").write(text)
        assert load_config(cfg_path).get("config_error"), text
    open(os.path.join(d, "x.result.json"), "w", encoding="utf-8").write("[]")
    assert any("x.result.json" in q for q in check_slug("x"))
    print("agent_query selftest ok")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    if CFG["config_error"]:
        print(CFG["config_error"])
        sys.exit(1)
    if sys.argv[1:] == ["--roster"]:
        bad = roster_problems(load_agents())
        print("\n".join(bad) or "roster ok")
        sys.exit(1 if bad else 0)
    if sys.argv[1:2] == ["--check"] and len(sys.argv) == 3:
        path = sys.argv[2]
        bad = check_slug(os.path.basename(path)[:-len(".plan.json")], os.path.dirname(os.path.abspath(path)))
        print("\n".join(bad) or "plan valid")
        sys.exit(1 if bad else 0)
    if len(sys.argv) == 2 and sys.argv[1].endswith(".card.json"):
        sys.exit(run_query(sys.argv[1]))
    print(__doc__)
    sys.exit(2)
