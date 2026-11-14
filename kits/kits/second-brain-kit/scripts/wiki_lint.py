#!/usr/bin/env python3
"""wiki_lint.py - deterministic checks for a model-maintained markdown wiki. No model inside.

  status                  raw files NEW / CHANGED / DELETED since their last ingest
  done <raw> <page...>    record that <raw> was ingested into these pages (stamps its hash)
  lint                    frontmatter, sources exist, links resolve, quotes in source, TODO, orphans, stale
  index                   rewrite the index page from frontmatter titles
  --selftest              run on a throwaway sample wiki

Paths come from env or defaults: WIKI_ROOT (.), WIKI_RAW (raw), WIKI_DIR (wiki), WIKI_MANIFEST (.wiki/manifest.json).
Quote line format: > "exact text" - raw/<file>   (hyphen or long dash). Exit 2 = problems found.
Standard library only."""
import hashlib, json, os, pathlib, re, sys, tempfile

LINK = re.compile(r"\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]")
QUOTE = re.compile(r'^>\s*"(.+?)"\s*[—–-]+\s*(\S+)\s*$', re.M)
SKIP = ("index", "hot", "log")  # hub pages: no frontmatter needed, never orphans
NEED = ("title", "sources", "updated")


class Wiki:
    def __init__(self, root):
        self.root = pathlib.Path(root).resolve()
        self.raw = self.root / os.environ.get("WIKI_RAW", "raw")
        self.wiki = self.root / os.environ.get("WIKI_DIR", "wiki")
        self.manifest = self.root / os.environ.get("WIKI_MANIFEST", ".wiki/manifest.json")

    def rel(self, p): return p.relative_to(self.root).as_posix()
    def sha(self, p): return hashlib.sha256(p.read_bytes()).hexdigest()[:16]
    def load(self): return json.loads(self.manifest.read_text("utf-8")) if self.manifest.exists() else {}
    def raws(self): return sorted(p for p in self.raw.rglob("*") if p.is_file())
    def pages(self): return sorted(self.wiki.rglob("*.md"))

    def status(self, out=print):
        m, todo = self.load(), []
        for p in self.raws():
            k = self.rel(p)
            if k not in m: todo.append(("NEW", k))
            elif m[k]["sha"] != self.sha(p): todo.append(("CHANGED", k))
        todo += [("DELETED", k) for k in m if not (self.root / k).exists()]
        for s, k in todo: out(f"{s} {k}")
        return todo

    def done(self, raw, pages):
        p = self.root / raw
        missing = [x for x in [raw] + pages if not (self.root / x).exists()]
        if missing: print("no such file:", ", ".join(missing)); return 1
        m = self.load(); m[raw] = {"sha": self.sha(p), "pages": pages}
        self.manifest.parent.mkdir(parents=True, exist_ok=True)
        self.manifest.write_text(json.dumps(m, indent=2, sort_keys=True), "utf-8"); return 0

    def lint(self):
        errs, names, text = [], {}, {}
        for p in self.pages(): names[p.stem] = p; text[p] = p.read_text("utf-8")
        inbound = dict.fromkeys(names, 0)
        for p, t in text.items():
            for l in LINK.findall(t):
                l = l.strip()
                if l in names:
                    if names[l] != p: inbound[l] += 1
                else: errs.append(f"{self.rel(p)}: broken link [[{l}]]")
            if p.stem in SKIP: continue
            fm = frontmatter(t)
            if fm is None: errs.append(f"{self.rel(p)}: missing frontmatter"); continue
            errs += [f"{self.rel(p)}: frontmatter lacks '{n}'" for n in NEED if n not in fm]
            for src in re.findall(r"[^\s,\[\]\"']+/[^\s,\[\]\"']+", fm.get("sources", "")):
                if not (self.root / src).exists(): errs.append(f"{self.rel(p)}: source {src} does not exist")
            for q, src in QUOTE.findall(t):
                f = self.root / src
                if not f.exists(): errs.append(f"{self.rel(p)}: quote cites missing {src}")
                elif " ".join(q.split()) not in " ".join(f.read_text("utf-8").split()):
                    errs.append(f'{self.rel(p)}: QUOTE NOT IN SOURCE -> "{q[:50]}" ({src})')
            if "TODO" in t: errs.append(f"{self.rel(p)}: unresolved TODO")
        errs += [f"{self.rel(names[n])}: orphan (no inbound links)" for n, c in inbound.items() if c == 0 and n not in SKIP]
        for k, v in self.load().items():
            if (self.root / k).exists() and self.sha(self.root / k) != v["sha"]:
                errs.append(f"{k}: changed since ingest, pages stale: {', '.join(v['pages'])}")
        return errs

    def index(self):
        rows = []
        for p in self.pages():
            if p.stem in SKIP: continue
            fm = frontmatter(p.read_text("utf-8")) or {}
            rows.append(f"- [[{p.stem}]] - {fm.get('title', p.stem)} ({fm.get('updated', '?')})")
        (self.wiki / "index.md").write_text("# Index\n\n" + "\n".join(rows) + "\n", "utf-8")
        return len(rows)


