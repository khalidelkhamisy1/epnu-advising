"""RLS test: signs in as real test accounts over the public REST API (the same door the browser uses) and
tries what each role must NOT be able to do. Stdlib only.

Config (never committed):
  web/.env.local            VITE_SUPABASE_URL=..., VITE_SUPABASE_PUBLISHABLE_KEY=...
  private/test_accounts.json {"student_a": {"login": "<id>", "password": "..."}, "student_b": {...},
                              "advisor_a": {...}, "admin": {...}}
     student_a and student_b are in different groups; advisor_a advises student_a's group, not student_b's.
Output: one line per probe, PASS/FAIL; exit 1 on any FAIL. Prints IDs only - never names, national IDs or phones.
Usage: python harness/rls_test.py   |   python harness/rls_test.py --selftest
"""
import json, os, sys, time, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LOGIN_DOMAIN = "advising.epnu.local"     # internal sign-in e-mail = <login>@LOGIN_DOMAIN (never mailed)


def env():
    out = {}
    p = os.path.join(ROOT, "private", "dev.env")          # dev project with TEST fixtures (never the live one)
    if not os.path.exists(p):
        p = os.path.join(ROOT, "web", ".env.local")
    for line in open(p, encoding="utf-8"):
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.strip().split("=", 1)
            out[k] = v.strip().strip('"')
    return out["VITE_SUPABASE_URL"].rstrip("/"), out["VITE_SUPABASE_PUBLISHABLE_KEY"]


def call(url, key, method="GET", path="", token=None, body=None, headers=None):
    req = urllib.request.Request(url + path, method=method, data=None if body is None else json.dumps(body).encode())
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    req.add_header("apikey", key)
    req.add_header("Content-Type", "application/json")
    req.add_header("Prefer", "return=representation")
    req.add_header("Authorization", f"Bearer {token or key}")
    for attempt in range(3):          # a dropped connection (unstable network) is retried; HTTP answers are not
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = r.read().decode() or "null"
                return r.status, json.loads(raw)
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode()[:200]
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


def sign_in(url, key, acc):
    code, data = call(url, key, "POST", "/auth/v1/token?grant_type=password",
                      body={"email": f"{acc['login'].lower()}@{LOGIN_DOMAIN}", "password": acc["password"]})
    if code != 200:
        raise SystemExit(f"sign-in failed for {acc['login']}: {code}")
    return data["access_token"]


def rows(code, data):
    return data if code == 200 and isinstance(data, list) else []


def probes(url, key, acc):
    """-> list of (name, ok). Each probe states what must hold."""
    t = {k: sign_in(url, key, v) for k, v in acc.items()}
    sa, sb = acc["student_a"]["login"], acc["student_b"]["login"]
    q = lambda who, path: rows(*call(url, key, "GET", "/rest/v1/" + path, t.get(who)))  # noqa: E731
    call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])   # 0018: old test threads keep course staff involved
    out = []
    out.append(("anon reads no students", q(None, "students?select=id") == []))
    out.append(("anon reads no messages", q(None, "messages?select=id") == []))
    mine = q("student_a", "students?select=id")
    out.append(("student sees only own student row", [r["id"] for r in mine] == [sa]))
    out.append(("student cannot read another student", q("student_a", f"students?select=id&id=eq.{sb}") == []))
    out.append(("student cannot read student_private", q("student_a", "student_private?select=student_id") == []))
    out.append(("student cannot read advisor notes", q("student_a", "student_notes?select=id") == []))
    out.append(("student cannot read duties", q("student_a", "duty_summary?select=staff_name") == []))
    out.append(("student sees only own profile", len(q("student_a", "profiles?select=user_id")) == 1))
    code, _ = call(url, key, "POST", "/rest/v1/threads", t["student_a"], {"student_id": sb, "subject": "x"})
    out.append(("student cannot open a thread as another student", code >= 400))
    code, _ = call(url, key, "PATCH", f"/rest/v1/profiles?user_id=neq.00000000-0000-0000-0000-000000000000",
                   t["student_a"], {"role": "admin"})
    out.append(("student cannot make self admin", q("student_a", "profiles?select=role")[0]["role"] == "student"))
    adv = q("advisor_a", "students?select=id,group_code")
    out.append(("advisor sees own group students", any(r["id"] == sa for r in adv)))
    out.append(("advisor cannot see other group's student", not any(r["id"] == sb for r in adv)))
    out.append(("advisor sees one group only", len({r["group_code"] for r in adv}) == 1))
    out.append(("advisor cannot read student_private", q("advisor_a", "student_private?select=student_id") == []))
    out.append(("advisor reads own duties only",
                {r["staff_name"] for r in q("advisor_a", "duty_summary?select=staff_name")} <= {acc["advisor_a"].get("staff_name")}))
    out.append(("admin reads student_private", len(q("admin", "student_private?select=student_id&limit=5")) > 0))
    # messaging path (creates rows in the TEST groups only)
    hdr = lambda tok: tok  # noqa: E731
    code, th = call(url, key, "POST", "/rest/v1/threads?select=id", hdr(t["student_a"]),
                    {"student_id": sa, "subject": "rls_test"})
    th_id = th[0]["id"] if code in (200, 201) and isinstance(th, list) and th else None
    out.append(("student opens own thread", th_id is not None))
    if th_id:
        code, _ = call(url, key, "POST", "/rest/v1/messages", t["student_a"], {"thread_id": th_id, "body": "hello"})
        out.append(("student posts in own thread", code in (200, 201)))
        code, _ = call(url, key, "POST", "/rest/v1/messages", t["advisor_a"], {"thread_id": th_id, "body": "reply"})
        out.append(("advisor replies in advisee thread", code in (200, 201)))
        out.append(("thread marked answered after advisor reply",
                    q("student_a", f"threads?select=status&id=eq.{th_id}")[0]["status"] == "answered"))
        out.append(("other student cannot read the thread", q("student_b", f"messages?select=id&thread_id=eq.{th_id}") == []))
        code, _ = call(url, key, "POST", "/rest/v1/messages", t["student_b"], {"thread_id": th_id, "body": "x"})
        out.append(("other student cannot post in the thread", code >= 400))
    code, _ = call(url, key, "POST", "/rest/v1/announcements", t["advisor_a"],
                   {"group_code": "TEST-2", "title": "x", "body": "x"})
    out.append(("advisor cannot announce to another group", code >= 400))
    code, _ = call(url, key, "POST", "/rest/v1/rpc/create_login", t["admin"], {},
                   headers={"Content-Profile": "app_private"})
    out.append(("create_login not callable through the API (app_private profile)", code >= 400))
    out += probes_verifier_round1(url, key, acc, t, q, th_id)
    out += probes_verifier_round2(url, key, acc, t)
    out += probes_step6(url, key, acc, t, q)
    out += probes_step7(url, key, acc, t, q)
    out += probes_step9(url, key, acc, t, q)
    out += probes_step10(url, key, acc, t, q)
    out += probes_step11(url, key, acc, t, q)
    out += probes_no_profile(t, q)
    out += probes_step13(url, key, acc, t, q)
    out += probes_step14(url, key, acc, t, q)
    out += probes_step15_16(url, key, acc, t, q)
    out += probes_step17(url, key, t, q)
    out += probes_step18(url, key, acc, t, q)
    out += probes_step19(url, key, acc, t, q)
    out += probes_step20(url, key, acc, t, q)
    out += probes_step21(url, key, acc, t, q)
    out += probes_step22(url, key, acc, t, q)
    out += probes_step23(url, key, acc, t, q)
    out += probes_step24(url, key, acc, t, q)
    out += probes_step25(url, key, acc, t, q)
    out += probes_step26(url, key, acc, t, q)
    out += probes_step27(url, key, acc, t, q)
    out += probes_step28(url, key, acc, t, q)
    out += probes_absence_decisions(url, key, t, q)
    out += probes_overdue_clock(url, key, acc, t, q)
    out += probes_soft_close(url, key, t, q)
    out += probes_forward(url, key, t, q)
    out += probes_student_delete(url, key, t, q)
    out += probes_dean(url, key, acc, t, q)
    return out


def probes_step17(url, key, t, q):
    """0022 staff WhatsApp: staff set their own number only through set_my_whatsapp; every signed-in user reads it."""
    out = []
    rpc = lambda who, n: call(url, key, "POST", "/rest/v1/rpc/set_my_whatsapp", t.get(who), {"p_number": n})  # noqa: E731
    local = "010 " + "1234" + "-" + "5678"            # built here so no number-shaped literal sits in the file
    code, got = rpc("advisor_a", local)
    out.append(("staff save their WhatsApp number (normalised)", code == 200 and got == "20" + "10" + "12345678"))
    out.append(("Arabic digits are accepted", rpc("advisor_a", "٠١٠١٢٣٤٥٦٧٨")[0] == 200))
    out.append(("a wrong number is refused", rpc("advisor_a", "12345")[0] >= 400))
    out.append(("students cannot set a number", rpc("student_a", local)[0] >= 400))
    out.append(("anon cannot set a number", rpc(None, local)[0] >= 400))
    out.append(("students read staff numbers", len(q("student_a", "staff_contacts?select=whatsapp&staff_name=eq.Test%20Advisor%20A")) == 1))
    out.append(("anon reads no staff numbers", q(None, "staff_contacts?select=whatsapp") == []))
    out.append(("no direct insert of someone else's number",
                call(url, key, "POST", "/rest/v1/staff_contacts", t["advisor_a"], {"staff_name": "Test Advisor B", "whatsapp": "20" + "10" + "00000000"})[0] >= 400))
    out.append(("no direct update of numbers",
                q("admin", "staff_contacts?select=whatsapp&staff_name=eq.Test%20Advisor%20A") ==
                (call(url, key, "PATCH", "/rest/v1/staff_contacts?staff_name=eq.Test%20Advisor%20A", t["advisor_a"], {"whatsapp": "20" + "11" + "00000000"}),
                 q("admin", "staff_contacts?select=whatsapp&staff_name=eq.Test%20Advisor%20A"))[1]))
    return out


