"""Quality gate (sensor): one check per failure mode the user named.

Failure modes -> checks
  student data leak     -> secrets, pii_pattern, pii_fields, rls
  wrong distribution    -> distribution            (data/clean/students.json, groups.json)
  wrong TA duties       -> duties                  (data/clean/duties.json, staff.json)
  site breaks on change -> step_done.py runs `npm run build` + evals + rls_test (not a per-file check)
  (all files)           -> placeholders

Usage:  python harness/gate.py FILE [FILE ...]     -> numbered findings, exit 0 pass / 1 fail
        python harness/gate.py --selftest
Finding format: file:line: check: message      Stdlib only.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from taint_guard import secret_hit  # noqa: E402

COHORT_PREFIX = {"First Year": "26", "Second Year": "25", "Third Year": "24", "Fourth Year": "23"}
NID = re.compile(r"(?<!\d)[23]\d{13}(?!\d)")                 # Egyptian national ID: 14 digits, century 2/3
PHONE = re.compile(r"(?<!\d)(?:\+?20|0)1[0125]\d{8}(?!\d)")    # Egyptian mobile


def rel(path):
    return os.path.relpath(os.path.abspath(path), ROOT).replace("\\", "/")


def kind(path):
    r = "/" + rel(path)                      # segment match: also works for eval cases under harness/evals/
    if "/data/clean/" in r and r.endswith(".json"):
        return "data"
    if "/supabase/" in r and r.endswith(".sql"):
        return "sql"
    if "/web/" in r:
        return "web"
    return "doc"


# ---------------------------------------------------------------- all files
def check_placeholders(path, lines):
    if kind(path) == "data":
        return
    for i, ln in enumerate(lines, 1):
        if re.search(r"\{\{[A-Z_]+\}\}|\bTODO\b|\bTBD\b|\bFIXME\b", ln):
            yield i, "leftover placeholder"


def check_secrets(path, lines):
    """Leak: a secret key in any gated file; the Supabase service key never belongs in web code."""
    for i, ln in enumerate(lines, 1):
        if secret_hit(ln):
            yield i, "secret key in file (move it to an env var outside the repo)"
        elif kind(path) == "web" and re.search(r"service_role|SERVICE_ROLE|sb_secret", ln):
            yield i, "service/secret key referenced in web code (browser must use the publishable key only)"


def check_pii_pattern(path, lines):
    """Leak: a national ID or phone number written into code, SQL or docs (data/clean is the only home)."""
    if kind(path) == "data":
        return
    for i, ln in enumerate(lines, 1):
        if NID.search(ln):
            yield i, "national-ID-shaped number in file"
        if PHONE.search(ln):
            yield i, "phone-shaped number in file"


def check_pii_fields(path, lines):
    """Leak: only admin pages may read national_id / phone."""
    r = rel(path)
    if kind(path) != "web" or "/admin/" in r:
        return
    for i, ln in enumerate(lines, 1):
        if re.search(r"\bnational_id\b|\bphone\b", ln):
            yield i, "national_id/phone used outside web/src/admin/"


CREATE = re.compile(r"create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?\"?(\w+)", re.I)


def check_rls(path, lines):
    """Leak: every table has RLS in the same migration; no open policies or anon grants."""
    if kind(path) != "sql":
        return
    text = "\n".join(lines).lower()
    for i, ln in enumerate(lines, 1):
        m = CREATE.search(ln)
        if m:
            t = m.group(1).lower()
            if not re.search(rf"alter\s+table\s+(?:public\.)?\"?{t}\"?\s+enable\s+row\s+level\s+security", text):
                yield i, f"table {t} has no 'enable row level security' in this migration"
        low = ln.lower()
        if re.search(r"(using|with\s+check)\s*\(\s*true\s*\)", low) and "public-ok" not in low:
            yield i, "open policy (true) - add a real condition or mark '-- public-ok: <why>'"
        if re.search(r"grant\s+.+\s+to\s+anon\b", low) and "public-ok" not in low:
            yield i, "grant to anon - anonymous users must not read data"


# ---------------------------------------------------------------- data files
def _load(path):
    try:
        return json.load(open(path, encoding="utf-8"))
    except (OSError, ValueError) as e:
        return e


def check_distribution(path, lines):
    """Wrong distribution: group counts equal the PDF, IDs unique, one group each, cohort prefix matches."""
    if not rel(path).endswith(("data/clean/students.json", "data/clean/groups.json")):
        return
    d = os.path.dirname(os.path.abspath(path))
    students, groups = _load(os.path.join(d, "students.json")), _load(os.path.join(d, "groups.json"))
    if isinstance(students, Exception) or isinstance(groups, Exception):
        yield 1, f"cannot load students/groups: {students if isinstance(students, Exception) else groups}"
        return
    gmap = {g["code"]: g for g in groups}
    seen, count = set(), {}
    for s in students:
        sid = str(s["id"])
        if sid in seen:
            yield 1, f"duplicate student {sid}"
        seen.add(sid)
        g = gmap.get(s.get("group"))
        if g is None:
            yield 1, f"student {sid} has unknown group {s.get('group')!r}"
            continue
        count[g["code"]] = count.get(g["code"], 0) + 1
        want = COHORT_PREFIX.get(g["cohort"])
        if want and not sid.startswith(want):
            yield 1, f"student {sid} in {g['code']} ({g['cohort']}) but ID prefix is not {want}"
        if s.get("active") and not s.get("national_id"):
            yield 1, f"student {sid} active without national ID (cannot sign in)"
    for code, g in gmap.items():
        if count.get(code, 0) != g["expected_count"]:
            yield 1, f"{code}: {count.get(code, 0)} students, PDF says {g['expected_count']}"
        if len(g.get("advisors", [])) != 2:
            yield 1, f"{code}: {len(g.get('advisors', []))} advisors, expected 2"


def check_duties(path, lines):
    """Wrong TA duties: each per-TA report agrees with the summary tables; every name is a known staff member."""
    if not rel(path).endswith(("data/clean/duties.json", "data/clean/staff.json")):
        return
    d = os.path.dirname(os.path.abspath(path))
    duties, staff = _load(os.path.join(d, "duties.json")), _load(os.path.join(d, "staff.json"))
    if isinstance(duties, Exception) or isinstance(staff, Exception):
        yield 1, f"cannot load duties/staff: {duties if isinstance(duties, Exception) else staff}"
        return
    names = {s["name"] for s in staff}
    rep, summ = duties["reports"], duties["summary"]
    for n in set(rep) | set(summ["workload"]) | set(summ["attendance"]) | set(summ["coordinators"].values()):
        if n not in names:
            yield 1, f"name not in staff.json: {n!r} (add an alias in data/aliases.json)"
    for n, total in summ["workload"].items():
        r = rep.get(n)
        if r is None:
            yield 1, f"{n}: in workload table but no individual report"
            continue
        if r["totals"]["teaching"] != total:
            yield 1, f"{n}: report teaching load {r['totals']['teaching']} h, summary table {total} h"
        parts = sum(t["hours"] for t in r["tutorials"]) + r["totals"]["labs"]
        if abs(parts - r["totals"]["teaching"]) > 0.01:
            yield 1, f"{n}: tutorials + labs = {parts} h but teaching load = {r['totals']['teaching']} h"
    for n, total in summ["attendance"].items():
        r = rep.get(n)
        if r and r["totals"]["attendance"] != total:
            yield 1, f"{n}: report attendance {r['totals']['attendance']} h, summary table {total} h"
    for n, r in rep.items():                       # report agrees with its own KPI strip
        k = r.get("kpi")
        if k and k["courses_coordinated"] != len(r["coordinated"]):
            yield 1, f"{n}: KPI says {k['courses_coordinated']} courses coordinated, list has {len(r['coordinated'])}"
        if k and abs(k["tutorials"] - sum(t["hours"] for t in r["tutorials"])) > 0.01:
            yield 1, f"{n}: KPI tutorials {k['tutorials']} h, table sums to {sum(t['hours'] for t in r['tutorials'])} h"
    by_ta = {}
    for course, n in summ["coordinators"].items():
        by_ta.setdefault(n, set()).add(course)
    for n, r in rep.items():
        if set(r["coordinated"]) != by_ta.get(n, set()):
            yield 1, f"{n}: report coordinates {sorted(r['coordinated'])}, table says {sorted(by_ta.get(n, set()))}"


CHECKS = [check_placeholders, check_secrets, check_pii_pattern, check_pii_fields, check_rls,
          check_distribution, check_duties]


def run(paths):
    findings = []
    for p in paths:
        try:
            lines = open(p, encoding="utf-8").read().splitlines()
        except (OSError, UnicodeDecodeError) as e:
            findings.append(f"{p}:0: io: {e}")
            continue
        for chk in CHECKS:
            for line, msg in chk(p, lines):
                findings.append(f"{rel(p)}:{line}: {chk.__name__[6:]}: {msg}")
    return findings


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    findings = run(argv)
    for n, f in enumerate(findings, 1):
        print(f"{n}. {f}")
    print("PASS" if not findings else f"FAIL: {len(findings)} finding(s)")
    return 1 if findings else 0


def selftest():
    """Each check: one bad example fails, one good example passes. Sample data is fake."""
    import shutil, tempfile
    global ROOT
    old, ROOT = ROOT, tempfile.mkdtemp()
    try:
        def put(r, text):
            p = os.path.join(ROOT, r)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            open(p, "w", encoding="utf-8").write(text if isinstance(text, str) else json.dumps(text))
            return p
        fake_nid = "3" + "0" * 12 + "1"
        bad_web = put("web/src/pages/Home.tsx",
                      f"const k = 'sb_secret_{'x' * 24}';\nconst s = row.national_id;\nconst id='{fake_nid}';\n// {'TO' + 'DO'}\n")
        good_web = put("web/src/admin/Students.tsx", "const s = row.national_id; const p = row.phone;\n")
        bad_sql = put("supabase/migrations/001.sql",
                      "create table students (id text);\ncreate policy p on students using (true);\ngrant select on students to anon;\n")
        good_sql = put("supabase/migrations/002.sql",
                       "create table notes (id int);\nalter table notes enable row level security;\n"
                       "create policy p on notes using (auth.uid() = owner);\n")
        groups = [{"code": "AG-01", "cohort": "First Year", "expected_count": 2, "advisors": ["A", "B"]}]
        put("data/clean/groups.json", groups)
        s_ok = [{"id": "26311001", "group": "AG-01", "active": True, "national_id": fake_nid},
                {"id": "26311002", "group": "AG-01", "active": False, "national_id": None}]
        stud = put("data/clean/students.json", s_ok)
        staff = put("data/clean/staff.json", [{"name": "Ta One"}, {"name": "Ta Two"}])
        rep = {"Ta One": {"coordinated": ["Course X"], "tutorials": [{"hours": 2}],
                          "totals": {"teaching": 6, "labs": 4, "attendance": 6}}}
        summ = {"workload": {"Ta One": 6}, "attendance": {"Ta One": 6}, "coordinators": {"Course X": "Ta One"}}
        duties = put("data/clean/duties.json", {"reports": rep, "summary": summ})

        assert run([good_web, good_sql, stud, duties]) == [], run([good_web, good_sql, stud, duties])
        got = " ".join(run([bad_web, bad_sql]))
        for want in ("secrets:", "pii_fields:", "pii_pattern:", "placeholders:",
                     "rls: table students", "rls: open policy", "rls: grant to anon"):
            assert want in got, (want, got)
        put("data/clean/students.json", s_ok + [{"id": "25311009", "group": "AG-01", "active": True, "national_id": None},
                                                 {"id": "26311001", "group": "AG-01", "active": True, "national_id": fake_nid}])
        got = " ".join(run([stud]))
        for want in ("duplicate student", "prefix is not 26", "without national ID", "4 students, PDF says 2"):
            assert want in got, (want, got)
        summ2 = {"workload": {"Ta One": 7}, "attendance": {"Ta One": 4}, "coordinators": {"Course X": "Ta Three"}}
        put("data/clean/duties.json", {"reports": rep, "summary": summ2})
        got = " ".join(run([duties]))
        for want in ("not in staff.json: 'Ta Three'", "summary table 7 h", "attendance 6 h, summary table 4",
                     "report coordinates"):
            assert want in got, (want, got)
        assert staff
    finally:
        shutil.rmtree(ROOT, ignore_errors=True)
        ROOT = old
    print("gate selftest ok")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(selftest() if sys.argv[1:] == ["--selftest"] else main(sys.argv[1:]))