def frontmatter(text):
    text = text.replace("\r\n", "\n")
    if not text.startswith("---\n"): return None
    end = text.find("\n---", 4)
    if end < 0: return None
    return {a.strip(): b.strip() for a, _, b in (l.partition(":") for l in text[4:end].splitlines() if ":" in l)}


def selftest():
    with tempfile.TemporaryDirectory() as d:
        r = pathlib.Path(d)
        (r / "raw").mkdir(); (r / "wiki").mkdir()
        (r / "raw/widget.md").write_text("The widget joins two parts with a hinge.", "utf-8")
        good = '---\ntitle: Widget\nsources: raw/widget.md\nupdated: 2026-01-01\n---\nSee [[hinge]].\n> "joins two parts" - raw/widget.md\n'
        (r / "wiki/widget.md").write_text(good, "utf-8")
        (r / "wiki/hinge.md").write_text('---\ntitle: Hinge\nsources: raw/widget.md\nupdated: 2026-01-01\n---\n[[widget]]\n', "utf-8")
        w = Wiki(r)
        assert [s for s, _ in w.status(out=lambda *_: None)] == ["NEW"]
        assert w.done("raw/widget.md", ["wiki/widget.md", "wiki/hinge.md"]) == 0
        assert w.status(out=lambda *_: None) == [] and w.lint() == [], w.lint()
        (r / "wiki/widget.md").write_text(good.replace("joins two parts", "invented in 1941") + "[[nowhere]] TODO\n", "utf-8")
        (r / "wiki/lonely.md").write_text("---\ntitle: Lonely\nsources: raw/gone.md\n---\n", "utf-8")
        (r / "raw/widget.md").write_text("Edited after ingest.", "utf-8")
        got = "\n".join(w.lint())
        for want in ("QUOTE NOT IN SOURCE", "broken link [[nowhere]]", "unresolved TODO", "lacks 'updated'",
                     "source raw/gone.md does not exist", "lonely.md: orphan", "changed since ingest, pages stale"):
            assert want in got, f"missing: {want}\n{got}"
        assert w.index() == 3
    print("selftest ok: clean wiki passes, 7 planted faults caught")
    return 0


def main(argv):
    if "--selftest" in argv: return selftest()
    w = Wiki(os.environ.get("WIKI_ROOT", "."))
    c, a = (argv[0] if argv else ""), argv[1:]
    try:
        if c == "status": n = len(w.status()); print(f"pending: {n}", file=sys.stderr); return 0
        if c == "done" and len(a) >= 2: return w.done(a[0], a[1:])
        if c == "lint":
            errs = w.lint()
            for e in errs: print(e, file=sys.stderr)
            print(f"lint: {len(errs)} problem(s)", file=sys.stderr)
            return 2 if errs else 0
        if c == "index": print(f"index: {w.index()} pages"); return 0
    except Exception as e:  # a crash never blocks the session
        print(f"wiki_lint crashed: {e}", file=sys.stderr); return 0
    print(__doc__); return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
