import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Att { id: number; day: string; lectures: string[]; hours: number }
interface Group { code: string; others: string[] }

const DAY_ORDER = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const DAY_AR: Record<string, string> = { Saturday: "السبت", Sunday: "الأحد", Monday: "الاثنين", Tuesday: "الثلاثاء", Wednesday: "الأربعاء", Thursday: "الخميس" };

// Owner decision 2026-11-16: "My duties" lists the four roles of every TA, always in this order, each shown even
// when empty: academic advisor (group), course coordinator, lecture absence coordinator, section / lab absence
// coordinator (0038/0039). Workload hours and tutorials stay in the database but are not shown.
// RLS returns only the signed-in staff member's own duty rows; group_advisors is readable by every profile.
export default function AdvisorDuties() {
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [coord, setCoord] = useState<string[]>([]);
  const [att, setAtt] = useState<Att[]>([]);
  const [sec, setSec] = useState<string[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const me = profile?.staff_name ?? "";
  const day = (d: string) => (lang === "ar" ? DAY_AR[d] ?? d : d);

  async function load() {
    const [g, c, a, s] = await Promise.all([
      supabase.from("group_advisors").select("group_code").eq("staff_name", me),
      supabase.from("duty_coordination").select("course").eq("staff_name", me).order("course"),
      supabase.from("duty_attendance").select("*").eq("staff_name", me),
      supabase.from("duty_sections").select("course").eq("staff_name", me).order("course"),
    ]);
    if (g.error || c.error || a.error) return setState("error");
    const codes = ((g.data as { group_code: string }[]) ?? []).map((x) => x.group_code).filter((x) => x !== "TEST").sort();
    let mates: { group_code: string; staff_name: string }[] = [];
    if (codes.length) {
      const m = await supabase.from("group_advisors").select("group_code, staff_name").in("group_code", codes);
      if (m.error) return setState("error");
      mates = (m.data as typeof mates) ?? [];
    }
    setGroups(codes.map((code) => ({ code, others: mates.filter((x) => x.group_code === code && x.staff_name !== me).map((x) => x.staff_name) })));
    setCoord(((c.data as { course: string }[]) ?? []).map((x) => x.course));
    setAtt(((a.data as Att[]) ?? []).sort((x, y) => DAY_ORDER.indexOf(x.day) - DAY_ORDER.indexOf(y.day)));
    setSec(s.error ? [] : ((s.data as { course: string }[]) ?? []).map((x) => x.course));
    setState("ok");
  }
  useEffect(() => {
    if (me) load();
    else setState("ok");                 // no staff record (e.g. admin): show the empty state, not endless loading
  }, [me]);

  if (state === "loading") return <div className="card">{t("loading")}</div>;
  if (state === "error") return <div className="card stack"><div className="error" role="alert">{t("error")}</div>
    <button className="btn primary" onClick={load}>{t("retry")}</button></div>;
  if (!me) return <div className="card"><p className="muted">{t("noDuties")}</p></div>;

  const lectures = [...new Set(att.flatMap((x) => x.lectures))].sort();
  const none = <p className="muted">{t("dutyNone")}</p>;
  const list = (xs: string[]) => <ul className="plain" dir="ltr">{xs.map((c) => <li key={c}>▪ {c}</li>)}</ul>;

  return (
    <div className="grid">
      <section className="card wide">
        <h2>{me}</h2>
        <div className="kpis">
          <div className="kpi"><b>{groups.length ? groups.map((g) => g.code).join(" · ") : "—"}</b><span>{t("dutyAdvisor")}</span></div>
          <div className="kpi"><b>{coord.length}</b><span>{t("dutyCoord")}</span></div>
          <div className="kpi"><b>{lectures.length}</b><span>{t("dutyLecture")}</span></div>
          <div className="kpi"><b>{sec.length}</b><span>{t("dutySection")}</span></div>
        </div>
      </section>

      <section className="card">
        <h3>1. {t("dutyAdvisor")}</h3>
        {groups.length ? (
          <ul className="plain">
            {groups.map((g) => (
              <li key={g.code}>▪ {t("dutyGroup")} <b dir="ltr">{g.code}</b>
                {g.others.length > 0 && <span className="muted"> · {t("dutyWith")} <bdi>{g.others.join(", ")}</bdi></span>}</li>
            ))}
          </ul>
        ) : none}
        {groups.length > 0 && <p className="hint">{t("dutyAdvisorHint")}</p>}
      </section>

      <section className="card">
        <h3>2. {t("dutyCoord")}</h3>
        {coord.length ? list(coord) : none}
        {coord.length > 0 && <p className="hint">{t("coordinationDuties")}</p>}
      </section>

      <section className="card">
        <h3>3. {t("dutyLecture")}</h3>
        {lectures.length ? list(lectures) : none}
        {att.length > 0 && (
          <table className="table"><thead><tr><th>{t("day")}</th><th>{t("lectures")}</th></tr></thead>
            <tbody>{att.map((x) => <tr key={x.id}><td>{day(x.day)}</td><td dir="ltr">{x.lectures.join(", ")}</td></tr>)}</tbody>
          </table>
        )}
        {lectures.length > 0 && <p className="hint">{t("dutyLectureHint")}</p>}
      </section>

      <section className="card">
        <h3>4. {t("dutySection")}</h3>
        {sec.length ? list(sec) : none}
        {sec.length > 0 && <p className="hint">{t("dutySectionHint")}</p>}
      </section>
    </div>
  );
}
