"""Makes every specialist a read-only adviser: adds model and tools to its frontmatter.
Idempotent; rerun after any roster update. Seats and _TEMPLATE files are left alone.
Usage: python agent_frontmatter.py [--dry-run] | --selftest
"""
import os, re, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import agent_query as aq  # noqa: E402


def fix_text(text, model, tools):
    m = re.match(r"---(\r?\n)(.*?)\r?\n---", text, re.S)
    if not m:
        return text
    nl, lines = m.group(1), m.group(2).split(m.group(1))
    at = next((i for i, l in enumerate(lines) if l.startswith("tools:")), None)
    if at is None:
        lines.append("tools: " + tools)
    else:
        end = at + 1
        while end < len(lines) and lines[end].lstrip().startswith("- "):   # a multi-line list
            end += 1
        if re.search(r"\b(?:Write|Edit|MultiEdit|NotebookEdit|Bash|PowerShell)\b", " ".join(lines[at:end])):
            lines[at:end] = ["tools: " + tools]
    if model and not any(l.startswith("model:") for l in lines):
        lines.append("model: " + model)
    return "---" + nl + nl.join(lines) + text[m.end(2):]


def main(dry=False):
    changed, folder = 0, aq.CFG["agents_dir"]
    seats = set(aq.CFG["seats"])
    for a in aq.load_agents():
        if a["name"] in seats:
            continue
        p = os.path.join(folder, a["file"])
        with open(p, encoding="utf-8", newline="") as fh:
            old = fh.read()
        new = fix_text(old, aq.CFG["specialist_model"], aq.CFG["specialist_tools"])
        if new != old:
            changed += 1
            if not dry:
                with open(p, "w", encoding="utf-8", newline="") as fh:
                    fh.write(new)
    print(f"{changed} files {'would change' if dry else 'changed'}")
    return 0


def parse_args(argv):
    if argv not in ([], ["--dry-run"]):
        print(__doc__)
        raise SystemExit(2)
    return argv == ["--dry-run"]


def selftest():
    model, tools = "model_x", "Read, Grep"
    fix = lambda t: fix_text(t, model, tools)
    no_lines = "---\nname: A\ndescription: d\n---\n\n# Body\ntools: not a field\n"
    once = fix(no_lines)
    assert "model: model_x" in once and "tools: Read, Grep" in once and fix(once) == once
    assert once.split("\n---", 1)[1] == no_lines.split("\n---", 1)[1]
    assert "Write" not in fix("---\nname: B\ntools: Read, Write\n---\nB\n")
    assert "\r\nmodel: model_x\r\n" in fix("---\r\nname: C\r\n---\r\nC\r\n")
    kept = "---\nname: D\nmodel: other\ntools: Read\n---\n"
    assert fix(kept) == kept and fix("no frontmatter\n") == "no frontmatter\n"
    d = tempfile.mkdtemp()
    p = os.path.join(d, "a.md")
    with open(p, "w", encoding="utf-8") as f:
        f.write(no_lines)
    aq.CFG.update(agents_dir=d, seats=[], specialist_model=model, specialist_tools=tools)
    assert main(dry=True) == 0 and open(p, encoding="utf-8").read() == no_lines   # a dry run counts and writes nothing
    listed = fix("---\nname: E\ntools:\n  - Read\n  - Write\nmodel: m\n---\n")
    assert "Write" not in listed and "- Read" not in listed and "tools: Read, Grep" in listed
    assert "Bash" not in fix("---\nname: F\ntools: Read, Bash\n---\n")
    assert parse_args(["--dry-run"]) is True and parse_args([]) is False
    try:
        parse_args(["--dryrun"])
        raise AssertionError("an unknown argument must not run for real")
    except SystemExit as e:
        assert e.code == 2
    print("agent_frontmatter selftest ok")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(selftest() if sys.argv[1:] == ["--selftest"] else main(parse_args(sys.argv[1:])))
