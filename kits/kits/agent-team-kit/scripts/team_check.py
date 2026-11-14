"""Format check for a team job folder (brief, research, draft, review, final). Checks the handoffs, not the truth:
a pass means "format check passed", never "verified" (TEAM-RULES rule 14).

Usage:  python team_check.py <job folder> | --selftest
Findings print numbered; [fix] = must change before the person sees it, [note] = say it in the report. Exit 1 on any [fix].
Checks:
  - brief.md has a '## Done when' list; research.md exists
  - review.md has issue lines 'HIGH|MEDIUM|LOW | where | problem | why' and a VERDICT line
  - verdict not SHIP: final.md has '## Resolutions' with a line per HIGH/MEDIUM issue, and review-2.md has a verdict
  - the last review has no HIGH issue and no 'not met' done line
  - [NEEDS RESEARCH: ...] left in the deliverable (note: open item for the person)
Stdlib only.
"""
import re
import sys
import tempfile
from pathlib import Path

VERDICTS = {"SHIP", "FIX THEN SHIP", "REWRITE"}
ISSUE = re.compile(r"^[\s\-*]*\**(HIGH|MEDIUM|LOW)\**\s*\|", re.M)   # bullets and bold count too
DONE = re.compile(r"^[\s\-*]*done\s*\|", re.I)


def read(folder, name):
    p = folder / name
    return p.read_text(encoding="utf-8") if p.exists() else None


def section(text, head):
    m = re.search(rf"^##\s*{re.escape(head)}\s*$(.*?)(?=^##\s|\Z)", text, re.M | re.S | re.I)
    return [l for l in m.group(1).splitlines() if l.strip().lstrip("-* ").strip()] if m else None


def verdict(text):
    m = re.findall(r"^\s*VERDICT:\s*(.+?)\s*$", text, re.M)
    return m[-1].upper() if m else None


def check(folder):
    folder, out = Path(folder), []
    brief = read(folder, "brief.md")
    if brief is None:
        out.append("[fix] brief.md missing")
    elif not section(brief, "Done when"):
        out.append("[fix] brief.md has no '## Done when' list")
    if read(folder, "research.md") is None:
        out.append("[fix] research.md missing")
    review = read(folder, "review.md")
    if review is None:
        return out + ["[fix] review.md missing: the critic has not run"]
    v = verdict(review)
    if v not in VERDICTS:
        return out + [f"[fix] review.md has no valid VERDICT line (got {v})"]
    last, deliverable = review, read(folder, "draft.md")
    if v != "SHIP":
        final = read(folder, "final.md")
        if final is None:
            return out + [f"[fix] verdict {v} but final.md missing"]
        deliverable = final
        need = len([s for s in ISSUE.findall(review) if s != "LOW"])
        res = section(final, "Resolutions")
        if res is None:
            out.append("[fix] final.md has no '## Resolutions' section")
        elif len(res) < need:
            out.append(f"[fix] {need} HIGH/MEDIUM issues in review.md, {len(res)} resolution lines in final.md")
        last = read(folder, "review-2.md")
        if last is None:
            return out + ["[fix] review-2.md missing: the critic did not re-review final.md"]
        v2 = verdict(last)
        if v2 not in VERDICTS:
            out.append(f"[fix] review-2.md has no valid VERDICT line (got {v2})")
        elif v2 != "SHIP":
            out.append(f"[note] second verdict {v2}: no third round, hand the open issues to the person")
    highs = len([s for s in ISSUE.findall(last) if s == "HIGH"])
    if highs:
        out.append(f"[fix] {highs} HIGH issue(s) in the last review")
    done = [l for l in last.splitlines() if DONE.match(l)]
    unmet = [l for l in done if re.search(r"not met|partial", l.split("|", 2)[-1], re.I)]
    want = len(section(brief or "", "Done when") or [])
    if len(done) < want:
        out.append(f"[fix] brief has {want} done line(s), the last review checks {len(done)}")
    if unmet:
        out.append(f"[fix] {len(unmet)} done line(s) not met in the last review")
    gaps = re.findall(r"\[NEEDS RESEARCH:[^\]]*\]", deliverable or "")
    if gaps:
        out.append(f"[note] {len(gaps)} [NEEDS RESEARCH] left for the person: {gaps[0]}")
    return out


def selftest():
    def run(files):
        d = Path(tempfile.mkdtemp())
        for k, v in files.items():
            (d / k).write_text(v, encoding="utf-8")
        return check(d)
    base = {"brief.md": "# B\n## Done when\n- one ask at the end\n", "research.md": "- fact source_x line 2\n"}
    ok = dict(base, **{"draft.md": "text", "review.md": "done | one ask | met\nVERDICT: SHIP\n"})
    assert run(ok) == [], run(ok)
    assert any("Done when" in f for f in run(dict(ok, **{"brief.md": "# B\n"})))
    assert any("VERDICT" in f for f in run(dict(ok, **{"review.md": "HIGH | p1 | x | y\n"})))
    fix = dict(base, **{"review.md": "HIGH | p1 | no source | wrong\nMEDIUM | p2 | vague | unclear\nLOW | p3 | word | w\n"
                                     "VERDICT: FIX THEN SHIP\n"})
    assert any("final.md missing" in f for f in run(fix))
    short = dict(fix, **{"final.md": "text\n## Resolutions\n- p1 | fixed\n"})
    assert any("2 HIGH/MEDIUM issues" in f for f in run(short))
    full = dict(short, **{"final.md": "text [NEEDS RESEARCH: date]\n## Resolutions\n- p1 | fixed\n- p2 | fixed\n"})
    assert any("review-2.md missing" in f for f in run(full))
    good = dict(full, **{"review-2.md": "done | one ask | met\nVERDICT: SHIP\n"})
    got = run(good)
    assert len(got) == 1 and got[0].startswith("[note]") and "NEEDS RESEARCH" in got[0], got
    bad = dict(full, **{"review-2.md": "HIGH | p1 | still | x\ndone | one ask | not met\nVERDICT: FIX THEN SHIP\n"})
    got = " ".join(run(bad))
    assert "1 HIGH" in got and "not met" in got and "no third round" in got, got
    assert any("1 HIGH" in f for f in run(dict(ok, **{"review.md": "- **HIGH** | p1 | x | y\ndone | one ask | met\nVERDICT: SHIP\n"})))
    assert any("not met" in f for f in run(dict(ok, **{"review.md": "done | one ask | not met - no ask\nVERDICT: SHIP\n"})))
    assert any("checks 0" in f for f in run(dict(ok, **{"review.md": "VERDICT: SHIP\n"})))
    print("team_check selftest ok")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    if sys.argv[1] == "--selftest":
        selftest()
        sys.exit(0)
    try:
        found = check(sys.argv[1])
    except Exception as e:   # a crash never blocks the session
        print(f"team_check crashed: {e!r}")
        sys.exit(0)
    for i, f in enumerate(found, 1):
        print(f"{i}. {f}")
    print("team_check: format check passed" if not any(f.startswith("[fix]") for f in found) else "team_check: FIX")
    sys.exit(1 if any(f.startswith("[fix]") for f in found) else 0)
