import { useEffect, useState } from "react";
import Icon from "../components/Icon";
import { useI18n } from "../i18n";
import { clearGroupCache, supabase } from "../supabase";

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
    clearGroupCache();
    if (error) setErr(t("error"));
    load();
  }

  async function remove(code: string, name: string) {
    const last = ga.filter((x) => x.group_code === code).length <= 1;
    if (!window.confirm(last ? t("lastAdvisor") : `${t("remove")} ${name} — ${code}?`)) return;
    const { error } = await supabase.from("group_advisors").delete().eq("group_code", code).eq("staff_name", name);
    clearGroupCache();
    if (error) setErr(t("error"));
    load();
  }

  return (
    <div className="card wide">
      <h3>{t("adminGroups")}</h3>
      {err && <div className="error" role="alert">{err}</div>}
      <ul className="group-cards">
        {groups.map((g) => {
          const mine = ga.filter((x) => x.group_code === g.code);
          return (
            <li key={g.code} className="group-card">
              <div className="group-card-head">
                <b dir="ltr">{g.code}</b>
                <span className="muted"><span dir="ltr">{g.cohort}</span> · {t("studentsCount")} <span className="num" dir="ltr">{counts[g.code] ?? "…"} / {g.expected_count}</span></span>
              </div>
              <span className="field-label">{t("advisor")}</span>
              {mine.length === 0 ? <p className="hint">—</p> : (
                <ul className="advisor-chips">
                  {mine.map((m) => (
                    <li key={m.staff_name} className="advisor-chip"><span dir="ltr">{m.staff_name}</span>
                      <button className="icon-btn" aria-label={`${t("remove")} ${m.staff_name}`} onClick={() => remove(g.code, m.staff_name)}><Icon name="x" size={16} /></button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="add-advisor">
                <select aria-label={`${t("addAdvisor")} ${g.code}`} value={pick[g.code] ?? ""} onChange={(e) => setPick({ ...pick, [g.code]: e.target.value })}>
                  <option value="">{t("addAdvisor")}…</option>
                  {staff.filter((s) => !mine.some((m) => m.staff_name === s.name)).map((s) => <option key={s.name}>{s.name}</option>)}
                </select>
                <button className="btn small" disabled={!pick[g.code]} onClick={() => add(g.code)}><Icon name="plus" size={16} />{t("add")}</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
