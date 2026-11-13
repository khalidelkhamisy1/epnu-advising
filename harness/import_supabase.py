"""Step 4 import: data/clean/*.json -> Supabase, plus sign-in accounts. Runs on the owner's machine so national IDs
and phones never pass through the AI chat. Stdlib only (+ openpyxl, already installed, for the password sheet).

Needs: env var SUPABASE_SECRET_KEY (sb_secret_... from Supabase > Project Settings > API keys). Set it in your own
terminal; it is never written to a file. URL comes from web/.env.local.
Idempotent: existing rows are upserted; existing logins are skipped.

  students  login = student ID, first password = national ID, must_choose_password = true (memory/login-scheme.md)
            inactive students (no national ID) get no login
  advisors  login = first.last (lowercase), random 10-char password -> private/advisor_passwords.xlsx (never committed)
  admin     ADMIN_STAFF (memory/admin-account.md): role admin + staff_name, so he keeps his advisor views

Usage: python harness/import_supabase.py --dry-run     (counts only, no network)
       python harness/import_supabase.py               (the real run; approval lane)
       python harness/import_supabase.py --selftest
"""
import concurrent.futures, json, os, re, secrets, string, sys, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CLEAN = os.path.join(ROOT, "data", "clean")
LOGIN_DOMAIN = "advising.epnu.local"
ADMIN_STAFF = "Khaled El Khamisy"     # named by the owner 2026-11-11
# Duty reports use short course names; the course list (and routing, 0018) uses the full ones. Same map as 0018,
# so a re-import does not undo it (owner, 2026-11-13).
DUTY_COURSE_NAMES = {"Community Pharmacy": "Community Pharmacy Practice", "Food Analysis": "Food Analysis (Elective)",
                     "Presentation Skills": "Presentation Skills (Elective)", "General": "General Microbiology & Immunology"}


def course_name(c):
    return DUTY_COURSE_NAMES.get(c, c)


def advisor_login(name):
    return ".".join(re.sub(r"[^a-z]", "", w) for w in name.lower().split() if re.sub(r"[^a-z]", "", w))


def new_password(n=10):
    a = string.ascii_letters + string.digits
    while True:
        p = "".join(secrets.choice(a) for _ in range(n))
        if any(c.isdigit() for c in p) and any(c.isalpha() for c in p):
            return p


def rows_for(data):
    """-> {table: [rows]} in insert order (parents first)."""
    groups, staff, students, duties = data["groups"], data["staff"], data["students"], data["duties"]
    out = {
        "groups": [{k: g[k] for k in ("code", "cohort", "number", "expected_count")} for g in groups],
        "staff": [{"name": s["name"], "title": s["title"], "is_advisor": s["is_advisor"]} for s in staff],
        "group_advisors": [{"group_code": g["code"], "staff_name": n} for g in groups for n in g["advisors"]],
        "students": [{"id": s["id"], "name": s["name"], "email": s["email"], "cohort": s["cohort"],
                      "group_code": s["group"], "active": s["active"]} for s in students],
        "student_private": [{"student_id": s["id"], "national_id": s["national_id"], "phone": s["phone"]}
                            for s in students if s["national_id"] or s["phone"]],
        "duty_coordination": [{"course": course_name(c), "staff_name": n} for c, n in duties["summary"]["coordinators"].items()],
        "duty_tutorials": [], "duty_attendance": [], "duty_summary": [],
        "duty_labs": [{"staff_name": s["ta"], "cohort": s["cohort"], "day": s["day"], "time_slot": s["time"],
                       "lab": s["lab"], "course": s["course"], "section": s["section"],
                       "student_range": s["range"], "week": s["week"]} for s in duties["sessions"]],
    }
    lab_hours = {}
    for s in duties["sessions"]:
        if s["ta"]:
            lab_hours[s["ta"]] = lab_hours.get(s["ta"], 0) + 1      # 2 h sessions, A/B alternate -> 1 h/week each
    for n, r in duties["reports"].items():
        out["duty_tutorials"] += [{"staff_name": n, **t} for t in r["tutorials"]]
        out["duty_attendance"] += [{"staff_name": n, "day": a["day"], "lectures": [course_name(x) for x in a["lectures"]], "hours": a["hours"]}
                                   for a in r["attendance"]]
    for st in staff:
        n, r = st["name"], duties["reports"].get(st["name"])
        if r:
            out["duty_summary"].append({"staff_name": n, "teaching_hours": r["totals"]["teaching"],
                                        "tutorial_hours": sum(t["hours"] for t in r["tutorials"]),
                                        "lab_hours": r["totals"]["labs"], "attendance_hours": r["totals"]["attendance"],
                                        "special": r["special"]})
        elif n in lab_hours:
            out["duty_summary"].append({"staff_name": n, "teaching_hours": lab_hours[n], "tutorial_hours": 0,
                                        "lab_hours": lab_hours[n], "attendance_hours": 0, "special": []})
    return out


