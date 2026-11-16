"""Create the dean's read-only login (step 18, 0037). Run on the owner's computer only.
The secret key is read from SUPABASE_SECRET_KEY or typed at a hidden prompt; the password is generated here.
  Live:  python harness/add_dean.py --login dean.<name>          -> password only in private/advisor_passwords.xlsx
  Dev:   python harness/add_dean.py --login test.dean --dev      -> account in private/test_accounts.json as "dean"
The login is plain ASCII (letters, digits, dot); the dean's name is not stored in the database. Nothing secret is printed.
"""
import argparse, getpass, json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from import_supabase import Api, env_url, new_password, ROOT  # noqa: E402


def dev_url():
    for line in open(os.path.join(ROOT, "private", "dev.env"), encoding="utf-8"):
        if line.startswith("VITE_SUPABASE_URL="):
            return line.split("=", 1)[1].strip().strip('"')
    raise SystemExit("VITE_SUPABASE_URL missing in private/dev.env")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--login", required=True, help="ASCII login, e.g. dean.ahmed")
    ap.add_argument("--dev", action="store_true", help="create the test dean on the dev project instead of live")
    a = ap.parse_args()
    login = a.login.strip().lower()
    if not re.fullmatch(r"[a-z][a-z0-9.]{2,30}", login):
        raise SystemExit("login: 3-31 ASCII letters, digits or dots, starting with a letter")
    where = "dev" if a.dev else "live"
    key = os.environ.get("SUPABASE_SECRET_KEY") or getpass.getpass(f"Supabase secret key ({where}, hidden): ")
    api = Api(dev_url() if a.dev else env_url(), key)

    code, prof = api.call("GET", "/rest/v1/profiles?select=user_id&role=eq.dean")
    if code < 300 and prof and not a.dev:
        raise SystemExit("a dean login already exists on live; nothing done (reset its password from Supabase instead)")

    pw = new_password(12)
    uid = api.create_user(login, pw)
    api.upsert("profiles", [{"user_id": uid, "role": "dean", "must_choose_password": not a.dev}])

    if a.dev:
        p = os.path.join(ROOT, "private", "test_accounts.json")
        acc = json.load(open(p, encoding="utf-8"))
        acc["dean"] = {"login": login, "password": pw}
        json.dump(acc, open(p, "w", encoding="utf-8"), indent=2)
        print(f"Done: dev test dean '{login}' created and saved as \"dean\" in private/test_accounts.json.")
        return
    import openpyxl
    p = os.path.join(ROOT, "private", "advisor_passwords.xlsx")
    wb = openpyxl.load_workbook(p)
    ws = wb.active
    ws.append(["Dean (read-only)", login, pw])
    wb.save(p)
    print(f"Done: dean login '{login}' created on live; the password is in private/advisor_passwords.xlsx only. "
          "He chooses his own password at first sign-in.")


if __name__ == "__main__":
    main()