def probes_dean(url, key, acc, t, q):
    """Step 18 (0041 + 0042): the dean reads only through the dean_* functions and admin_stats; he reads no table of
    students, requests, threads or messages directly, writes nothing, and never sees a psychological-support request
    (not the conversation, not its row in the report). Nobody but dean and admin can call the dean functions."""
    rpc = lambda who, fn, body=None: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t.get(who), body or {})  # noqa: E731
    # 0043/0044: only the admin may count or remind students without courses (runs with or without a test dean)
    out = [(f"{who} cannot send the course reminder",
            rpc(who, "admin_courses_reminder", {"p_title": "x", "p_body": "x", "p_send": True})[0] >= 400)
           for who in ("student_a", "advisor_a")]
    c, cnt = rpc("admin", "admin_courses_reminder", {"p_title": "x", "p_body": "x", "p_send": False})
    out.append(("admin previews the course reminder counts", c == 200 and isinstance(cnt, dict) and "students" in cnt))
    if "dean" not in t:
        return out + [("dev has a dean test account (run: python harness/add_dean.py --login test.dean --dev)", False)]
    sa = acc["student_a"]["login"]
    post = lambda who, table, body: call(url, key, "POST", f"/rest/v1/{table}", t.get(who), body)[0]  # noqa: E731
    rng = {"p_from": "2000-01-01T00:00:00Z", "p_to": "2100-01-01T00:00:00Z"}
    c, ov = rpc("dean", "dean_overview")
    out.append(("dean reads the overview", c == 200 and isinstance(ov, dict) and ov.get("students_active", 0) > 0))
    c, st = rpc("dean", "dean_staff", rng)
    out.append(("dean reads the per-staff table", c == 200 and isinstance(st, list) and any(r.get("staff") == "Test Advisor A" for r in st)))
    out.append(("dean reads the statistics", rpc("dean", "admin_stats", rng)[0] == 200))
    # the admin really has rows here, so an empty answer for the dean means "refused", not "nothing there"
    out.append(("dean has no direct read on request_log (0042)", len(q("admin", "request_log?select=thread_id&limit=1")) == 1
                and q("dean", "request_log?select=thread_id") == []))
    out.append(("dean has no direct read on the student list (0042)", len(q("admin", "students?select=id&limit=1")) == 1
                and q("dean", "students?select=id") == []))
    out.append(("dean cannot read national ID / phone", len(q("admin", "student_private?select=student_id&limit=1")) == 1
                and q("dean", "student_private?select=student_id") == []))
    for who in ("student_a", "advisor_a", None):
        out.append((f"{who or 'anon'} cannot call the dean functions",
                    all(rpc(who, fn, body)[0] >= 400 for fn, body in
                        (("dean_overview", {}), ("dean_staff", rng), ("dean_staff_threads", {"p_staff": "Test Advisor A"}),
                         ("dean_thread", {"p_id": 1}), ("dean_report_rows", rng)))))
    out.append(("students and advisors still cannot read the statistics", rpc("student_a", "admin_stats", rng)[0] >= 400 and rpc("advisor_a", "admin_stats", rng)[0] >= 400))
    # dean writes nothing (bodies are valid, so a refusal comes from the permissions, not from a bad column)
    grp = (q("admin", f"students?select=group_code&id=eq.{sa}") or [{}])[0].get("group_code")
    out.append(("dean cannot post an announcement", post("dean", "announcements", {"group_code": grp, "title": "x", "body": "x"}) >= 400))
    out.append(("dean cannot add office hours", post("dean", "office_hours", {"staff_name": "Test Advisor A", "starts_at": "2099-01-01T08:00:00Z", "ends_at": "2099-01-01T09:00:00Z"}) >= 400))
    out.append(("dean cannot flag a student", post("dean", "student_flags", {"student_id": sa, "note": "x"}) >= 400))
    out.append(("dean cannot save a reply template", post("dean", "reply_templates", {"body": "x"}) >= 400))
    out.append(("dean cannot send the course reminder",
                rpc("dean", "admin_courses_reminder", {"p_title": "x", "p_body": "x", "p_send": True})[0] >= 400))
    c1, qid = rpc("student_a", "start_thread", {"p_subject": "rls_test dean", "p_body": "question for the dean probe"})
    c2, sid = rpc("student_a", "start_support", {"p_body": "rls_test dean support"})
    try:
        if c1 != 200 or c2 != 200:
            return out + [("start a question and a support request for the dean probes", False)]
        call(url, key, "POST", "/rest/v1/messages", t["advisor_a"], {"thread_id": qid, "body": "advisor answer"})
        out.append(("dean reads no threads or messages directly (they exist)",
                    len(q("admin", f"threads?select=id&id=in.({qid},{sid})")) == 2
                    and q("dean", f"threads?select=id&id=in.({qid},{sid})") == []
                    and q("dean", f"messages?select=id&thread_id=in.({qid},{sid})") == []))
        c, th = rpc("dean", "dean_thread", {"p_id": qid})
        out.append(("dean reads a whole conversation (student and advisor)", c == 200 and isinstance(th, dict)
                    and [m["from_student"] for m in th.get("messages", [])] == [True, False]))
        out.append(("dean cannot open a psychological-support conversation", rpc("dean", "dean_thread", {"p_id": sid})[0] >= 400))
        c, lst = rpc("dean", "dean_staff_threads", {"p_staff": "Test Advisor A"})
        ids = [x["id"] for x in lst] if isinstance(lst, list) else []
        out.append(("the staff page lists the question, never the support request", c == 200 and qid in ids and sid not in ids))
        c, rep = rpc("dean", "dean_report_rows", rng)
        rids = [r["thread_id"] for r in rep] if isinstance(rep, list) else []
        out.append(("the dean's report has the question and no support request at all", c == 200 and qid in rids and sid not in rids
                    and all(r.get("kind") != "support" for r in rep)))
        out.append(("the admin's own log still has the support request", len(q("admin", f"request_log?select=thread_id&thread_id=eq.{sid}")) == 1))
        out.append(("dean cannot write a message", post("dean", "messages", {"thread_id": qid, "body": "x"}) >= 400))
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{qid}", t["dean"], {"status": "closed"})
        out.append(("dean cannot close a conversation", q("admin", f"threads?select=status&id=eq.{qid}") == [{"status": "answered"}]))
        out.append(("dean cannot start a request", rpc("dean", "start_thread", {"p_subject": "x", "p_body": "x"})[0] >= 400))
        call(url, key, "PATCH", f"/rest/v1/students?id=eq.{sa}", t["dean"], {"active": False})
        out.append(("dean cannot edit a student", q("admin", f"students?select=active&id=eq.{sa}") == [{"active": True}]))
        out.append(("admin also reads the dean functions", rpc("admin", "dean_overview")[0] == 200 and rpc("admin", "dean_thread", {"p_id": qid})[0] == 200))
    finally:
        for x in (qid, sid):
            if isinstance(x, int):
                call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{x}", t["admin"])
    return out


def probes_overdue_clock(url, key, acc, t, q):
    """Step 17 (0035 + 0036): the overdue clock (waiting_since) starts when the student starts waiting; a student
    follow-up does not restart it, a staff reply clears it, deleting that reply brings the first waiting time back,
    closing clears it and reopening restarts it; nobody writes it; staff cannot set "answered" without a reply."""
    out = []
    msg = lambda who, tid, b: call(url, key, "POST", "/rest/v1/messages?select=id", t[who], {"thread_id": tid, "body": b})  # noqa: E731
    patch = lambda who, tid, body: call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}&select=id", t[who], body)  # noqa: E731
    row = lambda tid: (q("admin", f"threads?select=status,waiting_since&id=eq.{tid}") or [{}])[0]  # noqa: E731
    c, tid = call(url, key, "POST", "/rest/v1/rpc/start_thread", t["student_a"], {"p_subject": "rls_test clock", "p_body": "question"})
    if c != 200:
        return [("start a thread for the overdue-clock probes", False)]
    try:
        first = row(tid).get("waiting_since")
        out.append(("a new request starts the waiting clock", bool(first)))
        msg("student_a", tid, "any news?")
        out.append(("a student follow-up does not restart the clock", row(tid).get("waiting_since") == first))
        c, _ = patch("advisor_a", tid, {"status": "answered"})
        out.append(("staff cannot mark a request answered without a reply (0036)",
                    c >= 400 and row(tid) == {"status": "open", "waiting_since": first}))
        for who in ("student_a", "advisor_a", "admin"):
            patch(who, tid, {"waiting_since": "2000-01-01T00:00:00Z"})
        out.append(("nobody writes the clock directly (student, advisor, admin)", row(tid).get("waiting_since") == first))
        c, m = msg("advisor_a", tid, "reply")
        out.append(("a staff reply clears the clock", row(tid) == {"status": "answered", "waiting_since": None}))
        if isinstance(m, list) and m:
            call(url, key, "DELETE", f"/rest/v1/messages?id=eq.{m[0]['id']}", t["advisor_a"])
            out.append(("deleting the reply brings back the first waiting time", row(tid) == {"status": "open", "waiting_since": first}))
        else:
            out.append(("deleting the reply brings back the first waiting time (reply was not created)", False))
        patch("advisor_a", tid, {"status": "closed"})
        out.append(("closing clears the clock", row(tid) == {"status": "closed", "waiting_since": None}))
        c, _ = patch("advisor_a", tid, {"status": "open"})
        r = row(tid)
        out.append(("the advisor reopens; the clock restarts", c == 200 and r.get("status") == "open" and bool(r.get("waiting_since"))))
        # 0037: deleting a message is not a reply - a reopened request whose last message is staff stays open
        msg("advisor_a", tid, "second reply")
        patch("advisor_a", tid, {"status": "closed"}); patch("advisor_a", tid, {"status": "open"})
        before = row(tid)
        olds = q("admin", f"messages?select=id&thread_id=eq.{tid}&order=id")
        dc, gone = call(url, key, "DELETE", f"/rest/v1/messages?id=eq.{olds[0]['id']}&select=id", t["admin"]) if olds else (0, [])
        out.append(("deleting an old message keeps a reopened request open with its clock (0037)",
                    dc == 200 and gone == [{"id": olds[0]["id"]}] and before.get("status") == "open"
                    and bool(before.get("waiting_since")) and row(tid) == before))
        # an answered request stays answered when an older student message is deleted
        msg("advisor_a", tid, "third reply")
        olds = q("admin", f"messages?select=id&thread_id=eq.{tid}&order=id")
        if olds:
            call(url, key, "DELETE", f"/rest/v1/messages?id=eq.{olds[0]['id']}", t["admin"])
        out.append(("deleting an older message keeps an answered request answered", row(tid) == {"status": "answered", "waiting_since": None}))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{tid}", t["admin"])
    # 0037: deleting the student message that started the clock moves it to the next student message
    c, t2 = call(url, key, "POST", "/rest/v1/rpc/start_thread", t["student_a"], {"p_subject": "rls_test clock 2", "p_body": "question"})
    if c != 200:
        return out + [("start a second thread for the clock-move probe", False)]
    try:
        msg("student_a", t2, "any news?")
        ms = q("admin", f"messages?select=id,created_at&thread_id=eq.{t2}&order=id")
        dc, _ = call(url, key, "DELETE", f"/rest/v1/messages?id=eq.{ms[0]['id']}&select=id", t["admin"]) if len(ms) == 2 else (0, None)
        r2 = row(t2)
        out.append(("deleting the message that started the clock moves it to the next student message (0037)",
                    dc == 200 and r2.get("status") == "open" and len(ms) == 2
                    and r2.get("waiting_since", "")[:19] == ms[1]["created_at"][:19]))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{t2}", t["admin"])
    return out


def probes_soft_close(url, key, t, q):
    """0047: staff "Done" keeps later student messages out of the overdue clock; undo brings it back; the student closes
    their own answered thread. Only through the two functions, only by the right people, only when answered."""
    out = []
    rpc = lambda who, fn, body: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t[who], body)[0]  # noqa: E731
    done = lambda who, tid, d=True: rpc(who, "mark_thread_done", {"p_thread_id": tid, "p_done": d})  # noqa: E731
    shut = lambda who, tid: rpc(who, "student_close_thread", {"p_thread_id": tid})  # noqa: E731
    msg = lambda who, tid, b: call(url, key, "POST", "/rest/v1/messages", t[who], {"thread_id": tid, "body": b})  # noqa: E731
    row = lambda tid: (q("admin", f"threads?select=status,waiting_since,done_at,closed_by&id=eq.{tid}") or [{}])[0]  # noqa: E731
    c, tid = call(url, key, "POST", "/rest/v1/rpc/start_thread", t["student_a"], {"p_subject": "rls_test soft close", "p_body": "question"})
    if c != 200:
        return [("start a thread for the soft-close probes", False)]
    ok = lambda code: code in (200, 204)  # noqa: E731
    try:
        out.append(("staff cannot mark an unanswered request done", done("advisor_a", tid) >= 400 and row(tid)["done_at"] is None))
        out.append(("the student cannot close an unanswered request", shut("student_a", tid) >= 400 and row(tid)["status"] == "open"))
        msg("advisor_a", tid, "reply")
        # advisor_a2 shares student_a's group, so the unrelated advisor is advisor_a on student_b's answered thread
        c2, other = call(url, key, "POST", "/rest/v1/rpc/start_thread", t["student_b"], {"p_subject": "rls_test soft close b", "p_body": "q"})
        if c2 == 200:
            msg("admin", other, "reply")
            out.append(("an unrelated advisor cannot mark it done", done("advisor_a", other) >= 400 and row(other)["done_at"] is None))
            call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{other}", t["admin"])
        else:
            out.append(("start student_b's thread for the unrelated-advisor probe", False))
        out.append(("the student cannot mark it done", done("student_a", tid) >= 400 and row(tid)["done_at"] is None))
        out.append(("the group advisor marks it done", ok(done("advisor_a", tid)) and bool(row(tid)["done_at"])))
        first = row(tid)["done_at"]
        for who in ("student_a", "advisor_a", "admin"):
            call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}", t[who], {"done_at": None})
        out.append(("nobody writes done_at directly", row(tid)["done_at"] == first))
        msg("student_a", tid, "thanks")
        r = row(tid)
        out.append(("a student message after Done does not start the clock", r["status"] == "answered" and r["waiting_since"] is None))
        r_ok = ok(done("advisor_a", tid, False))
        r = row(tid)
        out.append(("undo opens it again and the clock starts", r_ok and r["status"] == "open" and bool(r["waiting_since"]) and r["done_at"] is None))
        out.append(("another student cannot close it", shut("student_b", tid) >= 400))
        msg("advisor_a", tid, "second reply")
        out.append(("the student closes their answered request; closed_by is Student",
                    ok(shut("student_a", tid)) and row(tid) | {"waiting_since": None} == {"status": "closed", "waiting_since": None, "done_at": None, "closed_by": "Student"}))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{tid}", t["admin"])
    return out


