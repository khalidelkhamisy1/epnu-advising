import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Coord { course: string; staff_name: string }
interface Lab { id: number; staff_name: string | null; cohort: string; day: string; time_slot: string; lab: string | null; course: string; section: string; week: string | null }

// Admin edits the two duty facts that change most: who coordinates a course, and who runs a lab session.
export default function AdminDuties() {
  const { t } = useI18n();
  const [coord, setCoord] = useState<Coord[]>([]);
  const [labs, setLabs] = useState<Lab[]>([]);
  const [staff, setStaff] = useState<string[]>([]);
  const [onlyNone, setOnlyNone] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function load() {
    const [c, l, s] = await Promise.all([
      supabase.from("duty_coordination").select("*").order("course"),
      supabase.from("duty_labs").select("*").order("cohort").order("day").order("time_slot").limit(1000),
      supabase.from("staff").select("name").order("name"),
    ]);
    if (c.error || l.error || s.error) return setMsg({ ok: false, text: t("error") });
    setCoord((c.data as Coord[]) ?? []);
    setLabs((l.data as Lab[]) ?? []);
    setStaff(((s.data as { name: string }[]) ?? []).map((x) => x.name));
  }
  useEffect(() => { load(); }, []);

  async function setCoordinator(course: string, name: string) {
    const { error } = await supabase.from("duty_coordination").update({ staff_name: name }).eq("course", course);
    setMsg(error ? { ok: false, text: t("error") } : { ok: true, text: t("saved") });
    load();
  }

  async function setLabTa(id: number, name: string) {
    const { error } = await supabase.from("duty_labs").update({ staff_name: name || null }).eq("id", id);
    setMsg(error ? { ok: false, text: t("error") } : { ok: true, text: t("saved") });
    load();
  }

  const shown = onlyNone ? labs.filter((l) => !l.staff_name) : labs;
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
      <section className="card">
        <div className="row between">
          <h3>{t("labs")}</h3>
          <label className="row"><input type="checkbox" checked={onlyNone} onChange={(e) => setOnlyNone(e.target.checked)} style={{ width: "auto" }} />{t("onlyUnassigned")}</label>
        </div>
        <div className="table-wrap">
          <table className="table"><thead><tr><th>{t("course")}</th><th>{t("day")}</th><th>{t("section")}</th><th>{t("ta")}</th></tr></thead>
            <tbody>{shown.map((l) => (
              <tr key={l.id}>
                <td dir="ltr">{l.course}<div className="muted">{l.cohort}</div></td>
                <td dir="ltr">{l.day}<div className="muted">{l.time_slot}</div></td>
                <td dir="ltr">{l.section}</td>
                <td><select aria-label={`${t("ta")} ${l.course} ${l.section}`} value={l.staff_name ?? ""} onChange={(e) => setLabTa(l.id, e.target.value)}>
                  <option value="">{t("unassigned")}</option>
                  {staff.map((s) => <option key={s}>{s}</option>)}
                </select></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
