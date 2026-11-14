"""Add one advisor login on LIVE and update private/advisor_passwords.xlsx (owner, 2026-11-14).
The secret key is read from SUPABASE_SECRET_KEY or typed at a hidden prompt; the password is generated here and goes
only into the sheet. Nothing secret is printed. Also drops sheet rows for staff who left (--drop "Name").
Usage:  python harness/add_advisor.py "Abdelrahman El Bahrawy" --drop "Awatef Sabry"
"""
import argparse, getpass, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from import_supabase import Api, advisor_login, env_url, new_password, ROOT  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("name")
    ap.add_argument("--drop", action="append", default=[])
    a = ap.parse_args()
    key = os.environ.get("SUPABASE_SECRET_KEY") or getpass.getpass("Supabase secret key (live, hidden): ")
    api = Api(env_url(), key)

    code, staff = api.call("GET", f"/rest/v1/staff?select=name,is_advisor&name=eq.{a.name.replace(' ', '%20')}")
    if code >= 300 or not staff:
        raise SystemExit(f"{a.name}: not in the staff list on live")
    code, prof = api.call("GET", f"/rest/v1/profiles?select=user_id&staff_name=eq.{a.name.replace(' ', '%20')}")
    if code < 300 and prof:
        raise SystemExit(f"{a.name} already has a login; nothing done")

    login, pw = advisor_login(a.name), new_password()
    uid = api.create_user(login, pw)
    api.upsert("profiles", [{"user_id": uid, "role": "advisor", "staff_name": a.name, "must_choose_password": True}])

    import openpyxl
    p = os.path.join(ROOT, "private", "advisor_passwords.xlsx")
    wb = openpyxl.load_workbook(p)
    ws = wb.active
    for r in range(ws.max_row, 1, -1):
        if (ws.cell(r, 1).value or "").replace(" (ADMIN)", "") in set(a.drop):
            ws.delete_rows(r)
    ws.append([a.name, login, pw])
    wb.save(p)
    print(f"Done: login '{login}' created for {a.name}; sheet updated ({ws.max_row - 1} rows). Password is in the sheet only.")


if __name__ == "__main__":
    main()