def probes_forward(url, key, t, q):
    """0048: the group advisor / admin forwards a request to one duty holder of a chosen course; the old routing goes,
    the clock keeps its time, statistics count it for the new person. Dev duty: Test Course section -> Test Advisor A2."""
    out = []
    fwd = lambda who, tid, course="Test Course", via="section", staff="Test Advisor A2": call(  # noqa: E731
        url, key, "POST", "/rest/v1/rpc/forward_thread", t[who], {"p_thread_id": tid, "p_course": course, "p_via": via, "p_staff": staff})[0]
    row = lambda tid: (q("admin", f"threads?select=status,waiting_since,forwarded_to,forwarded_via,routed&id=eq.{tid}") or [{}])[0]  # noqa: E731
    opts = lambda who: call(url, key, "POST", "/rest/v1/rpc/forward_options", t[who], {})  # noqa: E731
    c, o = opts("advisor_a")
    out.append(("staff read the forward options", c == 200 and {"course": "Test Course", "via": "section", "staff": "Test Advisor A2"} in (o or [])))
    out.append(("a student cannot read the forward options", opts("student_a")[0] >= 400))
    c, tid = call(url, key, "POST", "/rest/v1/rpc/start_thread", t["student_a"], {"p_subject": "rls_test forward", "p_body": "question"})
    c2, other = call(url, key, "POST", "/rest/v1/rpc/start_thread", t["student_b"], {"p_subject": "rls_test forward b", "p_body": "q"})
    if c != 200 or c2 != 200:
        return out + [("start threads for the forward probes", False)]
    try:
        before = row(tid)
        out.append(("the student cannot forward", fwd("student_a", tid) >= 400 and row(tid)["forwarded_to"] is None))
        out.append(("an advisor outside the student's group cannot forward", fwd("advisor_a", other) >= 400 and row(other)["forwarded_to"] is None))
        out.append(("forwarding to someone without that duty is refused", fwd("advisor_a", tid, staff="Test Advisor A") >= 400))
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}", t["advisor_a"], {"forwarded_to": "Test Advisor A2"})
        out.append(("nobody writes the forward columns directly", row(tid)["forwarded_to"] is None))
        ok = fwd("advisor_a", tid) in (200, 204)
        r = row(tid)
        out.append(("the group advisor forwards; the clock keeps its time",
                    ok and r["forwarded_to"] == "Test Advisor A2" and r["forwarded_via"] == "section" and r["routed"]
                    and r["waiting_since"] == before["waiting_since"] and r["status"] == "open"))
        out.append(("only the new person is on the request",
                    q("admin", f"thread_staff?select=staff_name,via&thread_id=eq.{tid}") == [{"staff_name": "Test Advisor A2", "via": "section"}]))
        out.append(("the log counts it for the new person", q("admin", f"request_log?select=assigned_to&thread_id=eq.{tid}") == [{"assigned_to": ["Test Advisor A2"]}]))
        c, ds = call(url, key, "POST", "/rest/v1/rpc/dean_staff", t["admin"], {"p_from": "2000-01-01T00:00:00Z", "p_to": "2100-01-01T00:00:00Z"})
        a2 = next((x for x in (ds or []) if x.get("staff") == "Test Advisor A2"), {})
        out.append(("the staff table shows it open for the new person", c == 200 and a2.get("open_now", 0) >= 1))
        msg = call(url, key, "POST", "/rest/v1/messages", t["advisor_a2"], {"thread_id": tid, "body": "section reply"})[0]
        out.append(("the new person answers it", msg in (200, 201)
                    and q("student_a", f"messages?select=sender_role&thread_id=eq.{tid}&sender_role=not.is.null") == [{"sender_role": "section"}]))
    finally:
        for x in (tid, other):
            call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{x}", t["admin"])
    return out


def probes_student_delete(url, key, t, q):
    """0049: the student deletes their own request before any staff reply; it leaves request_log too."""
    out = []
    dele = lambda who, tid: call(url, key, "POST", "/rest/v1/rpc/student_delete_thread", t[who], {"p_thread_id": tid})[0]  # noqa: E731
    exists = lambda tid: len(q("admin", f"threads?select=id&id=eq.{tid}")) == 1  # noqa: E731
    start = lambda: call(url, key, "POST", "/rest/v1/rpc/start_thread", t["student_a"], {"p_subject": "rls_test delete", "p_body": "q"})  # noqa: E731
    c1, a = start()
    c2, b = start()
    if c1 != 200 or c2 != 200:
        return [("start threads for the student-delete probes", False)]
    try:
        out.append(("another student cannot delete it", dele("student_b", a) >= 400 and exists(a)))
        out.append(("staff cannot use the student delete", dele("advisor_a", a) >= 400 and exists(a)))
        out.append(("the student deletes their unanswered request; the log row goes too",
                    dele("student_a", a) in (200, 204) and not exists(a)
                    and q("admin", f"request_log?select=thread_id&thread_id=eq.{a}") == []))
        call(url, key, "POST", "/rest/v1/messages", t["advisor_a"], {"thread_id": b, "body": "reply"})
        out.append(("after a staff reply the student cannot delete it", dele("student_a", b) >= 400 and exists(b)))
        out.append(("the student still cannot delete threads directly",
                    call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{b}&select=id", t["student_a"])[1] in ([], None) and exists(b)))
    finally:
        for x in (a, b):
            call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{x}", t["admin"])
    return out


def probes_step28(url, key, acc, t, q):
    """0038: a lecture absence goes to the lecture attendance coordinator, a section / lab absence to the course's section
    coordinator instead (fallback: lecture route when the course has none). Dev: Test Course -> attendance Test Advisor A,
    section Test Advisor A2; Test Course 2 -> attendance Test Advisor A, no section coordinator."""
    out = []
    sb = acc["student_b"]["login"]
    rpc = lambda body: call(url, key, "POST", "/rest/v1/rpc/start_absence", t["student_b"], body)  # noqa: E731
    ids = [r["id"] for r in q("student_b", "courses?select=id&cohort=eq.Test&name=in.(Test%20Course,Test%20Course%202)")]
    if len(ids) != 2:
        return [("dev has two Test courses for step-28 probes", False)]
    call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])
    call(url, key, "POST", "/rest/v1/rpc/set_my_courses", t["student_b"], {"p_course_ids": ids})
    who = lambda tid: sorted((r["staff_name"], r["via"]) for r in q("admin", f"thread_staff?select=staff_name,via&thread_id=eq.{tid}"))  # noqa: E731
    try:
        c1, t1 = rpc({"p_items": [{"course": "Test Course", "type": "section", "week": 3}], "p_body": "rls_test 28 section"})
        c2, t2 = rpc({"p_items": [{"course": "Test Course", "type": "lecture", "week": 4}, {"course": "Test Course", "type": "lab", "week": 4}], "p_body": "rls_test 28 both"})
        c3, t3 = rpc({"p_items": [{"course": "Test Course 2", "type": "lab", "week": 2}], "p_body": "rls_test 28 fallback"})
        c4, t4 = rpc({"p_items": [{"course": "Test Course", "type": "lecture", "week": 5}], "p_body": "rls_test 28 lecture"})
        out.append(("step-28 setup: four absences sent", c1 == c2 == c3 == c4 == 200))
        if c1 == c2 == c3 == c4 == 200:
            out.append(("a section absence goes to the section coordinator, not the lecture one", who(t1) == [("Test Advisor A2", "section")]))
            out.append(("lecture + lab in one course reaches both coordinators", who(t2) == [("Test Advisor A", "attendance"), ("Test Advisor A2", "section")]))
            out.append(("a lab absence with no section coordinator falls back to the lecture route", who(t3) == [("Test Advisor A", "attendance")]))
            out.append(("a lecture absence stays with the lecture attendance coordinator", who(t4) == [("Test Advisor A", "attendance")]))
            out.append(("the lecture coordinator does not see a section-only absence", q("advisor_a", f"threads?select=id&id=eq.{t1}") == []))
            out.append(("the section coordinator sees and answers it", len(q("advisor_a2", f"threads?select=id&id=eq.{t1}")) == 1
                        and call(url, key, "POST", "/rest/v1/messages", t["advisor_a2"], {"thread_id": t1, "body": "section reply"})[0] in (200, 201)))
            out.append(("the student sees the section coordinator's role", q("student_b", f"messages?select=sender_role&thread_id=eq.{t1}&sender_role=not.is.null") == [{"sender_role": "section"}]))
        out.append(("staff read only their own section duties", q("advisor_a2", "duty_sections?select=course") == [{"course": "Test Course"}]
                    and q("advisor_a", "duty_sections?select=course") == [] and q("student_b", "duty_sections?select=course") == []))
        out.append(("only the admin writes section duties", call(url, key, "POST", "/rest/v1/duty_sections", t["advisor_a2"],
                    {"course": "Test Course 2", "staff_name": "Test Advisor A2"})[0] >= 400 and q("admin", "duty_sections?select=course&course=eq.Test%20Course%202") == []))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])
    return out


def probes_absence_decisions(url, key, t, q):
    def rpc(actor, fn, body):
        return call(url, key, "POST", f"/rest/v1/rpc/{fn}", t.get(actor), body)

    def decide(actor, tid, decision="accepted", reason="Verified"):
        return rpc(actor, "decide_absence", {"p_thread_id": tid, "p_decision": decision, "p_reason": reason})[0]

    def absence(actor, items):
        code, tid = rpc(actor, "start_absence", {"p_items": items, "p_body": "rls_test absence decision"})
        if code == 200 and isinstance(tid, int):
            created.append(tid)
            return tid
        return None

    item = {"course": "Test Course", "type": "section", "week": 3}
    created = []
    try:
        own = absence("student_a", [item])
        routed = absence("student_b", [item])
        multi = absence("student_b", [item, {**item, "week": 4}])
        if None in (own, routed, multi):
            return [("absence decision probe fixtures created", False)]
        select = f"threads?id=eq.{own}&select=absence_decision,absence_decision_reason"
        out = [
            ("student cannot decide their own absence", decide("student_a", own) >= 400),
            ("unrelated advisor cannot decide", decide("advisor_a", routed) >= 400),
            ("section coordinator can read but cannot decide outside their group",
             len(q("advisor_a2", f"threads?id=eq.{routed}&select=id")) == 1 and decide("advisor_a2", routed) >= 400),
            ("admin cannot decide multi-row absences", decide("admin", multi) >= 400),
            ("decision and nonblank reason are required",
             decide("advisor_a", own, "unknown") == 400 and decide("advisor_a", own, reason=" \t\n") == 400),
            ("group advisor cannot set decision directly",
             call(url, key, "PATCH", "/rest/v1/" + select, t["advisor_a"],
                  {"absence_decision": "accepted", "absence_decision_reason": "Direct write"})[0] >= 400),
            ("group advisor can accept while admin can reject",
             decide("advisor_a", own, reason=" Verified ") in (200, 204)
             and decide("admin", routed, "rejected") in (200, 204)),
            ("student reads their own trimmed decision reason only",
             q("student_a", select) == [{"absence_decision": "accepted", "absence_decision_reason": "Verified"}]
             and q("student_b", select) == []),
            ("a second decision cannot replace the first", decide("admin", own, "rejected") >= 400),
        ]
        if "dean" in t:
            out.append(("dean cannot decide an absence", decide("dean", own) == 403))
        return out
    finally:
        for tid in created:
            call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{tid}", t["admin"])


def probes_step27(url, key, acc, t, q):
    """0033: an absence / exam excuse in two courses becomes two conversations, each reaching only its course's coordinator."""
    out = []
    sb = acc["student_b"]["login"]
    rpc = lambda fn, body: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t["student_b"], body)  # noqa: E731
    ids = [r["id"] for r in q("student_b", "courses?select=id&cohort=eq.Test&name=in.(Test%20Course,Test%20Course%202)")]
    if len(ids) != 2:
        return [("dev has two Test courses for step-27 probes", False)]
    rpc("set_my_courses", {"p_course_ids": ids})
    try:
        c, _ = rpc("start_absence", {"p_items": [{"course": "Test Course", "type": "lecture", "week": 2},
                                                 {"course": "Test Course", "type": "section", "week": 3},
                                                 {"course": "Test Course 2", "type": "lecture", "week": 2}], "p_body": "rls_test 27"})
        th = q("student_b", "threads?select=id,subject&kind=eq.absence&order=id")
        out.append(("an absence in two courses makes two conversations", c == 200 and len(th) == 2))
        if len(th) == 2:
            a, b = th
            out.append(("each conversation names its course", a["subject"].endswith("Absence: Test Course") and b["subject"].endswith("Absence: Test Course 2")))
            out.append(("each keeps only its course's rows",
                        sorted(r["week"] for r in q("student_b", f"absence_items?select=week&thread_id=eq.{a['id']}")) == [2, 3]
                        and q("student_b", f"absence_items?select=course&thread_id=eq.{b['id']}") == [{"course": "Test Course 2"}]))
            # on dev Test Advisor A takes attendance in both test courses: one coordinator row per conversation
            # 0038: Test Course has a section row -> its section coordinator (Test Advisor A2) joins that conversation only
            out.append(("each conversation reaches its own course's coordinators",
                        [len(q("advisor_a", f"thread_staff?select=via&thread_id=eq.{x['id']}")) for x in th] == [1, 1]
                        and [r["id"] for r in q("advisor_a2", f"threads?select=id&id=in.({a['id']},{b['id']})")] == [a["id"]]))
            out.append(("every conversation carries the student's message",
                        all(len(q("student_b", f"messages?select=id&thread_id=eq.{x['id']}")) == 1 for x in th)))
        c, _ = rpc("start_exam_excuse", {"p_items": [{"course": "Test Course", "exam_type": "midterm", "exam_date": __import__("datetime").date.today().isoformat()},
                                                     {"course": "Test Course 2", "exam_type": "final", "exam_date": __import__("datetime").date.today().isoformat()}],
                                         "p_reason": "other", "p_body": "rls_test 27 excuse"})
        ex = q("student_b", "threads?select=id&kind=eq.exam_excuse")
        out.append(("an exam excuse in two courses makes two conversations", c == 200 and len(ex) == 2))
        out.append(("the course coordinator sees only their course's excuse",
                    len(q("advisor_a", f"threads?select=id&kind=eq.exam_excuse&student_id=eq.{sb}")) == 1))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])
    return out


def probes_step26(url, key, acc, t, q):
    """0032: staff delete their own message only; students delete nothing; the thread status follows."""
    out = []
    c, tid = call(url, key, "POST", "/rest/v1/rpc/start_thread", t["student_a"], {"p_subject": "rls_test 26", "p_body": "question"})
    if c != 200:
        return [("step-26 setup: student_a opens a thread", False)]
    try:
        c, m = call(url, key, "POST", "/rest/v1/messages?select=id", t["advisor_a"], {"thread_id": tid, "body": "wrong reply"})
        mid = m[0]["id"]
        first = q("student_a", f"messages?select=id&thread_id=eq.{tid}&order=id")[0]["id"]
        dele = lambda who, i: call(url, key, "DELETE", f"/rest/v1/messages?id=eq.{i}&select=id", t.get(who))  # noqa: E731
        dele("student_a", mid); dele("advisor_a2", mid)
        out.append(("student and co-advisor cannot delete a staff message", len(q("student_a", f"messages?select=id&id=eq.{mid}")) == 1))
        dele("student_a", first); dele("advisor_a", first)
        out.append(("nobody but the admin deletes the student's message", len(q("student_a", f"messages?select=id&id=eq.{first}")) == 1))
        code, gone = dele("advisor_a", mid)
        out.append(("staff delete their own message", code == 200 and gone == [{"id": mid}] and q("student_a", f"messages?select=id&id=eq.{mid}") == []))
        out.append(("the thread goes back to waiting", q("student_a", f"threads?select=status&id=eq.{tid}") == [{"status": "open"}]))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{tid}", t["admin"])
    return out