class Api:
    def __init__(self, url, key):
        self.url, self.key = url.rstrip("/"), key

    def call(self, method, path, body=None, prefer=None):
        req = urllib.request.Request(self.url + path, method=method,
                                     data=None if body is None else json.dumps(body).encode())
        for k, v in (("apikey", self.key), ("Authorization", f"Bearer {self.key}"), ("Content-Type", "application/json")):
            req.add_header(k, v)
        if prefer:
            req.add_header("Prefer", prefer)
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read().decode()
                return r.status, json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()[:300]

    def upsert(self, table, rows, conflict=None):
        for i in range(0, len(rows), 500):
            q = f"/rest/v1/{table}" + (f"?on_conflict={conflict}" if conflict else "")
            code, msg = self.call("POST", q, rows[i:i + 500], "resolution=merge-duplicates,return=minimal")
            if code >= 300:
                raise SystemExit(f"{table}: HTTP {code} {msg}")

    def create_user(self, login, password):
        code, data = self.call("POST", "/auth/v1/admin/users",
                               {"email": f"{login.lower()}@{LOGIN_DOMAIN}", "password": password, "email_confirm": True})
        if code >= 300:
            raise RuntimeError(f"create user {login}: HTTP {code} {str(data)[:120]}")
        return data["id"]


def load():
    return {k: json.load(open(os.path.join(CLEAN, k + ".json"), encoding="utf-8"))
            for k in ("groups", "staff", "students", "duties")}


