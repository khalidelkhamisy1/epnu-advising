import { FormEvent, useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Course { id: number; cohort: string; name: string }
const COHORTS = ["First Year", "Second Year", "Third Year", "Fourth Year"];

/** Admin: course list per year, used by the student absence form (0012). */
export default function AdminCourses() {
  const { t } = useI18n();
  const [list, setList] = useState<Course[]>([]);
  const [cohort, setCohort] = useState(COHORTS[0]);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const { data, error } = await supabase.from("courses").select("id, cohort, name").order("cohort").order("name");
    if (error) setErr(t("error"));
    else setList((data as Course[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setErr("");
    const { error } = await supabase.from("courses").insert({ cohort, name: name.trim() });
    if (error) setErr(t("error"));
    else setName("");
    await load();
  }

  async function remove(c: Course) {
    if (!window.confirm(t("confirmDeleteCourse"))) return;
    const { error } = await supabase.from("courses").delete().eq("id", c.id);
    if (error) setErr(t("error"));
    await load();
  }

  const shown = list.filter((c) => c.cohort === cohort);
  return (
    <section className="card wide stack">
      <h3>{t("adminCourses")}</h3>
      <form onSubmit={add} className="row">
        <select value={cohort} onChange={(e) => setCohort(e.target.value)} aria-label={t("cohort")}>
          {COHORTS.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder={t("courseName")} aria-label={t("courseName")} />
        <button className="btn primary small">{t("add")}</button>
      </form>
      {err && <div className="error" role="alert">{err}</div>}
      <ul className="list">
        {shown.map((c) => (
          <li key={c.id} className="row between">
            <span>{c.name}</span>
            <button className="btn ghost small" onClick={() => remove(c)}>{t("removeRow")}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