def probes_step25(url, key, acc, t, q):
    """0031: a staff member turns WhatsApp contact off; students then cannot read the number at all."""
    out = []
    on = lambda who, v: call(url, key, "POST", "/rest/v1/rpc/set_my_whatsapp_on", t.get(who), {"p_on": v})[0]  # noqa: E731
    row = "staff_contacts?select=whatsapp&staff_name=eq.Test%20Advisor%20A"
    if not q("advisor_a", row):
        return [("dev: Test Advisor A has a WhatsApp number for step-25 probes", False)]
    try:
        out.append(("staff switch WhatsApp off", on("advisor_a", False) == 200))
        out.append(("students cannot read a number that is off", q("student_a", row) == []))
        out.append(("other staff cannot read it either", q("advisor_a2", row) == []))
        out.append(("the owner and the admin still read it", len(q("advisor_a", row)) == 1 and len(q("admin", row)) == 1))
        out.append(("students cannot use the switch", on("student_a", True) >= 400 and on(None, True) >= 400))
        out.append(("the switch cannot be written directly", call(url, key, "PATCH", "/rest/v1/staff_contacts?staff_name=eq.Test%20Advisor%20A",
                    t["advisor_a"], {"whatsapp_on": True})[0] >= 400 or q("student_a", row) == []))
    finally:
        on("advisor_a", True)
    out.append(("switching back on shows it again", len(q("student_a", row)) == 1))
    return out


def probes_step24(url, key, acc, t, q):
    """0030: staff messages carry the writer's name and role; coordinator-led requests are flagged; the log keeps
    every replier and who closed it."""
    out = []
    sb = acc["student_b"]["login"]
    rpc = lambda who, fn, body: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t.get(who), body)  # noqa: E731
    c1, qid = rpc("student_a", "start_thread", {"p_subject": "rls_test 24", "p_body": "x"})
    cid = q("student_b", "courses?select=id&cohort=eq.Test&name=eq.Test%20Course")
    if cid:
        rpc("student_b", "set_my_courses", {"p_course_ids": [cid[0]["id"]]})
    c2, tid = rpc("student_b", "start_absence", {"p_items": [{"course": "Test Course", "type": "lecture", "week": 4}], "p_body": "rls_test 24"})
    if not (c1 == c2 == 200):
        return [("step-24 setup: two requests", False)]
    try:
        call(url, key, "POST", "/rest/v1/messages", t["advisor_a"], {"thread_id": qid, "body": "advisor reply"})
        call(url, key, "POST", "/rest/v1/messages", t["advisor_a"], {"thread_id": tid, "body": "coordinator reply"})
        out.append(("student sees the advisor's name and role", q("student_a", f"messages?select=sender_name,sender_role&thread_id=eq.{qid}&order=id")
                    == [{"sender_name": None, "sender_role": None}, {"sender_name": "Test Advisor A", "sender_role": "advisor"}]))
        out.append(("student sees the attendance coordinator's role", q("student_b", f"messages?select=sender_role&thread_id=eq.{tid}&sender_role=not.is.null")
                    == [{"sender_role": "attendance"}]))
        out.append(("a request to a coordinator is flagged routed", q("student_b", f"threads?select=routed&id=eq.{tid}") == [{"routed": True}]
                    and q("student_a", f"threads?select=routed&id=eq.{qid}") == [{"routed": False}]))
        out.append(("a student cannot fake the sender name", call(url, key, "POST", "/rest/v1/messages", t["student_a"],
                    {"thread_id": qid, "body": "x", "sender_name": "Test Advisor A", "sender_role": "advisor"})[0] >= 400))
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{qid}", t["advisor_a"], {"routed": True, "closed_by": "x"})
        out.append(("routed / closed_by cannot be written", q("student_a", f"threads?select=routed,closed_by&id=eq.{qid}") == [{"routed": False, "closed_by": None}]))
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{qid}", t["advisor_a"], {"status": "closed"})
        out.append(("the log keeps repliers and who closed it", q("admin", f"request_log?select=repliers,closed_by&thread_id=eq.{qid}")
                    == [{"repliers": ["Test Advisor A"], "closed_by": "Test Advisor A"}]))
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{qid}", t["advisor_a"], {"status": "open"})
        out.append(("advisor reopens; closed_at clears", q("student_a", f"threads?select=status,closed_at&id=eq.{qid}") == [{"status": "open", "closed_at": None}]))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{qid}", t["admin"])
        call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])
    return out


def probes_step23(url, key, acc, t, q):
    """0028 course problem: one registered course; lecture/section + number, or an exam type; reaches the coordinator."""
    out = []
    ids = [r["id"] for r in q("student_b", "courses?select=id&cohort=eq.Test&name=in.(Test%20Course,Test%20Course%202)")]
    if len(ids) != 2:
        return [("dev has 'Test Course' for step-23 probes", False)]
    call(url, key, "POST", "/rest/v1/rpc/set_my_courses", t["student_b"], {"p_course_ids": ids})
    def ci(issue, st=None, no=None, ex=None, course="Test Course", who="student_b", body="rls_test 23"):
        return call(url, key, "POST", "/rest/v1/rpc/start_course_issue", t.get(who),
                    {"p_course": course, "p_issue": issue, "p_session_type": st, "p_session_nos": no, "p_exam_type": ex, "p_body": body})
    out.append(("a problem kind must be picked", ci("boring", "lecture", [3])[0] >= 400))
    out.append(("an empty number list is refused", ci("missing_content", "lecture", [])[0] >= 400))
    out.append(("missing content needs lecture/section and a number", ci("missing_content")[0] >= 400 and ci("missing_content", "lab", [3])[0] >= 400))
    out.append(("lecture number stays in range", ci("explanation", "lecture", [2, 99])[0] >= 400))
    out.append(("an exam problem needs the exam type", ci("exam")[0] >= 400 and ci("exam", ex="quiz")[0] >= 400))
    out.append(("a course problem needs a message", ci("explanation", "section", [2], body="  ")[0] >= 400))
    out.append(("unregistered course is refused", ci("explanation", "lecture", [1], course="Medicinal Plants")[0] >= 400))
    out.append(("advisors cannot send a course problem", ci("explanation", "lecture", [1], who="advisor_a")[0] >= 400))
    out.append(("anon cannot send a course problem", ci("explanation", "lecture", [1], who=None)[0] >= 400))
    c1, t1 = ci("missing_content", "section", [7, 4, 4])     # several numbers, repeats dropped, sorted
    c2, t2 = ci("exam", "lecture", [2], "final")          # lecture details are dropped for an exam problem
    c3, t3 = ci("activity", "lecture", [2], "final")      # an activity question keeps only the course and the message
    try:
        out.append(("students send a course problem", c1 == 200 and c2 == 200))
        out.append(("an activity question keeps no lecture or exam details", c3 == 200 and
                    q("student_b", f"regrade_items?select=issue,session_type,session_nos,exam_type&thread_id=eq.{t3}")
                    == [{"issue": "activity", "session_type": None, "session_nos": None, "exam_type": None}]))
        if c1 == 200 and c2 == 200:
            out.append(("rows keep the problem details",
                        q("student_b", f"regrade_items?select=issue,session_type,session_nos,exam_type&thread_id=eq.{t1}")
                        == [{"issue": "missing_content", "session_type": "section", "session_nos": [4, 7], "exam_type": None}] and
                        q("student_b", f"regrade_items?select=issue,session_type,session_nos,exam_type&thread_id=eq.{t2}")
                        == [{"issue": "exam", "session_type": None, "session_nos": None, "exam_type": "final"}]))
            out.append(("a course problem reaches the course coordinator", len(q("advisor_a", f"threads?select=id&id=eq.{t1}")) == 1))
            out.append(("other students do not see it", q("student_a2", f"threads?select=id&id=in.({t1},{t2})") == []))
            call(url, key, "PATCH", f"/rest/v1/regrade_items?thread_id=eq.{t1}", t["student_b"], {"session_nos": [9]})
            out.append(("details cannot be changed afterwards",
                        q("student_b", f"regrade_items?select=session_nos&thread_id=eq.{t1}") == [{"session_nos": [4, 7]}]))
    finally:
        for th in (t1, t2, t3):
            if isinstance(th, int):
                call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{th}", t["admin"])
    return out


def probes_step22(url, key, acc, t, q):
    """0027 staff reminders: prefs are own-row and staff-only; the outbox and the tick are closed to every client."""
    out = []
    pref = lambda who, kind, on: call(url, key, "POST", "/rest/v1/rpc/set_nudge_pref", t.get(who), {"p_kind": kind, "p_on": on})  # noqa: E731
    try:
        out.append(("staff switch a reminder off", pref("advisor_a", "weekly", False)[0] in (200, 204)))
        out.append(("staff read their own reminder settings", q("advisor_a", "staff_nudge_prefs?select=off") == [{"off": ["weekly"]}]))
        out.append(("staff cannot read others' reminder settings", q("admin", "staff_nudge_prefs?select=off&off=cs.{weekly}") == []))
        out.append(("unknown reminder kind refused", pref("advisor_a", "spam", False)[0] >= 400))
        out.append(("students cannot set reminders", pref("student_a", "morning", False)[0] >= 400))
        out.append(("anon cannot set reminders", pref(None, "morning", False)[0] >= 400))
        out.append(("settings cannot be written directly", call(url, key, "POST", "/rest/v1/staff_nudge_prefs", t["advisor_a"],
                    {"user_id": None, "off": []})[0] >= 400))
        out.append(("nobody reads the reminder outbox", all(call(url, key, "GET", "/rest/v1/nudge_log?select=id", t.get(w))[0] >= 400
                    for w in ("student_a", "advisor_a", "admin", None))))
        out.append(("clients cannot run the reminder job", all(
                    call(url, key, "POST", "/rest/v1/rpc/nudge_tick", t.get(w), {})[0] >= 400 and
                    call(url, key, "POST", "/rest/v1/rpc/push_nudge_targets", t.get(w), {"p_ids": [1]})[0] >= 400
                    for w in ("student_a", "advisor_a", "admin", None))))
    finally:
        pref("advisor_a", "weekly", True)
    out.append(("switching back on clears it", q("advisor_a", "staff_nudge_prefs?select=off") == [{"off": []}]))
    return out


def probes_step21(url, key, acc, t, q):
    """0026 group WhatsApp links: a student reads only their own group's; the group's advisors theirs; admin writes."""
    out = []
    link = lambda c: "https://chat.whatsapp.com/" + c  # noqa: E731
    g1 = q("student_a", "students?select=group_code&limit=1")
    g2 = q("student_b", "students?select=group_code&limit=1")
    if not (g1 and g2):
        return [("dev has groups for step-21 probes", False)]
    a, b = g1[0]["group_code"], g2[0]["group_code"]
    for g in (a, b):
        call(url, key, "DELETE", f"/rest/v1/group_links?group_code=eq.{g}", t["admin"])
    try:
        out.append(("admin saves a group link", call(url, key, "POST", "/rest/v1/group_links", t["admin"],
                    {"group_code": a, "whatsapp_url": link("AbCdEfGhIjKlMn01")})[0] in (200, 201)))
        call(url, key, "POST", "/rest/v1/group_links", t["admin"], {"group_code": b, "whatsapp_url": link("ZyXwVuTsRqPoNm02")})
        out.append(("a link must be a WhatsApp group link", call(url, key, "PATCH", f"/rest/v1/group_links?group_code=eq.{a}", t["admin"],
                    {"whatsapp_url": "https://evil.example/x"})[0] >= 400))
        out.append(("a student reads their own group's link", len(q("student_a", f"group_links?select=whatsapp_url&group_code=eq.{a}")) == 1))
        out.append(("a student cannot read another group's link", q("student_a", f"group_links?select=whatsapp_url&group_code=eq.{b}") == []))
        out.append(("the group's advisor reads its link", len(q("advisor_a", f"group_links?select=whatsapp_url&group_code=eq.{a}")) == 1))
        out.append(("anon reads no links", q(None, "group_links?select=group_code") == []))
        out.append(("students cannot change links", call(url, key, "PATCH", f"/rest/v1/group_links?group_code=eq.{a}", t["student_a"],
                    {"whatsapp_url": link("Hijacked000000001")}) is not None and
                    q("admin", f"group_links?select=whatsapp_url&group_code=eq.{a}") == [{"whatsapp_url": link("AbCdEfGhIjKlMn01")}]))
        out.append(("advisors cannot add links", call(url, key, "POST", "/rest/v1/group_links", t["advisor_a"],
                    {"group_code": "TEST-X", "whatsapp_url": link("AbCdEfGhIjKlMn03")})[0] >= 400))
    finally:
        for g in (a, b):
            call(url, key, "DELETE", f"/rest/v1/group_links?group_code=eq.{g}", t["admin"])
    return out