def env_url():
    for line in open(os.path.join(ROOT, "web", ".env.local"), encoding="utf-8"):
        if line.startswith("VITE_SUPABASE_URL="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("VITE_SUPABASE_URL missing in web/.env.local")


def main(dry):
    data = load()
    tables = rows_for(data)
    students = [s for s in data["students"] if s["active"]]
    advisors = [s["name"] for s in data["staff"] if s["is_advisor"]]
    print("Plan: " + ", ".join(f"{t} {len(r)}" for t, r in tables.items()))
    print(f"Logins: {len(students)} students, {len(advisors)} advisors (incl. admin {ADMIN_STAFF})")
    if dry:
        return 0
    key = os.environ.get("SUPABASE_SECRET_KEY", "")
    if not key.startswith(("sb_secret_", "eyJ")):
        raise SystemExit("Set SUPABASE_SECRET_KEY in this terminal first (never in a file).")
    api = Api(env_url(), key)
    conflicts = {"group_advisors": "group_code,staff_name", "duty_coordination": "course"}
    for t in ("duty_tutorials", "duty_attendance", "duty_labs"):      # no natural key: replace the imported set
        api.call("DELETE", f"/rest/v1/{t}?staff_name=not.like.Test*", prefer="return=minimal")
        api.call("DELETE", f"/rest/v1/{t}?staff_name=is.null", prefer="return=minimal")
    for t, rows in tables.items():
        api.upsert(t, rows, conflicts.get(t))
        print(f"  {t}: {len(rows)} rows")

    code, prof = api.call("GET", "/rest/v1/profiles?select=student_id,staff_name&limit=10000")
    have_s = {p["student_id"] for p in prof if p["student_id"]}
    have_a = {p["staff_name"] for p in prof if p["staff_name"]}

    def make_student(s):
        uid = api.create_user(s["id"], s["national_id"])
        return {"user_id": uid, "role": "student", "student_id": s["id"], "must_choose_password": True}

    todo = [s for s in students if s["id"] not in have_s]
    made, errors = [], []
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        for f in concurrent.futures.as_completed([ex.submit(make_student, s) for s in todo]):
            try:
                made.append(f.result())
            except Exception as e:
                errors.append(str(e))
            if len(made) % 200 == 0 and made:
                api.upsert("profiles", made[-200:])
                print(f"  student logins: {len(made)}/{len(todo)}")
    api.upsert("profiles", made[(len(made) // 200) * 200:])

    sheet = []
    for name in advisors:
        if name in have_a:
            continue
        login, pw = advisor_login(name), new_password()
        uid = api.create_user(login, pw)
        role = "admin" if name == ADMIN_STAFF else "advisor"
        api.upsert("profiles", [{"user_id": uid, "role": role, "staff_name": name, "must_choose_password": True}])
        sheet.append((name + (" (ADMIN)" if role == "admin" else ""), login, pw))
    if sheet:
        import openpyxl
        os.makedirs(os.path.join(ROOT, "private"), exist_ok=True)
        p = os.path.join(ROOT, "private", "advisor_passwords.xlsx")
        wb = openpyxl.load_workbook(p) if os.path.exists(p) else openpyxl.Workbook()
        ws = wb.active
        if ws["A1"].value is None and ws["A2"].value is not None:
            ws.delete_rows(1)        # older sheet: empty row 1, header in row 2
        elif ws["A1"].value is None:  # new sheet: write the header INTO row 1 (append would start at row 2)
            for col, v in zip("ABC", ["Advisor", "Login", "First password (change on first sign-in)"]):
                ws[f"{col}1"] = v
        for r in sheet:
            ws.append(list(r))
        wb.save(p)
    print(f"Done: {len(made)} student logins, {len(sheet)} advisor logins, {len(errors)} errors")
    for e in errors[:10]:
        print("  ERROR", re.sub(r"\d{14}", "<id>", e))
    return 1 if errors else 0


def selftest():
    assert advisor_login("Abdelrahman Abo Elelaa") == "abdelrahman.abo.elelaa"
    assert advisor_login("Hana El Sherif") == "hana.el.sherif"
    assert advisor_login(ADMIN_STAFF) == "khaled.el.khamisy"
    p = new_password()
    assert len(p) == 10 and any(c.isdigit() for c in p)
    data = {"groups": [{"code": "G1", "cohort": "C", "number": 1, "expected_count": 1, "advisors": ["A B"]}],
            "staff": [{"name": "A B", "title": "TA", "is_advisor": True}, {"name": "Lab Only", "title": "TA", "is_advisor": False}],
            "students": [{"id": "1", "name": "n", "email": None, "cohort": "C", "group": "G1", "active": True,
                          "national_id": "x", "phone": None}],
            "duties": {"summary": {"coordinators": {"Course": "A B"}},
                       "sessions": [{"ta": "Lab Only", "cohort": "C", "day": "Sunday", "time": "9", "lab": "Lab 1",
                                     "course": "Course", "section": "A1", "range": None, "week": "A"}],
                       "reports": {"A B": {"tutorials": [{"course": "Course", "day": "Sunday", "hours": 2.0}],
                                           "attendance": [], "special": [],
                                           "totals": {"teaching": 2.0, "labs": 0.0, "attendance": 0.0}}}}}
    t = rows_for(data)
    assert t["duty_summary"][0]["staff_name"] == "A B" and t["duty_summary"][1]["lab_hours"] == 1
    assert t["student_private"][0]["student_id"] == "1" and t["group_advisors"] == [{"group_code": "G1", "staff_name": "A B"}]
    data["duties"]["summary"]["coordinators"] = {"Food Analysis": "A B"}
    data["duties"]["reports"]["A B"]["attendance"] = [{"day": "Sunday", "lectures": ["General", "Course"], "hours": 2.0}]
    t = rows_for(data)
    assert t["duty_coordination"] == [{"course": "Food Analysis (Elective)", "staff_name": "A B"}]
    assert t["duty_attendance"][0]["lectures"] == ["General Microbiology & Immunology", "Course"]
    print("import_supabase selftest ok")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    a = sys.argv[1:]
    sys.exit(selftest() if a == ["--selftest"] else main("--dry-run" in a))
