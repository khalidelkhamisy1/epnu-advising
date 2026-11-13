"""Stress test on the DEV project only (private/dev.env). Read-only page loads, ramped concurrency.
A 'virtual user' repeats a real page load: student home (profile, own student row, threads, announcements,
office hours, slot availability) or advisor group page (profile, staff, group students, announcements, threads)."""
import json, os, sys, time, threading, statistics, urllib.request, urllib.error
ROOT = r"D:\AI\Academic Advising"
sys.path.insert(0, os.path.join(ROOT, "harness"))
from rls_test import env, LOGIN_DOMAIN

url, key = env()
assert "gqaydqzlemngsnamorup" in url, "dev project only"
acc = json.load(open(os.path.join(ROOT, "private", "test_accounts.json"), encoding="utf-8"))

import http.client, urllib.parse
_host = urllib.parse.urlparse(url).netloc
_local = threading.local()
ERR = {}
def req(method, path, token=None, body=None):
    for attempt in (1, 2):
        c = getattr(_local, "c", None)
        if c is None:
            c = _local.c = http.client.HTTPSConnection(_host, timeout=30)
        h = {"apikey": key, "Content-Type": "application/json"}
        if token: h["Authorization"] = "Bearer " + token
        t0 = time.perf_counter()
        try:
            c.request(method, path, body=None if body is None else json.dumps(body), headers=h)
            r = c.getresponse(); r.read()
            return r.status, time.perf_counter() - t0
        except Exception as e:
            _local.c = None
            if attempt == 2:
                ERR[type(e).__name__] = ERR.get(type(e).__name__, 0) + 1
                return 0, time.perf_counter() - t0

tok = {}
for k in ("student_a", "student_b", "student_a2", "advisor_a"):
    c, _ = 0, 0
    r = urllib.request.Request(url + "/auth/v1/token?grant_type=password", method="POST",
        data=json.dumps({"email": f"{acc[k]['login'].lower()}@{LOGIN_DOMAIN}", "password": acc[k]["password"]}).encode())
    r.add_header("apikey", key); r.add_header("Content-Type", "application/json")
    tok[k] = json.load(urllib.request.urlopen(r))["access_token"]

STUDENT = [("GET", "/rest/v1/profiles?select=role,student_id,staff_name,must_choose_password,lang"),
           ("GET", "/rest/v1/students?select=id,name,group_code"),
           ("GET", "/rest/v1/threads?select=id,subject,status,updated_at&order=updated_at.desc"),
           ("GET", "/rest/v1/announcements?select=id,title,body,created_at&order=created_at.desc&limit=20"),
           ("GET", "/rest/v1/office_hours?select=*&order=starts_at"),
           ("POST", "/rest/v1/rpc/slot_availability")]
ADVISOR = [("GET", "/rest/v1/profiles?select=role,staff_name"),
           ("GET", "/rest/v1/group_advisors?select=group_code&staff_name=eq.Test%20Advisor%20A"),
           ("GET", "/rest/v1/students?select=id,name,email,group_code,active&group_code=in.(TEST-1)&order=id"),
           ("GET", "/rest/v1/announcements?select=*&group_code=in.(TEST-1)&limit=20"),
           ("GET", "/rest/v1/threads?select=id,subject,status,updated_at,students!inner(group_code)&order=updated_at.desc&limit=50")]

def stage(users, seconds):
    lat, codes, pages = [], {}, [0]
    lock = threading.Lock(); stop = time.time() + seconds
    def vu(i):
        t = tok["advisor_a"] if i % 10 == 0 else tok[("student_a", "student_b", "student_a2")[i % 3]]
        plan = ADVISOR if i % 10 == 0 else STUDENT
        while time.time() < stop:
            for m, p in plan:
                c, d = req(m, p, t, {} if m == "POST" else None)
                with lock:
                    lat.append(d); codes[c] = codes.get(c, 0) + 1
            with lock: pages[0] += 1
    ths = [threading.Thread(target=vu, args=(i,)) for i in range(users)]
    t0 = time.time(); [t.start() for t in ths]; [t.join() for t in ths]; el = time.time() - t0
    lat.sort(); n = len(lat)
    ok = sum(v for k, v in codes.items() if 200 <= k < 300)
    print(f"{users:4d} concurrent | {n/el:6.0f} req/s | {pages[0]/el:5.1f} pages/s | "
          f"p50 {lat[n//2]*1000:5.0f} ms | p95 {lat[int(n*.95)]*1000:5.0f} ms | max {lat[-1]*1000:5.0f} ms | "
          f"ok {ok/n*100:5.1f}% | codes {dict(sorted(codes.items()))}", flush=True)

for u in [int(x) for x in sys.argv[1:]] or [10, 50, 100, 200, 400]:
    stage(u, 20)
print('client errors:', ERR)