def probes_step20(url, key, acc, t, q):
    """0025: psychological support request (group advisors only) and open office hours (capacity null = no limit)."""
    out = []
    sa, sb = acc["student_a"]["login"], acc["student_b"]["login"]
    sup = lambda who, body="rls_test 20": call(url, key, "POST", "/rest/v1/rpc/start_support", t.get(who), {"p_body": body})  # noqa: E731
    out.append(("support needs a message", sup("student_a", "  ")[0] >= 400))
    out.append(("advisors cannot open a support request", sup("advisor_a")[0] >= 400))
    out.append(("anon cannot open a support request", sup(None)[0] >= 400))
    out.append(("support kind cannot be set directly",
                call(url, key, "POST", "/rest/v1/threads", t["student_a"], {"student_id": sa, "subject": "x", "kind": "support"})[0] >= 400))
    ca, ta = sup("student_a")          # TEST-1: advised by advisor_a
    cb, tb = sup("student_b")          # TEST-2: not advised by advisor_a, who coordinates Test Course there
    try:
        out.append(("students open a support request", ca == 200 and cb == 200))
        if ca == 200 and cb == 200:
            out.append(("support request carries its kind", q("student_a", f"threads?select=kind&id=eq.{ta}") == [{"kind": "support"}]))
            out.append(("the group's advisor sees the support request", len(q("advisor_a", f"threads?select=id&id=eq.{ta}")) == 1))
            out.append(("course staff do not see another group's support request", q("advisor_a", f"threads?select=id&id=eq.{tb}") == []))
            out.append(("other students do not see it", q("student_a2", f"threads?select=id&id=in.({ta},{tb})") == []))
            out.append(("support request reaches no course staff", q("admin", f"thread_staff?select=staff_name&thread_id=in.({ta},{tb})") == []))
    finally:
        for sid_, th in ((sa, ta), (sb, tb)):
            if isinstance(th, int):
                call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{th}", t["admin"])
    # open office hours
    c, new = call(url, key, "POST", "/rest/v1/office_hours?select=id,capacity", t["advisor_a"],
                  {"staff_name": "Test Advisor A", "starts_at": "2099-03-01T08:00:00Z", "ends_at": "2099-03-01T09:00:00Z"})
    out.append(("a new slot has no limit by default", c in (200, 201) and new and new[0]["capacity"] is None))
    if c in (200, 201) and new:
        nid = new[0]["id"]
        try:
            codes = [call(url, key, "POST", "/rest/v1/bookings", t[who], {"slot_id": nid, "student_id": acc[who]["login"]})[0]
                     for who in ("student_a", "student_a2")]
            out.append(("an open slot takes every student", all(x in (200, 201) for x in codes)))
            out.append(("an open slot can still be given a limit at or above its bookings",
                        call(url, key, "PATCH", f"/rest/v1/office_hours?id=eq.{nid}", t["advisor_a"], {"capacity": 2})[0] in (200, 204)))
            out.append(("but not below them",
                        call(url, key, "PATCH", f"/rest/v1/office_hours?id=eq.{nid}", t["advisor_a"], {"capacity": 1})[0] >= 400))
        finally:
            call(url, key, "DELETE", f"/rest/v1/office_hours?id=eq.{nid}", t["advisor_a"])
    c, capped = call(url, key, "POST", "/rest/v1/office_hours?select=id", t["advisor_a"],
                     {"staff_name": "Test Advisor A", "starts_at": "2099-03-02T08:00:00Z", "ends_at": "2099-03-02T09:00:00Z", "capacity": 1})
    if c in (200, 201) and capped:
        cid = capped[0]["id"]
        try:
            call(url, key, "POST", "/rest/v1/bookings", t["student_a"], {"slot_id": cid, "student_id": sa})
            out.append(("a slot with a limit still refuses the extra student",
                        call(url, key, "POST", "/rest/v1/bookings", t["student_a2"], {"slot_id": cid, "student_id": acc["student_a2"]["login"]})[0] >= 400))
        finally:
            call(url, key, "DELETE", f"/rest/v1/office_hours?id=eq.{cid}", t["advisor_a"])
    return out


def probes_step19(url, key, acc, t, q):
    """0024 exam clash cards: several cards per request, each = two courses + exam type + date, through start_exam_clash."""
    out = []
    sb = acc["student_b"]["login"]
    dt = __import__("datetime")
    today = dt.date.today().isoformat()
    ids = [r["id"] for r in q("student_b", "courses?select=id&cohort=eq.Test&name=in.(Test%20Course,Test%20Course%202)")]
    if len(ids) != 2:
        return [("dev has 'Test Course' and 'Test Course 2' for step-19 probes", False)]
    call(url, key, "POST", "/rest/v1/rpc/set_my_courses", t["student_b"], {"p_course_ids": ids})
    def clash(cards, who="student_b"):
        return call(url, key, "POST", "/rest/v1/rpc/start_exam_clash", t.get(who), {"p_cards": cards, "p_body": "rls_test 19"})
    card = lambda a="Test Course", b="Test Course 2", ty="midterm", d=today: {"a": a, "b": b, "exam_type": ty, "exam_date": d}  # noqa: E731
    out.append(("clash no longer goes the old way",
                call(url, key, "POST", "/rest/v1/rpc/start_course_request", t["student_b"],
                     {"p_kind": "exam_clash", "p_courses": ["Test Course", "Test Course 2"], "p_body": "x"})[0] >= 400))
    out.append(("clash card needs an exam type", clash([card(ty="quiz")])[0] >= 400))
    out.append(("clash card needs a date", clash([{"a": "Test Course", "b": "Test Course 2", "exam_type": "final"}])[0] >= 400))
    out.append(("clash date far away is refused", clash([card(d=(dt.date.today() + dt.timedelta(days=400)).isoformat())])[0] >= 400))
    out.append(("the same card twice is refused (either order)", clash([card(), card(a="Test Course 2", b="Test Course")])[0] >= 400))
    out.append(("clash with an unregistered course is refused", clash([card(b="Medicinal Plants")])[0] >= 400))
    out.append(("advisors cannot send a clash", clash([card()], who="advisor_a")[0] >= 400))
    out.append(("no cards is refused", clash([])[0] >= 400))
    code, tid = clash([card(), card(ty="final", d=(dt.date.today() + dt.timedelta(days=7)).isoformat())])
    try:
        out.append(("two clash cards in one request", code == 200))
        if code == 200:
            rows = q("student_b", f"regrade_items?select=course,exam_type,clash_group&thread_id=eq.{tid}")
            out.append(("each card is two rows with its type and number",
                        sorted((r["clash_group"], r["exam_type"], r["course"]) for r in rows) ==
                        [(1, "midterm", "Test Course"), (1, "midterm", "Test Course 2"), (2, "final", "Test Course"), (2, "final", "Test Course 2")]))
            out.append(("clash stays with the advisors (not course staff)", q("advisor_a", f"threads?select=id&id=eq.{tid}") == []))
            call(url, key, "PATCH", f"/rest/v1/regrade_items?thread_id=eq.{tid}", t["student_b"], {"clash_group": 5})
            out.append(("cards cannot be changed afterwards",
                        sorted({r["clash_group"] for r in q("student_b", f"regrade_items?select=clash_group&thread_id=eq.{tid}")}) == [1, 2]))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])
    return out


def probes_step18(url, key, acc, t, q):
    """0023 exam excuse: exam type + date per course row, reason medical or other.
    Written only through start_exam_excuse; the old course-request path no longer takes exam excuses."""
    out = []
    sb = acc["student_b"]["login"]
    dt = __import__("datetime")
    today = dt.date.today().isoformat()
    ids = [r["id"] for r in q("student_b", "courses?select=id&cohort=eq.Test&name=in.(Test%20Course,Test%20Course%202)")]
    if len(ids) != 2:
        return [("dev has 'Test Course' and 'Test Course 2' for step-18 probes", False)]
    call(url, key, "POST", "/rest/v1/rpc/set_my_courses", t["student_b"], {"p_course_ids": ids})
    def ex(items, reason="medical", who="student_b"):
        return call(url, key, "POST", "/rest/v1/rpc/start_exam_excuse", t.get(who),
                    {"p_items": items, "p_reason": reason, "p_body": "rls_test 18"})
    row = lambda c="Test Course", ty="midterm", d=today: {"course": c, "exam_type": ty, "exam_date": d}  # noqa: E731
    out.append(("exam excuse no longer goes the old way",
                call(url, key, "POST", "/rest/v1/rpc/start_course_request", t["student_b"],
                     {"p_kind": "exam_excuse", "p_courses": ["Test Course"], "p_body": "x"})[0] >= 400))
    out.append(("a reason must be picked", ex([row()], "tired")[0] >= 400))
    out.append(("exam type must be midterm / practical / final", ex([row(ty="quiz")])[0] >= 400))
    out.append(("exam date is required", ex([{"course": "Test Course", "exam_type": "final"}])[0] >= 400))
    out.append(("exam date far in the past is refused", ex([row(d=(dt.date.today() - dt.timedelta(days=400)).isoformat())])[0] >= 400))
    out.append(("same course and exam type twice is refused", ex([row(), row()])[0] >= 400))
    out.append(("unregistered course is refused", ex([row(c="Medicinal Plants")])[0] >= 400))
    out.append(("advisors cannot send an exam excuse", ex([row()], who="advisor_a")[0] >= 400))
    out.append(("reason cannot be set by a direct insert",
                call(url, key, "POST", "/rest/v1/threads", t["student_b"], {"student_id": sb, "subject": "x", "excuse_reason": "medical"})[0] >= 400))
    code, tid = ex([row(), row(ty="practical", d=today)], "medical")
    try:
        out.append(("midterm and practical of one course in one excuse", code == 200))
        if code == 200:
            items = q("student_b", f"regrade_items?select=course,exam_type,exam_date&thread_id=eq.{tid}")
            out.append(("rows keep exam type and date",
                        sorted((i["exam_type"], i["exam_date"]) for i in items) == [("midterm", today), ("practical", today)]))
            out.append(("request keeps the reason", q("student_b", f"threads?select=excuse_reason&id=eq.{tid}") == [{"excuse_reason": "medical"}]))
            out.append(("excuse reaches the course coordinator", len(q("advisor_a", f"threads?select=id&id=eq.{tid}")) == 1))
            call(url, key, "PATCH", f"/rest/v1/regrade_items?thread_id=eq.{tid}", t["student_b"], {"exam_type": "final"})
            call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}", t["student_b"], {"excuse_reason": "other"})
            out.append(("type and reason cannot be changed afterwards",
                        sorted(i["exam_type"] for i in q("student_b", f"regrade_items?select=exam_type&thread_id=eq.{tid}")) == ["midterm", "practical"]
                        and q("student_b", f"threads?select=excuse_reason&id=eq.{tid}") == [{"excuse_reason": "medical"}]))
        out.append(("other reason is accepted", ex([row(c="Test Course 2", ty="final")], "other")[0] == 200))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])
    return out


