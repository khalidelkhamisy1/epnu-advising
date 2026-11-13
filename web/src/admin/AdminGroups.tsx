import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Group { code: string; cohort: string; number: number; expected_count: number }
interface GA { group_code: string; staff_name: string }
interface Staff { name: string; title: string; is_advisor: boolean }

export default function AdminGroups() {
  const { t } = useI18n();
  const [groups, setGroups] = useState<Group[]>([]);
  const [ga, setGa] = useState<GA[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [pick, setPick] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");

  async function load() {
    const [g, a, s] = await Promise.all([
      supabase.from("groups").select("*").order("code"),
      supabase.from("group_advisors").select("*"),
      supabase.from("staff").select("*").order("name"),
    ]);
    if (g.error || a.error || s.error) return setErr(t("error"));
    setGroups((g.data as Group[]) ?? []);
    setGa((a.data as GA[]) ?? []);
    setStaff((s.data as Staff[]) ?? []);
    const c: Record<string, number> = {};
    await Promise.all(((g.data as Group[]) ?? []).map(async (x) => {
      const { count } = await supabase.from("students").select("id", { count: "exact", head: true }).eq("group_code", x.code).eq("active", true);
      c[x.code] = count ?? 0;
    }));
    setCounts(c);
  }
  useEffect(() => { load(); }, []);

  async function add(code: string) {
    const name = pick[code];
    if (!name) return;
    const { error } = await supabase.from("group_advisors").insert({ group_code: code, staff_name: name });
    if (error) setErr(t("error"));
    load();
  }

  async function remove(code: string, name: string) {
    const last = ga.filter((x) => x.group_code === code).length <= 1;
    if (!window.confirm(last ? t("lastAdvisor") : `${t("remove")} ${name} — ${code}?`)) return;
    const { error } = await supabase.from("group_advisors").delete().eq("group_code", code).eq("staff_name", name);
    if (error) setErr(t("error"));
    load();
  }

  return (
    <div className="card wide">
      <h3>{t("adminGroups")}</h3>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{t("group")}</th><th>{t("cohort")}</th><th>{t("studentsCount")}</th><th>{t("advisor")}</th><th>{t("addAdvisor")}</th></tr></thead>
          <tbody>
            {groups.map((g) => {
              const mine = ga.filter((x) => x.group_code === g.code);
              return (
                <tr key={g.code}>
                  <td dir="ltr">{g.code}</td>
                  <td dir="ltr">{g.cohort}</td>
                  <td>{counts[g.code] ?? "…"} / {g.expected_count}</td>
                  <td>{mine.map((m) => (
                    <div key={m.staff_name} className="row">
                      <span dir="ltr">{m.staff_name}</span>
                      <button className="btn ghost small" onClick={() => remove(g.code, m.staff_name)}>{t("remove")}</button>
                    </div>
                  ))}</td>
                  <td>
                    <div className="row">
                      <select aria-label={t("addAdvisor")} value={pick[g.code] ?? ""} onChange={(e) => setPick({ ...pick, [g.code]: e.target.value })}>
                        <option value="">—</option>
                        {staff.filter((s) => !mine.some((m) => m.staff_name === s.name)).map((s) => <option key={s.name}>{s.name}</option>)}
                      </select>
                      <button className="btn ghost small" disabled={!pick[g.code]} onClick={() => add(g.code)}>{t("addAdvisor")}</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
