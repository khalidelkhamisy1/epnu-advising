"""Read-only vault lint (VAULT-RULES 4, 10, 14): unapproved tags, broken wikilinks, notes left in the inbox,
rules file over the line limit. Changes nothing.

Usage: python vault_lint.py <vault> [--tags "#a #b"] [--inbox <folder>] [--rules <file>] [--max-lines 100]
                             [--scope <subfolder>]   (lint only that subfolder; links still resolve vault-wide)
       python vault_lint.py <vault> --tags-in-use      (tag counts, to propose the closed list)
       python vault_lint.py --selftest
Exit 1 if any finding, 0 if clean. A crash prints the error and exits 0 so it never blocks a session.
"""
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path

FENCE = re.compile(r"^```.*?^```", re.S | re.M)
INLINE_CODE = re.compile(r"`[^`\n]*`")
TAG = re.compile(r"(?<![\w#&/\[])#([A-Za-z][\w/-]*)")
FM_TAGS = re.compile(r"^tags:\s*\[?([^\]\n]*)\]?", re.M)
LINK = re.compile(r"!?\[\[([^\]|#^]*)")
LINK_SPAN = re.compile(r"\[\[[^\]]*\]\]|\]\([^)]*\)")
def notes(vault):  # skips dot folders (app config, trash, git) and node_modules
    return [p for p in vault.rglob("*.md")
            if not any(part.startswith(".") or part == "node_modules" for part in p.relative_to(vault).parts[:-1])]


def body(text):
    return INLINE_CODE.sub("", FENCE.sub("", text))


def tags_of(text):
    found = TAG.findall(LINK_SPAN.sub("", body(text)))  # [[Note (x)#Heading]] and url#anchor are not tags
    if text.startswith("---"):
        fm = text.split("---", 2)[1] if text.count("---") >= 2 else ""
        for line in FM_TAGS.findall(fm):
            found += [t.strip(" '\"#") for t in line.split(",") if t.strip(" '\"#")]
    return ["#" + t for t in found]


def lint(vault, approved=None, inbox=None, rules=None, max_lines=100, scope=None):
    files = notes(vault / scope) if scope else notes(vault)
    every = list(vault.rglob("*"))  # files and folders anywhere in the vault are valid link targets
    names = {p.name.lower() for p in every} | {p.stem.lower() for p in every if p.is_file()}
    findings = []
    for p in files:
        rel = p.relative_to(vault).as_posix()
        text = p.read_text(encoding="utf-8", errors="replace")
        if approved is not None:
            for t in sorted(set(tags_of(text)) - approved):
                findings.append(f"tag   {rel}: {t} not in the approved list")
        for target in LINK.findall(body(text)):
            target = target.strip()
            if target and Path(target).name.lower() not in names and Path(target).stem.lower() not in names:
                findings.append(f"link  {rel}: [[{target}]] points to no file")
    if inbox:
        waiting = [p for p in notes(vault) if p.relative_to(vault).parts[0] == inbox]
        if waiting:
            findings.append(f"inbox {inbox}: {len(waiting)} note(s) waiting to be processed")
    if rules:
        n = len(Path(rules).read_text(encoding="utf-8", errors="replace").splitlines())
        if n > max_lines:
            findings.append(f"rules {Path(rules).name}: {n} lines (limit {max_lines}); move folder rules into folder files")
    return findings


def tags_in_use(vault):
    return Counter(t for p in notes(vault) for t in tags_of(p.read_text(encoding="utf-8", errors="replace")))


def selftest():
    with tempfile.TemporaryDirectory() as d:
        v = Path(d)
        (v / "inbox").mkdir()
        (v / "notes").mkdir()
        (v / "notes" / "widget_plan.md").write_text(
            "---\ntags: [idea]\n---\n**Plan for Acme widget.** #idea #Ideas\nSee [[item_x]] and [[missing note|alias]].\n"
            "```\n#notatag [[not_a_link]]\n```\n`#code` heading:\n# Title\n", encoding="utf-8")
        (v / "notes" / "item_x.md").write_text("#howto back to [[widget_plan#Plan]], [[plan (v2)#Rule]], "
                                               "[web](https://x.io/a#frag)\n", encoding="utf-8")
        (v / "notes" / "plan (v2).md").write_text("#idea\n", encoding="utf-8")
        (v / "inbox" / "raw.md").write_text("messy capture\n", encoding="utf-8")
        rules = v / "RULES.md"
        rules.write_text("line\n" * 120, encoding="utf-8")
        f = lint(v, {"#idea", "#howto"}, "inbox", rules, 100)
        assert any("#Ideas not in" in x for x in f), f
        assert not any("#idea not in" in x or "#notatag" in x or "#code" in x or "#Title" in x for x in f), f
        assert any("[[missing note]]" in x for x in f), f
        assert not any("item_x" in x or "widget_plan#" in x or "not_a_link" in x for x in f), f
        assert any(x.startswith("inbox inbox: 1") for x in f), f
        assert any("120 lines" in x for x in f), f
        assert not any("#Rule" in x or "#frag" in x for x in f), f
        assert len(f) == 4, f
        assert tags_in_use(v)["#idea"] == 3, tags_in_use(v)
        (v / "inbox" / "raw.md").unlink()
        rules.write_text("short\n", encoding="utf-8")
        assert len(lint(v, None, "inbox", rules)) == 1  # only the broken link remains
        (v / "Logs").mkdir()
        (v / "Logs" / "day_one.md").write_text("x", encoding="utf-8")
        (v / "notes" / "log_ref.md").write_text("[[day_one]] [[Logs]]", encoding="utf-8")
        assert lint(v, scope="notes") == [x for x in lint(v) if "notes/" in x]  # scope narrows, links resolve vault-wide
    print("selftest PASS")


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # non-ASCII note names on a legacy console
    if "--selftest" in argv:
        return selftest()
    opts = {"--tags": None, "--inbox": None, "--rules": None, "--max-lines": "100", "--scope": None}
    paths, it = [], iter(argv)
    for a in it:
        if a in opts:
            opts[a] = next(it)
        elif a != "--tags-in-use":
            paths.append(a)
    vault = Path(paths[0]) if paths else Path(".")
    if "--tags-in-use" in argv:
        for tag, n in tags_in_use(vault / opts["--scope"] if opts["--scope"] else vault).most_common():
            print(f"{n:5}  {tag}")
        return 0
    approved = set(opts["--tags"].split()) if opts["--tags"] else None
    findings = lint(vault, approved, opts["--inbox"], opts["--rules"], int(opts["--max-lines"]), opts["--scope"])
    print("\n".join(findings) if findings else "clean")
    return 1 if findings else 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except AssertionError:
        raise
    except Exception as e:  # never block the session
        print(f"vault_lint error (ignored): {e}")
        sys.exit(0)