def probes_step15_16(url, key, acc, t, q):
    """0019 (new request types, saved replies, follow-up flag) and 0020 (request log, admin stats).
    student_b (TEST-2) is not advised by advisor_a, who coordinates 'Test Course' (dev fixture)."""
    out = []
    sa, sb = acc["student_a"]["login"], acc["student_b"]["login"]
    rpc = lambda who, fn, body: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t.get(who), body)  # noqa: E731
    ids = [r["id"] for r in q("student_b", "courses?select=id&cohort=eq.Test&name=in.(Test%20Course,Test%20Course%202)")]
    if len(ids) != 2:
        return [("dev has 'Test Course' and 'Test Course 2' for step-15 probes", False)]
    rpc("student_b", "set_my_courses", {"p_course_ids": ids})
    req = lambda kind, courses, who="student_b": rpc(who, "start_course_request", {"p_kind": kind, "p_courses": courses, "p_body": "rls_test 15"})  # noqa: E731
    out.append(("unknown request type refused", req("complaint", ["Test Course"])[0] >= 400))
    clash = lambda cards, who="student_b": rpc(who, "start_exam_clash", {"p_cards": cards, "p_body": "rls_test 15"})  # noqa: E731
    today15 = __import__("datetime").date.today().isoformat()
    out.append(("a clash needs two different courses",
                clash([{"a": "Test Course", "b": "Test Course", "exam_type": "midterm", "exam_date": today15}])[0] >= 400))
    out.append(("new types refuse an unregistered course", req("withdraw", ["Medicinal Plants"])[0] >= 400))
    out.append(("advisor cannot send a new-type request", req("withdraw", ["Test Course"], "advisor_a")[0] >= 400))
    out.append(("new kinds cannot be set directly",
                call(url, key, "POST", "/rest/v1/threads", t["student_b"], {"student_id": sb, "subject": "x", "kind": "withdraw"})[0] >= 400))
    today = __import__("datetime").date.today().isoformat()
    c1, ex = rpc("student_b", "start_exam_excuse", {"p_items": [{"course": "Test Course", "exam_type": "midterm", "exam_date": today}],
                                                    "p_reason": "other", "p_body": "rls_test 15"})
    c2, cl = clash([{"a": "Test Course", "b": "Test Course 2", "exam_type": "midterm", "exam_date": today15}])
    c3, wd = req("withdraw", ["Test Course 2"])
    if not (c1 == c2 == c3 == 200):
        return out + [("step-15 setup: student_b sends three new requests", False)]
    try:
        out.append(("requests carry their kind and course rows",
                    {r["kind"] for r in q("student_b", f"threads?select=kind&id=in.({ex},{cl},{wd})")} == {"exam_excuse", "exam_clash", "withdraw"}
                    and len(q("student_b", f"regrade_items?select=id&thread_id=eq.{cl}")) == 2))
        out.append(("exam excuse reaches the course coordinator", len(q("advisor_a", f"threads?select=id&id=eq.{ex}")) == 1))
        out.append(("clash and withdrawal stay with the advisors", q("advisor_a", f"threads?select=id&id=in.({cl},{wd})") == []))
        out.append(("the group's advisor (admin) sees all three", len(q("admin", f"threads?select=id&id=in.({ex},{cl},{wd})")) == 3))
        # 0020 request log
        out.append(("request log has the new requests with courses",
                    {r["thread_id"]: sorted(r["courses"]) for r in q("admin", f"request_log?select=thread_id,courses&thread_id=in.({ex},{cl})")}
                    == {ex: ["Test Course"], cl: ["Test Course", "Test Course 2"]}))
        call(url, key, "POST", "/rest/v1/messages", t["advisor_a"], {"thread_id": ex, "body": "noted"})
        call(url, key, "POST", "/rest/v1/messages", t["admin"], {"thread_id": ex, "body": "later reply"})
        lg = q("admin", f"request_log?select=first_reply_by,first_reply_at&thread_id=eq.{ex}")
        out.append(("first staff reply recorded once", bool(lg) and lg[0]["first_reply_by"] == "Test Advisor A" and lg[0]["first_reply_at"]))
        out.append(("only the admin reads the request log",
                    q("student_b", "request_log?select=thread_id") == [] and q("advisor_a", "request_log?select=thread_id") == []))
        out.append(("request log cannot be written",
                    call(url, key, "POST", "/rest/v1/request_log", t["admin"], {"thread_id": 1, "student_id": sb, "kind": "x", "created_at": "2026-01-01"})[0] >= 400))
        st = rpc("admin", "admin_stats", {"p_from": "2000-01-01", "p_to": "2100-01-01"})
        out.append(("admin gets statistics", st[0] == 200 and isinstance(st[1], dict) and st[1].get("total", 0) >= 3
                    and st[1]["by_kind"].get("exam_clash", 0) >= 1))
        out.append(("statistics are admin only", rpc("advisor_a", "admin_stats", {"p_from": "2000-01-01", "p_to": "2100-01-01"})[0] >= 400
                    and rpc("student_b", "admin_stats", {"p_from": "2000-01-01", "p_to": "2100-01-01"})[0] >= 400))
    finally:
        call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])
    out.append(("log rows outlive the deleted thread", len(q("admin", f"request_log?select=thread_id&thread_id=in.({ex},{cl},{wd})")) == 3))
    # saved replies
    code, tp = call(url, key, "POST", "/rest/v1/reply_templates?select=id", t["advisor_a"], {"body": "rls_test template"})
    out.append(("staff save a reply", code in (200, 201)))
    out.append(("saved replies are private", q("advisor_a2", "reply_templates?select=id") == [] and len(q("advisor_a", "reply_templates?select=id")) >= 1))
    out.append(("students cannot save replies", call(url, key, "POST", "/rest/v1/reply_templates", t["student_a"], {"body": "x"})[0] >= 400))
    me_a = q("advisor_a", "profiles?select=user_id")[0]["user_id"]
    out.append(("cannot save a reply as someone else",
                call(url, key, "POST", "/rest/v1/reply_templates", t["advisor_a2"], {"body": "x", "owner": me_a})[0] >= 400))
    call(url, key, "DELETE", "/rest/v1/reply_templates?body=eq.rls_test%20template", t["advisor_a"])
    out.append(("staff delete own replies", q("advisor_a", "reply_templates?select=id&body=eq.rls_test%20template") == []))
    # follow-up flag
    call(url, key, "DELETE", f"/rest/v1/student_flags?student_id=eq.{sa}", t["admin"])
    out.append(("advisor flags own student", call(url, key, "POST", "/rest/v1/student_flags", t["advisor_a"], {"student_id": sa, "note": "rls_test"})[0] in (200, 201)))
    out.append(("co-advisor and admin see the flag",
                len(q("advisor_a2", f"student_flags?select=student_id&student_id=eq.{sa}")) == 1 and len(q("admin", f"student_flags?select=student_id&student_id=eq.{sa}")) == 1))
    out.append(("the student never sees a flag", q("student_a", "student_flags?select=student_id") == []))
    out.append(("advisor cannot flag another group's student",
                call(url, key, "POST", "/rest/v1/student_flags", t["advisor_a"], {"student_id": sb})[0] >= 400))
    out.append(("students cannot flag", call(url, key, "POST", "/rest/v1/student_flags", t["student_b"], {"student_id": sb})[0] >= 400))
    call(url, key, "DELETE", f"/rest/v1/student_flags?student_id=eq.{sa}", t["advisor_a"])
    out.append(("advisor clears the flag", q("admin", f"student_flags?select=student_id&student_id=eq.{sa}") == []))
    return out


def probes_step14(url, key, acc, t, q):
    """0018: course staff. On dev, Test Advisor A coordinates 'Test Course' and takes its attendance, but does not
    advise student_b (TEST-2). Test Advisor A2 has no duties."""
    out = []
    sb = acc["student_b"]["login"]
    rpc = lambda who, fn, body: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t.get(who), body)  # noqa: E731
    cid = q("student_b", "courses?select=id&cohort=eq.Test&name=eq.Test%20Course")
    if not cid:
        return [("dev has 'Test Course' for step-14 probes", False)]
    rpc("student_b", "set_my_courses", {"p_course_ids": [cid[0]["id"]]})
    mine = rpc("student_b", "my_course_staff", {})[1]
    out.append(("student sees coordinators of own courses only",
                isinstance(mine, list) and [(r["course"], r["coordinator"], r["attendance"]) for r in mine]
                == [("Test Course", "Test Advisor A", "Test Advisor A")]))
    out.append(("staff get no rows from my_course_staff", rpc("advisor_a", "my_course_staff", {})[1] == []))
    c, tid = rpc("student_b", "start_absence", {"p_items": [{"course": "Test Course", "type": "lecture", "week": 5}], "p_body": "rls_test routed"})
    c2, rid = rpc("student_b", "start_regrade", {"p_courses": ["Test Course"], "p_body": "rls_test routed regrade"})
    c3, qid = rpc("student_b", "start_thread", {"p_subject": "rls_test private question", "p_body": "x"})
    if not (c == c2 == c3 == 200):
        return out + [("step-14 setup: student_b sends three requests", False)]
    try:
        out.append(("attendance coordinator sees the absence thread and its rows",
                    len(q("advisor_a", f"threads?select=id&id=eq.{tid}")) == 1 and len(q("advisor_a", f"absence_items?select=id&thread_id=eq.{tid}")) == 1))
        out.append(("course coordinator sees the regrade thread", len(q("advisor_a", f"threads?select=id&id=eq.{rid}")) == 1))
        out.append(("they do not see the student's other threads", q("advisor_a", f"threads?select=id&id=eq.{qid}") == []))
        out.append(("they read that student's row only by involvement", [r["id"] for r in q("advisor_a", f"students?select=id&id=eq.{sb}")] == [sb]))
        out.append(("involved staff can reply", call(url, key, "POST", "/rest/v1/messages", t["advisor_a"], {"thread_id": tid, "body": "noted"})[0] in (200, 201)))
        out.append(("involved staff mark it read", rpc("advisor_a", "mark_thread_read", {"p_thread_id": tid})[0] in (200, 204)))
        before = q("student_b", f"threads?select=status&id=eq.{tid}")[0]["status"]
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}", t["advisor_a"], {"status": "open"})
        out.append(("involved staff cannot change status except closing", q("student_b", f"threads?select=status&id=eq.{tid}")[0]["status"] == before))
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}", t["advisor_a"], {"status": "closed"})
        out.append(("involved staff close it (0030)", q("student_b", f"threads?select=status,closed_by&id=eq.{tid}")
                    == [{"status": "closed", "closed_by": "Test Advisor A"}]))
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}", t["advisor_a"], {"status": "open"})
        out.append(("involved staff cannot reopen", q("student_b", f"threads?select=status&id=eq.{tid}")[0]["status"] == "closed"))
        out.append(("course coordinator reads the regrade rows", len(q("advisor_a", f"regrade_items?select=id&thread_id=eq.{rid}")) == 1))
        joined = {r["id"] for r in q("advisor_a", "threads?select=id,thread_staff!inner(staff_name)&thread_staff.staff_name=eq.Test%20Advisor%20A")}
        out.append(("inbox join lists exactly the routed threads", {tid, rid} <= joined and qid not in joined))
        out.append(("uninvolved advisor sees neither thread nor student",
                    q("advisor_a2", f"threads?select=id&id=in.({tid},{rid})") == [] and q("advisor_a2", f"students?select=id&id=eq.{sb}") == []))
        out.append(("staff read only their own thread_staff rows",
                    len(q("advisor_a", f"thread_staff?select=via&thread_id=in.({tid},{rid})")) == 2 and q("advisor_a2", "thread_staff?select=via") == []
                    and q("student_b", "thread_staff?select=via") == []))
        out.append(("thread_staff cannot be written directly",
                    call(url, key, "POST", "/rest/v1/thread_staff", t["advisor_a2"], {"thread_id": qid, "staff_name": "Test Advisor A2", "via": "coordinator"})[0] >= 400))
    finally:      # leave no involvement behind: the base probes expect advisor_a not to see student_b
        call(url, key, "DELETE", f"/rest/v1/threads?student_id=eq.{sb}", t["admin"])
    out.append(("involvement ends when the thread is deleted", q("advisor_a", f"students?select=id&id=eq.{sb}") == []))
    return out


def probes_step13(url, key, acc, t, q):
    """0017: only the admin deletes a message or a whole conversation; a deleted thread takes its rows with it."""
    out = []
    cs = q("student_a", "student_courses?select=courses(name)")
    name = cs[0]["courses"]["name"] if cs else None
    c, tid = call(url, key, "POST", "/rest/v1/rpc/start_absence", t["student_a"],
                  {"p_items": [{"course": name, "type": "lab", "week": 7}], "p_body": "rls_test delete me"})
    if c != 200 or not isinstance(tid, int):
        return [("step-13 setup: student sends a request", False)]
    call(url, key, "POST", "/rest/v1/messages", t["advisor_a"], {"thread_id": tid, "body": "reply to delete"})
    mids = [m["id"] for m in q("admin", f"messages?select=id&thread_id=eq.{tid}&order=id")]
    for who in ("student_a", "advisor_a", "student_b"):
        call(url, key, "DELETE", f"/rest/v1/messages?thread_id=eq.{tid}", t[who])
        call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{tid}", t[who])
    call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{tid}", None)
    # 0032: advisor_a may delete its own reply; the student's message stays (only the admin deletes others')
    out.append(("only the admin deletes others' messages", [m["id"] for m in q("admin", f"messages?select=id&thread_id=eq.{tid}")] == mids[:1]
                and len(mids) == 2))
    out.append(("only the admin can delete a conversation", len(q("admin", f"threads?select=id&id=eq.{tid}")) == 1))
    call(url, key, "DELETE", f"/rest/v1/messages?id=eq.{mids[-1]}", t["admin"])
    left = [m["id"] for m in q("admin", f"messages?select=id&thread_id=eq.{tid}")]
    out.append(("admin deletes one message, the other stays", left == mids[:1]))
    st = q("student_a", f"threads?select=status&id=eq.{tid}")
    out.append(("deleting the advisor's reply puts the thread back to waiting", bool(st) and st[0]["status"] == "open"))
    call(url, key, "DELETE", f"/rest/v1/threads?id=eq.{tid}", t["admin"])
    out.append(("admin deletes a conversation with its messages and rows",
                q("admin", f"threads?select=id&id=eq.{tid}") == [] and q("admin", f"messages?select=id&thread_id=eq.{tid}") == []
                and q("admin", f"absence_items?select=id&thread_id=eq.{tid}") == []))
    return out


def probes_no_profile(t, q):
    """0011: an account that signed in but has no profile row (e.g. self sign-up) reads nothing at all."""
    if "noprofile" not in t:
        return [("no-profile account configured in test_accounts.json", False)]
    tables = ("groups", "staff", "group_advisors", "students", "threads", "messages", "courses", "student_courses",
              "announcements", "office_hours", "duty_summary", "profiles", "push_subscriptions")
    seen = [tb for tb in tables if q("noprofile", f"{tb}?select=*&limit=1") != []]
    return [(f"account without profile reads nothing ({', '.join(seen) or 'all empty'})", seen == [])]


