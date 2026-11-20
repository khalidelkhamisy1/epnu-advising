"""Step-done check: the one command that decides whether a step may be called done.

  1. gate.py on the changed files (0 findings)
  2. evals.py: every known failure still caught (PRINCIPLES 14)
  3. web files changed and web/package.json exists -> `npm run build` passes, then the gate scans web/dist for secrets/PII
  4. migrations changed and harness/rls_test.py exists -> rls_test.py passes
  5. LESSONS.md has a `lesson |` log line dated today (PRINCIPLES 15; `lesson | <date> | step N | none` is valid)
Then the verifier (VERIFIER.md) must answer ACCEPT - that part is a separate pass, not this script.
Usage: python harness/step_done.py FILE [FILE ...]   |   python harness/step_done.py --selftest
"""
import datetime, glob, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import evals, gate  # noqa: E402


def lesson_logged(text, today):
    return bool(re.search(rf"^lesson \| {today} \|", text, re.M))


def sh(cmd, cwd):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       shell=isinstance(cmd, str))
    return r.returncode, (r.stdout + r.stderr)[-3000:]


def main(files):
    rels = [gate.rel(f) for f in files]
    fails = []
    findings = gate.run(files)
    print(f"[1] gate: {'PASS' if not findings else f'{len(findings)} finding(s)'}")
    for f in findings:
        print("    " + f)
    fails += ["gate"] if findings else []

    code = evals.main(quiet=True)
    print(f"[2] evals: {'PASS' if code == 0 else 'FAIL'}")
    fails += ["evals"] if code else []

    if any(r.startswith("web/") for r in rels) and os.path.exists(os.path.join(ROOT, "web", "package.json")):
        code, out = sh("npm run build", os.path.join(ROOT, "web"))
        print(f"[3] build: {'PASS' if code == 0 else 'FAIL'}" + ("" if code == 0 else "\n" + out))
        dist = [p for p in glob.glob(os.path.join(ROOT, "web", "dist", "**", "*.js"), recursive=True)]
        leak = [f for f in gate.run(dist) if "secrets:" in f or "pii_pattern:" in f]
        print(f"    bundle scan: {'PASS' if not leak else leak[:5]}")
        fails += (["build"] if code else []) + (["bundle"] if leak else [])
    else:
        print("[3] build: skipped (no web changes)")

    rls = os.path.join(HERE, "rls_test.py")
    if any(r.startswith("supabase/") for r in rels) and os.path.exists(rls):
        code, out = sh([sys.executable, rls], ROOT)
        print(f"[4] rls_test: {'PASS' if code == 0 else 'FAIL'}\n{out}")
        fails += ["rls"] if code else []
    else:
        print("[4] rls_test: skipped (no migration changes or no test yet)")

    today = datetime.date.today().isoformat()
    ok = lesson_logged(open(os.path.join(ROOT, "LESSONS.md"), encoding="utf-8").read(), today)
    print(f"[5] lesson line for {today}: {'PASS' if ok else 'MISSING (add `lesson | <date> | step N | <lesson or none>`)'}")
    fails += [] if ok else ["lesson"]

    if any(r.startswith(("web/", "supabase/")) for r in rels):   # speed-kit: advisory, never fails the step
        try:
            import speed_check
            mine = [f for f in speed_check.run(ROOT) if f.split(":")[0] in rels]
            print(f"[6] speed (advisory): {len(mine)} finding(s) in changed files" + "".join("\n    " + f for f in mine))
        except Exception as e:
            print(f"[6] speed (advisory): skipped {e!r}")

    print("STEP-DONE: " + ("PASS - now run the verifier (VERIFIER.md)" if not fails else "FAIL: " + ", ".join(fails)))
    return 1 if fails else 0


def selftest():
    assert lesson_logged("x\nlesson | 2026-01-02 | step 1 | none\n", "2026-01-02")
    assert not lesson_logged("lesson | 2026-01-01 | step 1 | none\n", "2026-01-02")
    assert not lesson_logged("a lesson | 2026-01-02 | x", "2026-01-02")
    print("step_done selftest ok")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    a = sys.argv[1:]
    sys.exit(selftest() if a == ["--selftest"] else main(a) if a else (print(__doc__) or 2))
