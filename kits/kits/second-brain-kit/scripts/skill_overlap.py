"""Rival-skill check: lists skill pairs that claim the same job, so one can be merged into the other.
Two skills for one job loaded side by side: the agent follows one and drops the other's rules (SECOND-BRAIN rule 16).
A pair is flagged when the names match (`brainstorming` vs `pack-brainstorming`) or the descriptions share
most of their content words (Jaccard >= --min, default 0.5). Read-only; stdlib only; a crash never blocks.
Usage:  python skill_overlap.py [--plugins installed_plugins.json] [--min 0.5] SKILLS_DIR...
        python skill_overlap.py --selftest
SKILLS_DIR holds one folder per skill with a SKILL.md; --plugins adds <installPath>/skills/* of each installed plugin.
"""
import json, os, re, sys

STOP = set("""a an and are as at be by can for from has have in into is it its of on or the this that to use used
using when with without your you any all also only not more most other than then them they will via do does each
just like such these those what which who how about after before over under user users asks ask wants want skill
skills claude whenever""".split())


def frontmatter(path):
    try:
        text = open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return None
    m = re.match(r"---\s*\n(.*?)\n---", text, re.S)
    head = m.group(1) if m else ""
    name = re.search(r"^name:\s*(.+)$", head, re.M)
    desc = re.search(r"^description:\s*(.+?)(?=^\w[\w-]*:|\Z)", head, re.M | re.S)
    return ((name.group(1) if name else os.path.basename(os.path.dirname(path))).strip().strip("'\""),
            (desc.group(1) if desc else "").strip().strip("'\""))


def collect(dirs, plugins=None):
    """[(label, name, description)] for every <dir>/*/SKILL.md and every installed plugin's skills/*/SKILL.md."""
    roots = [(d, f"[{os.path.basename(os.path.dirname(os.path.dirname(os.path.abspath(d)))) or d}] ") for d in dirs]
    if plugins and os.path.isfile(plugins):
        for key, inst in json.load(open(plugins, encoding="utf-8")).get("plugins", {}).items():
            for i in inst if isinstance(inst, list) else [inst]:
                roots.append((os.path.join(i.get("installPath", ""), "skills"), key.split("@")[0] + ":"))
    out = []
    for root, prefix in roots:
        for sub in sorted(os.listdir(root)) if os.path.isdir(root) else []:
            fm = None if sub.startswith("_") else frontmatter(os.path.join(root, sub, "SKILL.md"))  # _TEMPLATE folders
            if fm:
                out.append((prefix + sub, fm[0], fm[1]))
    return out


def words(text):
    return {w for w in re.findall(r"[a-z][a-z-]{3,}", text.lower()) if w not in STOP}


def same_name(a, b):
    a, b = a.split(":")[-1].lower(), b.split(":")[-1].lower()
    return a == b or a.endswith("-" + b) or b.endswith("-" + a)


def siblings(na, da, nb, db):
    """One family, different targets (`acme-delegate` / `widget-delegate`): each name has its own word,
    and each description says its own word and not the other's."""
    ta, tb = set(re.split(r"[-:_]", na.lower())), set(re.split(r"[-:_]", nb.lower()))
    own_a, own_b = ta - tb, tb - ta
    has = lambda w, text: re.search(r"\b" + re.escape(w) + r"\b", text.lower()) is not None
    return (any(has(w, da) and not has(w, db) for w in own_a if len(w) > 1)
            and any(has(w, db) and not has(w, da) for w in own_b if len(w) > 1))


def rivals(skills, min_score=0.5):
    """[(score, label_a, label_b, why)] sorted high first. Identical description = one skill installed twice."""
    out = []
    for i, (la, na, da) in enumerate(skills):
        wa = words(da)
        for lb, nb, db in skills[i + 1:]:
            wb = words(db)
            j = len(wa & wb) / len(wa | wb) if wa and wb else 0.0
            if same_name(na, nb) or (j >= min_score and not siblings(na, da, nb, db)):
                why = "same description" if da and da == db else ("same name" if same_name(na, nb) else "same job words")
                out.append((round(max(j, 1.0 if why != "same job words" else j), 2), la, lb, why))
    return sorted(out, key=lambda r: (-r[0], r[1]))


def selftest():
    import tempfile
    d = tempfile.mkdtemp()
    def mk(folder, name, desc):
        os.makedirs(os.path.join(d, folder))
        open(os.path.join(d, folder, "SKILL.md"), "w", encoding="utf-8").write(f"---\nname: {name}\ndescription: {desc}\n---\nbody\n")
    mk("ingest", "ingest", "Ingest new sources from the inbox into wiki pages and link them.")
    mk("acme-ingest", "acme-ingest", "Ingest sources from inbox folder into wiki pages, update links.")
    mk("invoice", "invoice", "Draft a customer invoice for item_x as a PDF.")
    mk("acme-delegate", "acme-delegate", "Hand a coding task to the Acme CLI and review its diff.")
    mk("widget-delegate", "widget-delegate", "Hand a coding task to the Widget CLI and review its diff.")
    mk("_TEMPLATE-x", "x", "Ingest new sources from the inbox into wiki pages and link them.")
    mk("broken", "broken", "x")
    os.remove(os.path.join(d, "broken", "SKILL.md"))           # folder without SKILL.md is skipped
    found = rivals(collect([d]))
    tag = f"[{os.path.basename(os.path.dirname(os.path.dirname(d)))}] "
    assert [(a, b) for _, a, b, _ in found] == [(tag + "acme-ingest", tag + "ingest")], found
    assert found[0][3] == "same name" and same_name("pack:brainstorming", "brainstorming")
    assert not same_name("ingest", "digest")
    assert siblings("acme-delegate", "the Acme CLI", "pi-delegate", "the pi CLI")
    assert not siblings("copi-delegate", "the copi CLI", "pi-delegate", "the copi CLI too")  # word match, not substring
    assert rivals(collect([d]), 0.99)[0][1:3] == (tag + "acme-ingest", tag + "ingest")  # name match ignores --min
    assert collect([os.path.join(d, "missing")]) == []
    print("skill_overlap selftest ok")
    return 0


def main(argv):
    plugins, min_score, dirs = None, 0.5, []
    it = iter(argv)
    for a in it:
        if a == "--plugins":
            plugins = next(it, None)
        elif a == "--min":
            min_score = float(next(it, "0.5"))
        else:
            dirs.append(os.path.expanduser(a))
    skills = collect(dirs, plugins and os.path.expanduser(plugins))
    found = rivals(skills, min_score)
    for score, a, b, why in found:
        print(f"[rival] {a} <-> {b} ({why}, {score})")
    print(f"{len(found)} rival pair(s) in {len(skills)} skills" + (" - merge each pair into one skill" if found else ""))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    try:
        sys.exit(main(sys.argv[1:]))
    except Exception as e:  # a crash never blocks the session
        print(f"skill_overlap error (no result): {e!r}", file=sys.stderr)
        sys.exit(0)