def probes_step11(url, key, acc, t, q):
    """Step 11: push subscriptions are per user and written only through functions; service-role helpers and the
    30-day purge are not callable by users."""
    out = []
    rpc = lambda who, fn, body: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t.get(who), body)[0]  # noqa: E731
    ep = "https://fcm.googleapis.com/fcm/send/rls-test-a"      # 0015: only real push services are accepted
    sub = {"p_endpoint": ep, "p_p256dh": "x", "p_auth": "y"}
    out.append(("anon cannot save a push subscription", rpc(None, "save_push_subscription", sub) >= 400))
    out.append(("student saves own push subscription", rpc("student_a", "save_push_subscription", sub) in (200, 204)))
    out.append(("student reads own subscription", len(q("student_a", "push_subscriptions?select=endpoint")) == 1))
    out.append(("other student cannot read it", q("student_b", "push_subscriptions?select=endpoint") == []))
    out.append(("advisor cannot read it", q("advisor_a", "push_subscriptions?select=endpoint") == []))
    out.append(("subscriptions cannot be inserted directly",
                call(url, key, "POST", "/rest/v1/push_subscriptions", t["student_a"],
                     {"user_id": None, "endpoint": "https://push.invalid/x", "p256dh": "x", "auth": "y"})[0] >= 400))
    rpc("student_b", "drop_my_push_subscription", {"p_endpoint": ep})
    out.append(("another user cannot drop my subscription", len(q("student_a", "push_subscriptions?select=endpoint")) == 1))
    for fn, body in (("push_config", {}), ("push_recipients", {"p_message_id": 1}), ("push_drop_endpoint", {"p_endpoint": ep}),
                     ("push_set_vapid", {"p_public": "x", "p_private": "y"}), ("purge_old_threads", {})):
        out.append((f"users cannot call {fn}", rpc("student_a", fn, body) >= 400 and rpc("admin", fn, body) >= 400))
    out.append(("unknown push host refused",
                rpc("student_a", "save_push_subscription", {"p_endpoint": "https://evil.example/x", "p_p256dh": "x", "p_auth": "y"}) >= 400))
    rpc("student_a", "drop_my_push_subscription", {"p_endpoint": ep})
    out.append(("student drops own subscription", q("student_a", "push_subscriptions?select=endpoint") == []))
    return out


def probes_step10(url, key, acc, t, q):
    """Step 10: registered courses (set only through set_my_courses) gate absence and regrade requests."""
    out = []
    rpc = lambda who, fn, body: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t.get(who), body)  # noqa: E731
    sa, sb = acc["student_a"]["login"], acc["student_b"]["login"]
    cs = q("student_a", "courses?select=id,name&cohort=eq.Test&order=id")
    if len(cs) < 2:
        return [("dev has 2+ Test courses for step-10 probes", False)]
    (c1, n1), (c2, n2) = (cs[0]["id"], cs[0]["name"]), (cs[1]["id"], cs[1]["name"])
    out.append(("advisor cannot set courses", rpc("advisor_a", "set_my_courses", {"p_course_ids": [c1]})[0] >= 400))
    out.append(("unknown course id refused", rpc("student_a", "set_my_courses", {"p_course_ids": [c1, 99999999]})[0] >= 400))
    out.append(("empty course list refused", rpc("student_a", "set_my_courses", {"p_course_ids": []})[0] >= 400))
    out.append(("courses cannot be inserted directly",
                call(url, key, "POST", "/rest/v1/student_courses", t["student_a"], {"student_id": sb, "course_id": c2})[0] >= 400))
    c, _ = rpc("student_a", "set_my_courses", {"p_course_ids": [c1]})      # register ONLY course 1
    out.append(("student sets own courses", c in (200, 204)))
    own = q("student_a", "student_courses?select=student_id,course_id")
    out.append(("student sees only own courses", [(r["student_id"], r["course_id"]) for r in own] == [(sa, c1)]))
    out.append(("other student cannot read them", q("student_b", f"student_courses?select=course_id&student_id=eq.{sa}") == []))
    out.append(("own advisor reads them", len(q("advisor_a", f"student_courses?select=course_id&student_id=eq.{sa}")) == 1))
    out.append(("other group's advisor cannot read them", q("advisor_a", f"student_courses?select=course_id&student_id=eq.{sb}") == []))
    out.append(("absence refuses an unregistered course",
                rpc("student_a", "start_absence", {"p_items": [{"course": n2, "type": "lab", "week": 1}], "p_body": "x"})[0] >= 400))
    out.append(("regrade refuses an unregistered course", rpc("student_a", "start_regrade", {"p_courses": [n1, n2], "p_body": "x"})[0] >= 400))
    out.append(("regrade needs a comment", rpc("student_a", "start_regrade", {"p_courses": [n1], "p_body": " "})[0] >= 400))
    out.append(("advisor cannot send a regrade", rpc("advisor_a", "start_regrade", {"p_courses": [n1], "p_body": "x"})[0] >= 400))
    rpc("student_a", "set_my_courses", {"p_course_ids": [c1, c2]})        # edit later: now both
    c, tid = rpc("student_a", "start_regrade", {"p_courses": [n1, n2], "p_body": "rls_test regrade"})
    ok = c == 200 and isinstance(tid, int)
    out.append(("student sends a regrade for 2 registered courses", ok))
    if ok:
        th = q("student_a", f"threads?select=kind&id=eq.{tid}")
        out.append(("regrade is one regrade thread", th and th[0]["kind"] == "regrade"))
        out.append(("own advisor sees both regrade rows", len(q("advisor_a", f"regrade_items?select=id&thread_id=eq.{tid}")) == 2))
        out.append(("other student cannot see regrade rows", q("student_b", f"regrade_items?select=id&thread_id=eq.{tid}") == []))
        out.append(("regrade rows cannot be added directly",
                    call(url, key, "POST", "/rest/v1/regrade_items", t["student_a"], {"thread_id": tid, "course": "x"})[0] >= 400))
    rpc("student_b", "set_my_courses", {"p_course_ids": [c1]})
    c, tid_b = rpc("student_b", "start_regrade", {"p_courses": [n1], "p_body": "rls_test regrade b"})
    if c == 200 and isinstance(tid_b, int):
        out.append(("other group's advisor cannot see regrade rows", q("advisor_a2", f"regrade_items?select=id&thread_id=eq.{tid_b}") == []))
    else:
        out.append(("student_b sends a regrade", False))
    return out


def probes_step9(url, key, acc, t, q):
    """Step 9 absence request: own-year courses only; rows written only by start_absence; visible with the thread."""
    out = []
    rpc = lambda who, body: call(url, key, "POST", "/rest/v1/rpc/start_absence", t.get(who), body)  # noqa: E731
    mine = [c["name"] for c in q("student_a", "courses?select=name&cohort=eq.Test")]
    out.append(("student reads the course list", len(mine) > 0))
    out.append(("student cannot add a course",
                call(url, key, "POST", "/rest/v1/courses", t["student_a"], {"cohort": "Test", "name": "rls_x"})[0] >= 400))
    c, other = call(url, key, "POST", "/rest/v1/courses?select=id", t["admin"], {"cohort": "Other Year", "name": "rls_other"})
    oid = other[0]["id"] if c in (200, 201) and isinstance(other, list) and other else None
    out.append(("admin adds a course", oid is not None))
    try:
        c, _ = rpc("student_a", {"p_items": [{"course": "rls_other", "type": "lab", "week": 3}], "p_body": "x"})
        out.append(("student cannot report an unregistered course (other year)", c >= 400))
    finally:
        if oid:
            call(url, key, "DELETE", f"/rest/v1/courses?id=eq.{oid}", t["admin"])
    if not mine:
        return out
    cid = q("student_a", f"courses?select=id&cohort=eq.Test&name=eq.{urllib.parse.quote(mine[0])}")[0]["id"]
    for who in ("student_a", "student_b"):     # 0013: absence accepts registered courses only
        call(url, key, "POST", "/rest/v1/rpc/set_my_courses", t[who], {"p_course_ids": [cid]})
    items = [{"course": mine[0], "type": "lecture", "week": 2}, {"course": mine[0], "type": "lab", "week": 2}]
    out.append(("bad week refused", rpc("student_a", {"p_items": [{"course": mine[0], "type": "lab", "week": 16}], "p_body": "x"})[0] >= 400))
    out.append(("bad session type refused", rpc("student_a", {"p_items": [{"course": mine[0], "type": "exam", "week": 1}], "p_body": "x"})[0] >= 400))
    out.append(("empty comment refused", rpc("student_a", {"p_items": items, "p_body": "  "})[0] >= 400))
    out.append(("advisor cannot send an absence request", rpc("advisor_a", {"p_items": items, "p_body": "x"})[0] >= 400))
    c, tid = rpc("student_a", {"p_items": items, "p_body": "rls_test absence"})
    ok = c == 200 and isinstance(tid, int)
    out.append(("student sends an absence request", ok))
    if not ok:
        return out
    th = q("student_a", f"threads?select=kind&id=eq.{tid}")
    out.append(("request is one absence thread", th and th[0]["kind"] == "absence"))
    out.append(("student sees both rows", len(q("student_a", f"absence_items?select=id&thread_id=eq.{tid}")) == 2))
    out.append(("own advisor sees the rows", len(q("advisor_a", f"absence_items?select=id&thread_id=eq.{tid}")) == 2))
    out.append(("own advisor sees the comment", len(q("advisor_a", f"messages?select=id&thread_id=eq.{tid}")) == 1))
    out.append(("other student cannot see the rows", q("student_b", f"absence_items?select=id&thread_id=eq.{tid}") == []))
    out.append(("rows cannot be added directly",
                call(url, key, "POST", "/rest/v1/absence_items", t["student_a"],
                     {"thread_id": tid, "course": mine[0], "session_type": "section", "week": 5})[0] >= 400))
    call(url, key, "PATCH", f"/rest/v1/absence_items?thread_id=eq.{tid}", t["student_a"], {"week": 9})
    out.append(("rows cannot be edited",
                all(r["week"] == 2 for r in q("student_a", f"absence_items?select=week&thread_id=eq.{tid}"))))
    c, tid_b = rpc("student_b", {"p_items": [{"course": mine[0], "type": "section", "week": 4}], "p_body": "rls_test absence b"})
    ok_b = c == 200 and isinstance(tid_b, int)
    out.append(("student of another group sends a request", ok_b))
    if ok_b:      # advisor_a advises TEST-1 only; student_b is in TEST-2
        out.append(("other group's advisor cannot see the rows", q("advisor_a2", f"absence_items?select=id&thread_id=eq.{tid_b}") == []))
        out.append(("other group's advisor cannot see the thread", q("advisor_a2", f"threads?select=id&id=eq.{tid_b}") == []))
    probe_name = "rls_probe_course"
    call(url, key, "POST", "/rest/v1/courses", t["advisor_a"], {"cohort": "Test", "name": probe_name})
    out.append(("advisor cannot add a course", q("admin", f"courses?select=id&name=eq.{probe_name}") == []))
    enc = urllib.parse.quote(mine[0])
    for who in ("student_a", "advisor_a"):
        call(url, key, "PATCH", f"/rest/v1/courses?name=eq.{enc}", t[who], {"name": "renamed"})
        call(url, key, "DELETE", f"/rest/v1/courses?name=eq.{enc}", t[who])
        out.append((f"{who.split('_')[0]} cannot rename or delete a course",
                    len(q("admin", f"courses?select=id&cohort=eq.Test&name=eq.{enc}")) == 1))
    out.append(("student cannot set thread kind directly",
                call(url, key, "POST", "/rest/v1/threads", t["student_a"],
                     {"student_id": acc["student_a"]["login"], "subject": "x", "kind": "absence"})[0] >= 400))
    return out


def can_sign_in(url, key, login, password):
    code, _ = call(url, key, "POST", "/auth/v1/token?grant_type=password",
                   body={"email": f"{login.lower()}@{LOGIN_DOMAIN}", "password": password})
    return code == 200


def probes_step7(url, key, acc, t, q):
    """Step 7 admin functions: admin only; deactivation blocks sign-in; reset restores the must-choose flag."""
    out = []
    a2 = acc["student_a2"]
    rpc = lambda who, fn, body: call(url, key, "POST", f"/rest/v1/rpc/{fn}", t.get(who), body)[0]  # noqa: E731
    out.append(("advisor cannot reset passwords", rpc("advisor_a", "admin_reset_password", {"p_login": a2["login"], "p_password": "x" * 12}) >= 400))
    out.append(("student cannot deactivate students", rpc("student_a", "admin_set_student_active", {"p_student_id": a2["login"], "p_active": False}) >= 400))
    out.append(("anon cannot call admin functions", rpc(None, "admin_reset_password", {"p_login": a2["login"]}) >= 400))
    out.append(("advisor cannot move a student between groups",
                call(url, key, "PATCH", f"/rest/v1/students?id=eq.{a2['login']}", t["advisor_a"], {"group_code": "TEST-2"})[0] >= 400
                or q("admin", f"students?select=group_code&id=eq.{a2['login']}")[0]["group_code"] == "TEST-1"))
    out.append(("advisor cannot change group advisors",
                call(url, key, "POST", "/rest/v1/group_advisors", t["advisor_a"], {"group_code": "TEST-2", "staff_name": "Test Advisor A"})[0] >= 400))
    c = rpc("admin", "admin_set_student_active", {"p_student_id": a2["login"], "p_active": False})
    out.append(("admin deactivation blocks sign-in", c in (200, 204) and not can_sign_in(url, key, a2["login"], a2["password"])))
    c = rpc("admin", "admin_set_student_active", {"p_student_id": a2["login"], "p_active": True})
    out.append(("admin reactivation restores sign-in", c in (200, 204) and can_sign_in(url, key, a2["login"], a2["password"])))
    c = rpc("admin", "admin_reset_password", {"p_login": a2["login"], "p_password": None})
    nid_ok = c in (200, 204) and can_sign_in(url, key, a2["login"], "0" * 14)      # TEST fixture national ID
    rpc("admin", "admin_reset_password", {"p_login": a2["login"], "p_password": a2["password"]})   # restore the test password
    flag = q("admin", f"profiles?select=must_choose_password&student_id=eq.{a2['login']}")
    out.append(("admin reset to national ID works and re-asks the student", nid_ok and flag and flag[0]["must_choose_password"]))
    tok = sign_in(url, key, a2)                       # a session that is open BEFORE deactivation
    rpc("admin", "admin_set_student_active", {"p_student_id": a2["login"], "p_active": False})
    try:
        stale_read = rows(*call(url, key, "GET", "/rest/v1/students?select=id", tok))
        stale_post = call(url, key, "POST", "/rest/v1/threads", tok, {"student_id": a2["login"], "subject": "after deactivation"})[0]
    finally:                                          # never leave the TEST student inactive
        rpc("admin", "admin_set_student_active", {"p_student_id": a2["login"], "p_active": True})
    out.append(("deactivation cuts an already-open session", stale_read == [] and stale_post >= 400))
    out.append(("reset refuses short passwords", rpc("admin", "admin_reset_password", {"p_login": a2["login"], "p_password": "short"}) >= 400))
    return out


