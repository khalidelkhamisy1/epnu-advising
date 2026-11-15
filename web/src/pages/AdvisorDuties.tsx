import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Att { id: number; day: string; lectures: string[]; hours: number }

const DAY_ORDER = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const DAY_AR: Record<string, string> = { Saturday: "السبت", Sunday: "الأحد", Monday: "الاثنين", Tuesday: "الثلاثاء", Wednesday: "الأربعاء", Thursday: "الخميس" };

// Owner decision 2026-11-13: advisors see only course coordination and attendance duty; 0038 adds section coordination.
// Sections, labs, tutorials and workload totals stay in the database (duty_* tables) but are not shown.
// RLS returns only the signed-in staff member's own rows.
export default function AdvisorDuties() {
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const [coord, setCoord] = useState<string[]>([]);
  const [att, setAtt] = useState<Att[]>([]);
  const [sec, setSec] = useState<string[]>([]);              // section / lab absence coordinator (0038)
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const me = profile?.staff_name ?? "";
  const day = (d: string) => (lang === "ar" ? DAY_AR[d] ?? d : d);

  async function load() {
    const [c, a, s] = await Promise.all([
      supabase.from("duty_coordination").select("course").eq("staff_name", me).order("course"),
      supabase.from("duty_attendance").select("*").eq("staff_name", me),
      supabase.from("duty_sections").select("course").eq("staff_name", me).order("course"),
    ]);
    if (c.error || a.error) return setState("error");
    setSec(s.error ? [] : ((s.data as { course: string }[]) ?? []).map((x) => x.course));   // table missing before 0038: show nothing
    setCoord(((c.data as { course: string }[]) ?? []).map((x) => x.course));
    setAtt(((a.data as Att[]) ?? []).sort((x, y) => DAY_ORDER.indexOf(x.day) - DAY_ORDER.indexOf(y.day)));
    setState("ok");
  }
  useEffect(() => {
    if (me) load();
    else setState("ok");                 // no staff record (e.g. admin): show the empty state, not endless loading
  }, [me]);

  if (state === "loading") return <div className="card">{t("loading")}</div>;
  if (state === "error") return <div className="card stack"><div className="error" role="alert">{t("error")}</div>
    <button className="btn primary" onClick={load}>{t("retry")}</button></div>;
  const attHours = att.reduce((s, x) => s + (x.hours ?? 0), 0);

  return (
    <div className="grid">
      <section className="card wide">
        <h2>{me}</h2>
        {!coord.length && !att.length && !sec.length ? <p className="muted">{t("noDuties")}</p> : (
          <div className="kpis">
            <div className="kpi"><b>{coord.length}</b><span>{t("coordination")}</span></div>
            <div className="kpi"><b>{`${attHours} ${t("hoursWeek")}`}</b><span>{t("attendanceDuty")}</span></div>
            {sec.length > 0 && <div className="kpi"><b>{sec.length}</b><span>{t("sectionDuty")}</span></div>}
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

      {sec.length > 0 && (
        <section className="card">
          <h3>{t("sectionDuty")}</h3>
          <ul className="plain" dir="ltr">{sec.map((c) => <li key={c}>▪ {c}</li>)}</ul>
          <p className="hint">{t("sectionDutyHint")}</p>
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
    </div>
  );
}
