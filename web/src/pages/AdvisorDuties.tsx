import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Summary { teaching_hours: number | null; tutorial_hours: number | null; lab_hours: number | null; attendance_hours: number | null; special: string[] }
interface Tut { id: number; course: string; day: string; hours: number }
interface Lab { id: number; cohort: string; day: string; time_slot: string; lab: string | null; course: string; section: string; student_range: string | null; week: string | null }
interface Att { id: number; day: string; lectures: string[]; hours: number }

const DAY_ORDER = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const DAY_AR: Record<string, string> = { Saturday: "السبت", Sunday: "الأحد", Monday: "الاثنين", Tuesday: "الثلاثاء", Wednesday: "الأربعاء", Thursday: "الخميس" };

// RLS returns only the signed-in staff member's own duty rows (data/clean/duties.json, built from the faculty PDFs).
export default function AdvisorDuties() {
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const [sum, setSum] = useState<Summary | null>(null);
  const [coord, setCoord] = useState<string[]>([]);
  const [tuts, setTuts] = useState<Tut[]>([]);
  const [labs, setLabs] = useState<Lab[]>([]);
  const [att, setAtt] = useState<Att[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const me = profile?.staff_name ?? "";
  const day = (d: string) => (lang === "ar" ? DAY_AR[d] ?? d : d);
  const byDay = <T extends { day: string }>(a: T, b: T) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day);

  async function load() {
    const [s, c, tu, l, a] = await Promise.all([
      supabase.from("duty_summary").select("*").eq("staff_name", me).maybeSingle(),
      supabase.from("duty_coordination").select("course").eq("staff_name", me).order("course"),
      supabase.from("duty_tutorials").select("*").eq("staff_name", me),
      supabase.from("duty_labs").select("*").eq("staff_name", me),
      supabase.from("duty_attendance").select("*").eq("staff_name", me),
    ]);
    if ([s, c, tu, l, a].some((r) => r.error)) return setState("error");
    setSum(s.data as Summary | null);
    setCoord(((c.data as { course: string }[]) ?? []).map((x) => x.course));
    setTuts(((tu.data as Tut[]) ?? []).sort(byDay));
    setLabs(((l.data as Lab[]) ?? []).sort((x, y) => byDay(x, y) || x.time_slot.localeCompare(y.time_slot) || x.section.localeCompare(y.section)));
    setAtt(((a.data as Att[]) ?? []).sort(byDay));
    setState("ok");
  }
  useEffect(() => {
    if (me) load();
    else setState("ok");                 // no staff record (e.g. admin): show the empty state, not endless loading
  }, [me]);

  if (state === "loading") return <div className="card">{t("loading")}</div>;
  if (state === "error") return <div className="card stack"><div className="error" role="alert">{t("error")}</div>
    <button className="btn primary" onClick={load}>{t("retry")}</button></div>;
  const empty = !sum && !coord.length && !tuts.length && !labs.length && !att.length;
  const h = (n: number | null | undefined) => `${n ?? 0} ${t("hoursWeek")}`;

  return (
    <div className="grid">
      <section className="card wide">
        <h2>{me}</h2>
        {empty ? <p className="muted">{t("noDuties")}</p> : (
          <div className="kpis">
            <div className="kpi"><b>{h(sum?.teaching_hours)}</b><span>{t("teachingLoad")}</span></div>
            <div className="kpi"><b>{h(sum?.tutorial_hours)}</b><span>{t("tutorials")}</span></div>
            <div className="kpi"><b>{h(sum?.lab_hours)}</b><span>{t("labs")}</span></div>
            <div className="kpi"><b>{h(sum?.attendance_hours)}</b><span>{t("attendanceDuty")}</span></div>
            <div className="kpi"><b>{coord.length}</b><span>{t("coordination")}</span></div>
          </div>
        )}
      </section>

      {coord.length > 0 && (
        <section className="card">
          <h3>{t("coordination")}</h3>
          <ul className="plain" dir="ltr">{coord.map((c) => <li key={c}>▪ {c}</li>)}</ul>
          <p className="hint">{t("coordinationDuties")}</p>
        </section>
      )}

      {sum?.special && sum.special.length > 0 && (
        <section className="card">
          <h3>{t("special")}</h3>
          <ul className="plain" dir="ltr">{sum.special.map((s) => <li key={s}>▪ {s}</li>)}</ul>
        </section>
      )}

      {tuts.length > 0 && (
        <section className="card">
          <h3>{t("tutorials")}</h3>
          <table className="table"><thead><tr><th>{t("course")}</th><th>{t("day")}</th><th>{t("hoursWeek")}</th></tr></thead>
            <tbody>{tuts.map((x) => <tr key={x.id}><td dir="ltr">{x.course}</td><td>{day(x.day)}</td><td>{x.hours}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      {att.length > 0 && (
        <section className="card">
          <h3>{t("attendanceDuty")}</h3>
          <table className="table"><thead><tr><th>{t("day")}</th><th>{t("lectures")}</th><th>{t("hoursWeek")}</th></tr></thead>
            <tbody>{att.map((x) => <tr key={x.id}><td>{day(x.day)}</td><td dir="ltr">{x.lectures.join(", ")}</td><td>{x.hours}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      {labs.length > 0 && (
        <section className="card wide">
          <h3>{t("labs")}</h3>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t("day")}</th><th>{t("time")}</th><th>{t("course")}</th><th>{t("cohort")}</th><th>{t("room")}</th><th>{t("section")}</th><th>{t("week")}</th></tr></thead>
              <tbody>{labs.map((x) => (
                <tr key={x.id}><td>{day(x.day)}</td><td dir="ltr">{x.time_slot}</td><td dir="ltr">{x.course}</td><td dir="ltr">{x.cohort}</td>
                  <td dir="ltr">{x.lab}</td><td dir="ltr">{x.section}{x.student_range ? ` (${x.student_range})` : ""}</td><td>{x.week}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p className="hint">{t("labNote")}</p>
        </section>
      )}
    </div>
  );
}