def probes_step6(url, key, acc, t, q):
    """Step 6: booked slots are frozen; availability and duties stay scoped to the caller."""
    out = []
    sa = acc["student_a"]["login"]
    slot = [s for s in q("advisor_a", "office_hours?select=id,capacity,starts_at&staff_name=eq.Test%20Advisor%20A") if s["capacity"] == 1]
    if slot:
        sid = slot[0]["id"]
        call(url, key, "DELETE", f"/rest/v1/bookings?slot_id=eq.{sid}", t["student_a"])
        c, _ = call(url, key, "POST", "/rest/v1/bookings", t["student_a"], {"slot_id": sid, "student_id": sa})
        c2, _ = call(url, key, "PATCH", f"/rest/v1/office_hours?id=eq.{sid}", t["advisor_a"],
                     {"starts_at": "2099-01-01T09:00:00Z", "ends_at": "2099-01-01T10:00:00Z"})
        out.append(("advisor cannot move a slot that has bookings", c in (200, 201) and c2 >= 400))
        avail = rows(*call(url, key, "POST", "/rest/v1/rpc/slot_availability", t["student_a"], {}))
        out.append(("availability shows the booking count", any(r["slot_id"] == sid and r["booked"] == 1 for r in avail)))
        call(url, key, "DELETE", f"/rest/v1/bookings?slot_id=eq.{sid}", t["student_a"])
    c, new = call(url, key, "POST", "/rest/v1/office_hours?select=id", t["advisor_a"],
                  {"staff_name": "Test Advisor A", "starts_at": "2099-02-01T08:00:00Z", "ends_at": "2099-02-01T09:00:00Z", "capacity": 2})
    if c in (200, 201):
        nid = new[0]["id"]
        for who in ("student_a", "student_a2"):
            call(url, key, "POST", "/rest/v1/bookings", t[who], {"slot_id": nid, "student_id": acc[who]["login"]})
        c3, _ = call(url, key, "PATCH", f"/rest/v1/office_hours?id=eq.{nid}", t["advisor_a"], {"capacity": 1})
        out.append(("advisor cannot lower capacity below bookings", c3 >= 400))
        call(url, key, "DELETE", f"/rest/v1/office_hours?id=eq.{nid}", t["advisor_a"])
    b_avail = rows(*call(url, key, "POST", "/rest/v1/rpc/slot_availability", t["student_b"], {}))
    a_ids = {s["id"] for s in q("admin", "office_hours?select=id&staff_name=like.Test%20Advisor%20A*")}
    out.append(("availability hides other groups' slots", not any(r["slot_id"] in a_ids for r in b_avail)))
    out.append(("anon cannot read availability", rows(*call(url, key, "POST", "/rest/v1/rpc/slot_availability", None, {})) == []))
    labs = q("advisor_a", "duty_labs?select=staff_name")
    out.append(("advisor sees only own lab duties", labs and all(r["staff_name"] == "Test Advisor A" for r in labs)))
    out.append(("co-advisor sees none of advisor A's duties",
                q("advisor_a2", "duty_labs?select=id&staff_name=eq.Test%20Advisor%20A") == []))
    return out


def probes_verifier_round2(url, key, acc, t):
    """Second verifier REJECT: forged columns on INSERT must be refused."""
    sa = acc["student_a"]["login"]
    post = lambda who, table, body: call(url, key, "POST", f"/rest/v1/{table}", t[who], body)[0]  # noqa: E731
    return [
        ("insert cannot forge thread status/dates",
         post("student_a", "threads", {"student_id": sa, "subject": "x", "status": "closed", "created_at": "2000-01-01T00:00:00Z"}) >= 400),
        ("insert cannot forge thread answered/updated_at",
         post("student_a", "threads", {"student_id": sa, "subject": "x", "status": "answered", "updated_at": "2099-01-01T00:00:00Z"}) >= 400),
        ("insert cannot backdate a message",
         post("student_a", "messages", {"thread_id": 1, "body": "x", "created_at": "2000-01-01T00:00:00Z"}) >= 400),
        ("insert cannot backdate an announcement",
         post("advisor_a", "announcements", {"group_code": "TEST-1", "title": "x", "body": "x", "created_at": "2000-01-01T00:00:00Z"}) >= 400),
    ]


def probes_verifier_round1(url, key, acc, t, q, th_id):
    """Probes added after the step-3 verifier REJECT (2026-11-11). Clean up what they create."""
    out = []
    sa, sa2 = acc["student_a"]["login"], acc["student_a2"]["login"]
    if th_id:
        code, _ = call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{th_id}", t["student_a"],
                       {"created_at": "2000-01-01T00:00:00Z"})
        out.append(("student cannot rewrite thread timestamps", code >= 400))
        code, _ = call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{th_id}", t["student_a"], {"subject": "changed"})
        out.append(("student cannot rewrite thread subject", code >= 400))
        code, _ = call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{th_id}", t["advisor_a"], {"student_id": sa2})
        out.append(("advisor cannot move a thread to another advisee", code >= 400))
        code, _ = call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{th_id}", t["advisor_a"], {"status": "closed"})
        out.append(("advisor closes a thread", code in (200, 204)))
        code, _ = call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{th_id}", t["student_a"], {"status": "open"})
        st = q("student_a", f"threads?select=status&id=eq.{th_id}")[0]["status"]
        out.append(("student cannot reopen a closed thread", st == "closed"))
        code, _ = call(url, key, "POST", "/rest/v1/messages", t["student_a"], {"thread_id": th_id, "body": "again"})
        out.append(("no posting in a closed thread", code >= 400))
        msgs = q("student_a", f"messages?select=id&thread_id=eq.{th_id}")
        if msgs:
            mid = msgs[0]["id"]
            call(url, key, "PATCH", f"/rest/v1/messages?id=eq.{mid}", t["advisor_a"], {"body": "edited"})
            call(url, key, "DELETE", f"/rest/v1/messages?id=eq.{mid}", t["student_a"])
            after = q("admin", f"messages?select=body&id=eq.{mid}")
            out.append(("messages cannot be edited or deleted", len(after) == 1 and after[0]["body"] != "edited"))
    code, th2 = call(url, key, "POST", "/rest/v1/threads?select=id", t["student_a"], {"student_id": sa, "subject": "close me"})
    if code in (200, 201):
        tid = th2[0]["id"]
        call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}", t["student_a"], {"status": "closed"})
        out.append(("student cannot close a thread (0016: advisors only)", q("student_a", f"threads?select=status&id=eq.{tid}")[0]["status"] != "closed"))
        # 0016 unread tracking: mark_thread_read only on a thread the caller can see; reads are private
        rpc = lambda who, tid_: call(url, key, "POST", "/rest/v1/rpc/mark_thread_read", t.get(who), {"p_thread_id": tid_})[0]  # noqa: E731
        out.append(("student marks own thread read", rpc("student_a", tid) in (200, 204)))
        out.append(("other student cannot mark it read", rpc("student_b", tid) >= 400))
        out.append(("own advisor marks it read", rpc("advisor_a", tid) in (200, 204)))
        out.append(("reads are private to each user", len(q("student_a", f"thread_reads?select=user_id&thread_id=eq.{tid}")) == 1))
        out.append(("reads cannot be written directly",
                    call(url, key, "POST", "/rest/v1/thread_reads", t["student_b"], {"thread_id": tid})[0] >= 400))
        call(url, key, "POST", "/rest/v1/messages", t["student_a"], {"thread_id": tid, "body": "hi"})
        ls = q("student_a", f"threads?select=last_sender&id=eq.{tid}")
        out.append(("last_sender follows the newest message", bool(ls) and ls[0]["last_sender"] is not None))
        out.append(("last_sender cannot be set by users",
                    call(url, key, "PATCH", f"/rest/v1/threads?id=eq.{tid}", t["advisor_a"], {"last_sender": None})[0] >= 400
                    or q("student_a", f"threads?select=last_sender&id=eq.{tid}")[0]["last_sender"] is not None))
    # notes: co-advisor cannot edit or delete another advisor's note
    code, n = call(url, key, "POST", "/rest/v1/student_notes?select=id", t["advisor_a"], {"student_id": sa, "body": "note A"})
    if code in (200, 201):
        nid = n[0]["id"]
        call(url, key, "PATCH", f"/rest/v1/student_notes?id=eq.{nid}", t["advisor_a2"], {"body": "hijacked"})
        call(url, key, "DELETE", f"/rest/v1/student_notes?id=eq.{nid}", t["advisor_a2"])
        still = q("advisor_a", f"student_notes?select=body&id=eq.{nid}")
        out.append(("co-advisor reads but cannot edit/delete another's note",
                    still == [{"body": "note A"}] and len(q("advisor_a2", f"student_notes?select=id&id=eq.{nid}")) == 1))
        call(url, key, "DELETE", f"/rest/v1/student_notes?id=eq.{nid}", t["advisor_a"])
        out.append(("author deletes own note", q("advisor_a", f"student_notes?select=id&id=eq.{nid}") == []))
    else:
        out.append(("advisor writes a note", False))
    # office hours and bookings
    slots_a = q("student_a", "office_hours?select=id,staff_name,capacity")
    mine = [s for s in slots_a if s["staff_name"] == "Test Advisor A" and s["capacity"] == 1]
    out.append(("student sees only own advisors' slots", slots_a and all(s["staff_name"].startswith("Test Advisor A") for s in slots_a)))
    if mine:
        sid = mine[0]["id"]
        for who in ("student_a", "student_a2"):
            call(url, key, "DELETE", f"/rest/v1/bookings?slot_id=eq.{sid}", t[who])
        c1, _ = call(url, key, "POST", "/rest/v1/bookings", t["student_a"], {"slot_id": sid, "student_id": sa})
        c2, _ = call(url, key, "POST", "/rest/v1/bookings", t["student_a2"], {"slot_id": sid, "student_id": sa2})
        out.append(("booking within capacity succeeds", c1 in (200, 201)))
        out.append(("booking a full slot fails", c2 >= 400))
        out.append(("slot owner sees the booking", len(q("advisor_a", f"bookings?select=id&slot_id=eq.{sid}")) == 1))
        call(url, key, "DELETE", f"/rest/v1/bookings?slot_id=eq.{sid}", t["student_a"])
    b_slots = q("admin", "office_hours?select=id&staff_name=eq.Test%20Advisor%20B")
    if b_slots:
        c, _ = call(url, key, "POST", "/rest/v1/bookings", t["student_a"], {"slot_id": b_slots[0]["id"], "student_id": sa})
        out.append(("student cannot book another group's advisor", c >= 400))
    emb = q("advisor_a", "students?select=id,student_private(national_id)")
    out.append(("embedded student_private is null for advisors", emb and all(r["student_private"] is None for r in emb)))
    c, _ = call(url, key, "POST", "/rest/v1/rpc/finish_first_login", None, {})
    out.append(("anon cannot call finish_first_login", c >= 400))
    return out


def main():
    url, key = env()
    acc = json.load(open(os.path.join(ROOT, "private", "test_accounts.json"), encoding="utf-8"))
    missing = [r for r, a in acc.items() if not can_sign_in(url, key, a["login"], a["password"])]
    if missing:   # TEST fixtures were removed from the live project at launch (2026-11-12)
        print(f"rls_test: BLOCKED - test accounts cannot sign in: {', '.join(missing)}.\n"
              "  Point web/.env.local at a separate free dev project that has the fixtures (private/test_fixture*.sql);\n"
              "  never re-create test accounts in the live project.")
        return 2
    res = probes(url, key, acc)
    for name, ok in res:
        print(f"{'PASS' if ok else 'FAIL'}  {name}")
    bad = sum(not ok for _, ok in res)
    print(f"rls_test: {len(res) - bad}/{len(res)} pass")
    return 1 if bad else 0


def selftest():
    assert rows(200, [{"id": 1}]) == [{"id": 1}] and rows(401, "x") == [] and rows(200, {"a": 1}) == []
    print("rls_test selftest ok (live probes need web/.env.local and private/test_accounts.json)")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(selftest() if sys.argv[1:] == ["--selftest"] else main())
