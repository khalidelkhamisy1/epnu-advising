import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Coord { course: string; staff_name: string }

// Admin edits who coordinates each course. Lab/section assignment was removed from the site (owner, 2026-11-13);
// duty_labs stays in the database but is not shown.
export default function AdminDuties() {
  const { t } = useI18n();
  const [coord, setCoord] = useState<Coord[]>([]);
  const [staff, setStaff] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function load() {
    const [c, s] = await Promise.all([
      supabase.from("duty_coordination").select("*").order("course"),
      supabase.from("staff").select("name").order("name"),
    ]);
    if (c.error || s.error) return setMsg({ ok: false, text: t("error") });
    setCoord((c.data as Coord[]) ?? []);
    setStaff(((s.data as { name: string }[]) ?? []).map((x) => x.name));
  }
  useEffect(() => { load(); }, []);

  async function setCoordinator(course: string, name: string) {
    const { error } = await supabase.from("duty_coordination").update({ staff_name: name }).eq("course", course);
    setMsg(error ? { ok: false, text: t("error") } : { ok: true, text: t("saved") });
    load();
  }

  return (
    <div className="grid">
      <section className="card">
        <h3>{t("coordination")}</h3>
        {msg && <div className={msg.ok ? "ok" : "error"} role="alert">{msg.text}</div>}
        <table className="table"><thead><tr><th>{t("course")}</th><th>{t("coordinator")}</th></tr></thead>
          <tbody>{coord.map((c) => (
            <tr key={c.course}><td dir="ltr">{c.course}</td><td>
              <select aria-label={`${t("coordinator")} ${c.course}`} value={c.staff_name} onChange={(e) => setCoordinator(c.course, e.target.value)}>
                {staff.map((s) => <option key={s}>{s}</option>)}
              </select></td></tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}
