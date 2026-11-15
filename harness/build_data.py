"""Build clean data from the originals (step 2). Reads sources/raw/, writes data/clean/*.json + REPORT.md.

  students.json  id, name (Excel), email, phone, national_id, group, cohort, active
  groups.json    code, cohort, number, expected_count, advisors [2 canonical names]
  staff.json     name, title, is_advisor, group
  duties.json    reports{name: coordinated, tutorials, labs, attendance, totals}, sessions[], summary{...}
  REPORT.md      counts and IDs only - no names, no national IDs, no phones

Rules (memory/left-students.md): Excel-only student = left -> skipped; group-only student = inactive (no national ID).
Names: data/aliases.json maps every spelling to one canonical name; an unknown name raises (stops the import).
Usage: python harness/build_data.py   |   python harness/build_data.py --selftest
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RAW = os.path.join(ROOT, "sources", "raw")
OUT = os.path.join(ROOT, "data", "clean")
ALIASES = os.path.join(ROOT, "data", "aliases.json")
TA_PDF = "TAs_Workload_and_Duty_Reports.pdf"
GROUPS_PDF = "مجموعات الارشاد الاكاديمي.pdf"
STUDENTS_XLSX = "طلاب برنامج الصيدلة الاكلينيكية.xlsx"
COHORTS = {"FIRST YEAR": "First Year", "SECOND YEAR": "Second Year", "THIRD YEAR": "Third Year", "FOURTH YEAR": "Fourth Year"}
BIDI = re.compile("[‪-‮‎‏]")
ARABIC = re.compile(r"[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]+")
DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"]


def clean(t):
    return BIDI.sub("", t or "")


def norm_space(t):
    return re.sub(r"\s+", " ", t or "").strip()


class Names:
    """Canonical staff names. Unknown spelling -> KeyError (the import stops; add an alias)."""

    def __init__(self, path=ALIASES):
        data = json.load(open(path, encoding="utf-8"))
        self.canon = set(data["canonical"])
        self.alias = {self.key(k): v for k, v in data["aliases"].items()}
        self.context = data.get("context_aliases", [])   # [{"name": short, "title": ..., "course_contains": ..., "to": ...}]
        for v in list(self.alias.values()) + [c["to"] for c in self.context]:
            assert v in self.canon, f"alias target not canonical: {v}"

    @staticmethod
    def key(s):
        return re.sub(r"[^a-z]", "", s.lower())

    def __call__(self, raw, title="", course=""):
        raw = norm_space(raw)
        for c in self.context:
            if self.key(raw) == self.key(c["name"]) and c.get("title", title) == title and c["course_contains"] in course:
                return c["to"]
        for c in self.canon:
            if self.key(c) == self.key(raw):
                return c
        if self.key(raw) in self.alias:
            return self.alias[self.key(raw)]
        raise KeyError(f"unknown staff name {raw!r} (title={title!r}, course={course!r}) - add it to data/aliases.json")


# ---------------------------------------------------------------- students and groups
def read_students(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    out = {}
    for r in wb.active.iter_rows(min_row=3, values_only=True):
        if not r or not r[0]:
            continue
        sid = str(r[0]).strip()
        phone = None if r[3] is None else str(r[3]).strip()
        if phone and re.fullmatch(r"201\d{9}", phone):       # 2010... stored as a number lost its leading 0
            phone = "0" + phone[2:]
        out[sid] = {"id": sid, "name": norm_space(str(r[1])), "email": (r[2] or "").strip() or None,
                    "phone": phone, "national_id": str(r[4]).strip() if r[4] else None}
    return out


def read_groups(path, names):
    import pymupdf
    doc = pymupdf.open(path)
    over = clean(doc[0].get_text())
    groups = {}
    for code, cohort, num, cnt in re.findall(r"(AG-\d\d)\n(First|Second|Third|Fourth) Year\n(\d+)\n(\d+)\n", over):
        groups[(f"{cohort} Year", int(num))] = {"code": code, "cohort": f"{cohort} Year", "number": int(num),
                                                "expected_count": int(cnt), "advisors": [], "advisor_titles": {}}
    members = {}
    for page in doc[1:]:
        t = clean(page.get_text())
        m = re.search(r"(FIRST|SECOND|THIRD|FOURTH) YEAR\s+·\s+GROUP (\d+)", t)
        if not m:
            continue
        g = groups[(COHORTS[m.group(1) + " YEAR"], int(m.group(2)))]
        a = re.search(r"ACADEMIC ADVISOR\nACADEMIC ADVISOR\n([^\n]+)\n([^\n]+)\n([^\n]+)\n([^\n]+)\n", t)
        if a and not g["advisors"]:
            for title, raw in ((a.group(1), a.group(3)), (a.group(2), a.group(4))):
                n = names(raw)
                g["advisors"].append(n)
                g["advisor_titles"][n] = title.strip()
        for sid in re.findall(r"(?m)^\d{1,3}\n(2[3-6]\d{6})", t):
            members.setdefault(sid, set()).add(g["code"])
    return sorted(groups.values(), key=lambda g: g["code"]), members


# ---------------------------------------------------------------- TA file: summary tables
def _rows(page):
    return page.find_tables().tables[0].extract()


def _is_name(c):
    return bool(c) and bool(re.match(r"^[A-Z][a-z]", c.strip()))


def summary_totals(page, names):
    """Rows 'Name ... total' -> {canonical: total}; wrapped names are joined with the next row."""
    recs, cur = [], None
    for r in _rows(page):
        if r[0] and all(c is None for c in r[1:]) and cur:        # wrapped name tail: other cells merged (None)
            cur["name"] += " " + r[0]
        elif _is_name(r[0]):
            cur = {"name": r[0], "total": None}
            recs.append(cur)
        if cur and cur["total"] is None and r[-1] and re.fullmatch(r"[\d.]+", str(r[-1]).strip()):
            cur["total"] = float(str(r[-1]).strip())
    out = {}
    for rec in recs:
        if rec["total"] is None:
            raise ValueError(f"no total for {rec['name']!r} on page {page.number + 1}")
        out[names(rec["name"].replace("\n", " "))] = rec["total"]
    return out


def coordinators(page, names):
    """Merged-cell table: assign course rows and names to blocks between the separator lines (LESSONS)."""
    seps = sorted({round(d["rect"].y0) for d in page.get_drawings()
                   if 300 <= d["rect"].x0 < 320 and d["rect"].width > 200 and d["rect"].height <= 1.5
                   and d.get("fill") and abs(d["fill"][0] - 0.663) < 0.01})
    t = page.find_tables().tables[0]
    blocks = {}
    for row in t.rows:
        c0, c1 = row.cells[0], row.cells[1]
        y = (c0[1] + c0[3]) / 2
        b = next((i for i in range(len(seps) - 1) if seps[i] <= y < seps[i + 1]), None)
        if b is None:
            continue
        course = norm_space(page.get_textbox(pymupdf_rect(c0)))
        who = norm_space(page.get_textbox(pymupdf_rect(c1)))
        if course in ("Course", "") or ARABIC.search(course):
            continue
        e = blocks.setdefault(b, {"courses": [], "name": None})
        e["courses"].append(course)
        if who:
            e["name"] = names(who)
    out = {}
    for e in blocks.values():
        if e["name"] is None:
            raise ValueError(f"coordinator block without a name: {e['courses']}")
        for c in e["courses"]:
            out[c] = e["name"]
    return out


def pymupdf_rect(c):
    import pymupdf
    return pymupdf.Rect(*c)


# ---------------------------------------------------------------- TA file: lab schedules
def lab_sessions(page, names, courses):
    """Practical schedule page -> sessions. Columns 2-5 = time slots; a cell is a course name, a
    '[Group X: a–b] Title Name' line, or the wrapped tail of a name."""
    title = norm_space(re.search(r"Practical Schedule – ([^\n]+)", page.get_text()).group(1))
    cohort, day = [s.strip() for s in title.split("–")]
    rows = _rows(page)
    times = next(r for r in rows if r[2] and "AM" in r[2])[2:6]
    out, course, last = [], [None] * 4, [None] * 4
    lab, week = None, None
    for r in rows:
        if r[0] and re.match(r"Group ([AB])\b", r[0].strip()):
            week = r[0].strip()[6]
        if r[1] and r[1].startswith("Lab "):
            lab = r[1].strip()
        for j in range(4):
            c = norm_space(r[j + 2])
            if not c:
                continue
            # "[Group A4: 71–93]", "[Group 8: 161–180]", "[Group XA: Off Semester]", "[Group X: <arabic>]";
            # title and name may wrap onto the next row
            # Seen variants (survey 2026-11-11): no title ("] Merna Tayel"), title split ("] Teaching" / "Assistant X"),
            # whole title+name on the next row. So: collect the tail text first, split title/name at the end.
            m = re.match(r"\[Group ([A-Z]{0,2}\d*)(?::\s*([^\]]*))?\]\s*(.*)$", c)
            if m:
                cur = {"cohort": cohort, "day": day, "time": norm_space(times[j]), "lab": lab, "course": course[j],
                       "section": m.group(1), "range": norm_space(ARABIC.sub("", m.group(2) or "")) or None,
                       "tail": m.group(3), "week": week}
                out.append(cur)
                last[j] = cur
            elif c in courses or c.startswith(("Pharm", "Medic", "Bio", "Phyto")) and len(c) > 12:
                course[j] = c
                last[j] = None
            elif last[j] is not None:                 # wrapped title/name tail
                last[j]["tail"] = norm_space(last[j]["tail"] + " " + c)
    for s in out:
        tail = s.pop("tail")
        if not s["course"]:
            raise ValueError(f"lab session without course on {title}: {s}")
        if not tail:            # source assigns no TA (e.g. repeat-student sections X1-X4): keep, flag in REPORT
            s["title"], s["ta"] = "", None
            continue
        t = re.match(r"((?:Teaching Assistant|Assistant Lecturer)\b)?\s*(.+)$", tail)
        s["title"] = t.group(1) or ""
        s["ta"] = names(t.group(2), s["title"], s["course"])
    return out


# ---------------------------------------------------------------- TA file: individual reports
def _hours(s):
    m = re.search(r"([\d.]+)\s*h", s or "")
    return float(m.group(1)) if m else 0.0


def ta_report(page, names):
    text = clean(page.get_text())
    lines = [l.strip() for l in text.splitlines() if l.strip() and not ARABIC.fullmatch(l.strip())]
    i = next(k for k, l in enumerate(lines) if l.startswith("Individual Academic Duties Report"))
    name = names(lines[i + 1])
    title = lines[i + 2].split("•")[0].strip()
    tables = page.find_tables().tables
    # KPI strip: "15 h  6 h  9 h  6 h  3" = teaching, tutorials, labs, attendance (or "Schedules"), courses coordinated
    kline = next(l for l in page.get_text(sort=True).splitlines() if re.match(r"^\s*[\d.]+ h\s+[\d.]+ h\s+[\d.]+ h", l))
    kpi = re.findall(r"[\d.]+ h|Schedules|\d+", kline)
    teaching, tut_kpi, labs_avg = _hours(kpi[0]), _hours(kpi[1]), _hours(kpi[2])
    rep = {"name": name, "title": title, "coordinated": [], "tutorials": [], "labs": [], "attendance": [],
           "special": [], "kpi": {"tutorials": tut_kpi, "courses_coordinated": int(kpi[-1])}}
    def bullets(rows):   # "▪ A\n▪ B wrapped\n tail" -> ["A", "B wrapped tail"]; wrapped lines belong to their bullet
        cell = next((c for r in rows[1:] for c in r if c and "▪" in c), "")
        return [norm_space(b) for b in cell.split("▪") if norm_space(b)]

    for t in tables:     # by header, not position: the KPI strip is not detected as a table on every page
        rows = t.extract()
        head = norm_space(rows[0][0])
        if head == "Coursework Coordination":
            rep["coordinated"] = bullets(rows)
        elif head == "Schedule Coordination":
            rep["special"] = bullets(rows)
        elif head == "Tutorials":
            for r in rows[2:]:
                if r[0] and r[0] != "Course":
                    rep["tutorials"].append({"course": norm_space(r[0]), "day": norm_space(r[1]), "hours": _hours(r[2])})
        elif head == "Practical Labs":
            cur = None
            for r in rows[2:]:
                cells = [norm_space(c) for c in r]
                if cells[0]:
                    cur = {"course": cells[0], "avg_hours": _hours(cells[-1])}
                    rep["labs"].append(cur)
                elif cur and not cur["avg_hours"] and cells[-1]:
                    cur["avg_hours"] = _hours(cells[-1])
        elif head == "Lecture Attendance Duty":
            for r in rows[2:]:
                cells = [norm_space(c) for c in r if c]
                if cells and cells[0] in DAYS:
                    rep["attendance"].append({"day": cells[0], "lectures": [x.strip() for x in cells[1].split(",")],
                                              "hours": _hours(cells[-1])})
    rep["totals"] = {"teaching": teaching, "labs": labs_avg,
                     "attendance": sum(a["hours"] for a in rep["attendance"])}
    return rep


# ---------------------------------------------------------------- build
def build():
    import pymupdf
    names = Names()
    students = read_students(os.path.join(RAW, STUDENTS_XLSX))
    groups, members = read_groups(os.path.join(RAW, GROUPS_PDF), names)
    gby = {g["code"]: g for g in groups}

    multi = {s: g for s, g in members.items() if len(g) > 1}
    if multi:
        raise ValueError(f"students in more than one group: {sorted(multi)}")
    out_students, left, missing = [], sorted(set(students) - set(members)), sorted(set(members) - set(students))
    for sid, gs in sorted(members.items()):
        code = next(iter(gs))
        s = students.get(sid) or {"id": sid, "name": None, "email": None, "phone": None, "national_id": None}
        out_students.append(dict(s, group=code, cohort=gby[code]["cohort"], active=bool(s["national_id"])))

    doc = pymupdf.open(os.path.join(RAW, TA_PDF))
    coord = coordinators(doc[3], names)
    courses = set(coord)
    sessions = []
    reports = {}
    for page in doc:
        t = page.get_text()
        if "Practical Schedule" in t:
            sessions += lab_sessions(page, names, courses)
        elif "Individual Academic Duties Report" in t:
            r = ta_report(page, names)
            reports[r["name"]] = r
    summary = {"workload": summary_totals(doc[0], names), "attendance": summary_totals(doc[1], names),
               "adjunct_workload": summary_totals(doc[2], names), "coordinators": coord}

    titles = {}
    for g in groups:
        titles.update(g["advisor_titles"])
    for r in reports.values():
        titles.setdefault(r["name"], r["title"])
    for s in sessions:
        titles.setdefault(s["ta"], s["title"])
    advisor_group = {n: g["code"] for g in groups for n in g["advisors"]}
    staff = [{"name": n, "title": titles.get(n, "Teaching Assistant"), "is_advisor": n in advisor_group,
              "group": advisor_group.get(n)} for n in sorted(names.canon)]
    for g in groups:
        g.pop("advisor_titles")
    return {"students": out_students, "groups": groups, "staff": staff,
            "duties": {"reports": reports, "sessions": sessions, "summary": summary},
            "left": left, "missing": missing}


def cross_checks(data):
    """Checks that need the sessions list (the gate re-checks reports vs summary on the JSON)."""
    problems = []
    d = data["duties"]
    per = {}
    for s in d["sessions"]:
        per.setdefault((s["ta"], s["course"]), 0)
        per[(s["ta"], s["course"])] += 1
    for n, r in d["reports"].items():
        for lab in r["labs"]:
            got = per.get((n, lab["course"]), 0)    # A + B (+X) sessions of 2 h over two weeks = sessions h/week
            if got != lab["avg_hours"]:
                problems.append(f"{n}: report says {lab['course']} {lab['avg_hours']} h/week, schedule has {got} sessions")
    for n, total in d["summary"]["adjunct_workload"].items():
        got = sum(v for (ta, _), v in per.items() if ta == n)
        if got != total:
            problems.append(f"{n}: adjunct table {total} h/week, schedule has {got} sessions")
    advisors = {n for g in data["groups"] for n in g["advisors"]}
    if len(advisors) != 28:
        problems.append(f"{len(advisors)} distinct advisors, expected 28")
    return problems


def apply_departed(data):
    """Staff in aliases.json "departed" left the faculty (owner): they stay known so the source PDFs parse, but no output
    carries them. Group seats go to the named replacement; their lab sessions lose the TA; summary rows are dropped.
    Runs after cross_checks, which compare the sources with each other."""
    gone = json.load(open(ALIASES, encoding="utf-8")).get("departed", {})
    if not gone:
        return []
    for g in data["groups"]:
        adv = [gone[n]["replaced_by"] if n in gone else n for n in g["advisors"]]
        g["advisors"] = list(dict.fromkeys(adv))
    advisor_group = {n: g["code"] for g in data["groups"] for n in g["advisors"]}
    data["staff"] = [dict(s, is_advisor=s["name"] in advisor_group, group=advisor_group.get(s["name"]))
                     for s in data["staff"] if s["name"] not in gone]
    d = data["duties"]
    for n in gone:
        d["reports"].pop(n, None)
    for s in d["sessions"]:
        if s["ta"] in gone:
            s["ta"], s["title"] = None, None
    for k in ("workload", "attendance", "adjunct_workload"):
        for n in gone:
            d["summary"][k].pop(n, None)
    d["summary"]["coordinators"] = {c: (gone[v]["replaced_by"] if isinstance(v, str) and v in gone else v)
                                    for c, v in d["summary"]["coordinators"].items()}
    return sorted(gone)


def write(data):
    os.makedirs(OUT, exist_ok=True)
    for k in ("students", "groups", "staff", "duties"):
        json.dump(data[k], open(os.path.join(OUT, k + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    by = {}
    for s in data["students"]:
        by.setdefault(s["group"], [0, 0])[0 if s["active"] else 1] += 1
    lines = ["# Data report (counts and IDs only)", "",
             f"- Students imported: {len(data['students'])} ({sum(v[0] for v in by.values())} active, "
             f"{sum(v[1] for v in by.values())} inactive)",
             f"- Left (in Excel, no group, skipped): {len(data['left'])} - {', '.join(data['left']) or 'none'}",
             f"- In a group but not in Excel (inactive, no national ID): {len(data['missing'])} - "
             f"{', '.join(data['missing']) or 'none'}",
             f"- Staff: {len(data['staff'])} ({sum(s['is_advisor'] for s in data['staff'])} advisors)",
             f"- Individual TA reports: {len(data['duties']['reports'])}; lab sessions: {len(data['duties']['sessions'])}; "
             f"coordinated courses: {len(data['duties']['summary']['coordinators'])}",
             "- Lab sessions with no TA in the source: " + (", ".join(
                 f"{s['cohort']} {s['day']} {s['time']} {s['course']} [{s['section']}]"
                 for s in data["duties"]["sessions"] if s["ta"] is None) or "none"), "",
             "| Group | Cohort | Expected | Active | Inactive | Advisors |", "|---|---|---|---|---|---|"]
    for g in data["groups"]:
        a, i = by.get(g["code"], [0, 0])
        lines.append(f"| {g['code']} | {g['cohort']} | {g['expected_count']} | {a} | {i} | {' / '.join(g['advisors'])} |")
    open(os.path.join(OUT, "REPORT.md"), "w", encoding="utf-8").write("\n".join(lines) + "\n")


def main():
    data = build()
    problems = cross_checks(data)
    dropped = apply_departed(data)
    if dropped:
        print("departed (dropped from every output):", ", ".join(dropped))
    write(data)
    for p in problems:
        print("CHECK:", p)
    print(open(os.path.join(OUT, "REPORT.md"), encoding="utf-8").read())
    print("build_data: " + ("PASS" if not problems else f"FAIL: {len(problems)} cross-check problem(s)"))
    return 1 if problems else 0


def selftest():
    import tempfile
    p = os.path.join(tempfile.mkdtemp(), "aliases.json")
    json.dump({"canonical": ["Omar El Saadany", "Abdelrahman El Bahrawy", "Abdelrahman Abo Elelaa"],
               "aliases": {"Omar elsaadany": "Omar El Saadany", "Abdelrahman Elbahrawy": "Abdelrahman El Bahrawy"},
               "context_aliases": [{"name": "Abdelrahman", "title": "Teaching Assistant", "course_contains": "Pharmacognosy",
                                    "to": "Abdelrahman Abo Elelaa"}]}, open(p, "w", encoding="utf-8"))
    n = Names(p)
    assert n("Omar  elsaadany") == "Omar El Saadany" and n("OMAR EL SAADANY") == "Omar El Saadany"
    assert n("Abdelrahman Elbahrawy") == "Abdelrahman El Bahrawy"
    assert n("Abdelrahman", "Teaching Assistant", "Pharmacognosy II") == "Abdelrahman Abo Elelaa"
    try:
        n("Abdelrahman", "Assistant Lecturer", "Organic")
        raise AssertionError("ambiguous short name must not resolve")
    except KeyError:
        pass
    assert _hours("4 h") == 4.0 and _hours("—") == 0.0
    print("build_data selftest ok")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(selftest() if sys.argv[1:] == ["--selftest"] else main())
