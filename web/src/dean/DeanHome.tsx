import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bars } from "../admin/AdminStats";
import AdminStats from "../admin/AdminStats";
import { cairoStart, nextDay, semesterStart, today } from "../cairoDates";
import Icon from "../components/Icon";
import { fmtDate, Key, useI18n } from "../i18n";
import { kindOf } from "../kinds";
import { getOverview, getStaff, getStats, Overview, pct, ranked, speed, StaffRow, Stats, topCourses } from "./data";

// Step 18 (owner, 2026-11-16): the dean dashboard, read-only. The admin sees the same page in a tab.
export const hoursLabel = (h: number | null, t: (k: Key) => string) => (h === null ? "—" : `${h} ${t("hoursShort")}`);

export default function DeanHome() {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [from, setFrom] = useState(semesterStart());
  const [to, setTo] = useState(today());
  const [ov, setOv] = useState<Overview | null>(null);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [st, setSt] = useState<Stats | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [more, setMore] = useState(false);

  async function load() {
    setState("loading");
    const a = cairoStart(from), b = cairoStart(nextDay(to));
    const [o, s, x] = await Promise.all([getOverview(), getStaff(a, b), getStats(a, b)]);
    if (o.error || s.error || x.error) return setState("error");
    setOv(o.data as Overview); setStaff((s.data as StaffRow[]) ?? []); setSt(x.data as Stats);
    setState("ok");
  }
  useEffect(() => { load(); }, [from, to]);

  const rows = ranked(staff);
  const tile = (k: Key, v: string | number, sub?: string, warn?: boolean) => (
    <div key={k} className={`stat-tile${warn ? " warn" : ""}`}><span>{t(k)}</span><b className="num">{v}</b>{sub && <small className="muted">{sub}</small>}</div>
  );

  return (
    <div className="stack dean">
      <div className="row between wrap">
        <h2 className="dean-title"><Icon name="chart" />{t("deanTitle")}</h2>
        <Link className="btn" to={`/dean/report`}><Icon name="download" />{t("deanReport")}</Link>
      </div>
      <div className="row stats-range">
        <label>{t("statsFrom")}<input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label>{t("statsTo")}<input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
      </div>
      {state === "loading" && <div className="skeleton" style={{ height: 240 }} />}
      {state === "error" && <div className="stack"><div className="error" role="alert">{t("error")}</div><button className="btn" onClick={load}>{t("retry")}</button></div>}
      {state === "ok" && ov && st && (
        <>
          <section className="stack">
            <h3>{t("deanStudents")}</h3>
            <div className="stat-tiles">
              {tile("deanStudentsActive", ov.students_active)}
              {tile("deanSignedIn", ov.signed_in, `${pct(ov.signed_in, ov.students_active)}%`)}
              {tile("deanActive7", ov.active_7d, `${pct(ov.active_7d, ov.students_active)}%`)}
              {tile("deanWithCourses", ov.with_courses, `${pct(ov.with_courses, ov.students_active)}%`)}
            </div>
          </section>
          <section className="stack">
            <h3>{t("deanStaff")}</h3>
            <div className="stat-tiles">
              {tile("deanStaffTotal", ov.staff_total)}
              {tile("deanAdvisors", ov.advisors)}
              {tile("deanGroups", ov.groups)}
              {tile("deanStaffSignedIn", ov.staff_signed_in, `${t("deanOf")} ${ov.staff_logins}`)}
            </div>
          </section>
          <section className="stack">
            <h3>{t("deanRequests")}</h3>
            <div className="stat-tiles">
              {tile("statsTotal", st.total)}
              {tile("statsReplied", st.replied, `${pct(st.replied, st.total)}%`)}
              {tile("statsAvgReply", hoursLabel(st.avg_reply_hours, t))}
              {tile("statsOpenNow", ov.open_now)}
              {tile("statsOverdue48", ov.overdue_48h, undefined, ov.overdue_48h > 0)}
            </div>
          </section>

          <section className="card stack">
            <h3>{t("deanRanking")}</h3>
            <p className="hint">{t("deanRankingHint")}</p>
            <div className="table-wrap">
              <table className="dean-table">
                <thead><tr>
                  <th>#</th><th>{t("deanColStaff")}</th><th>{t("deanColGroups")}</th><th className="num">{t("deanColStudents")}</th>
                  <th className="num">{t("deanColReceived")}</th><th className="num">{t("deanColAvg")}</th><th className="num">{t("deanCol48")}</th>
                  <th className="num">{t("deanColOpen")}</th><th className="num">{t("deanColOverdue")}</th><th className="num">{t("deanColOffice")}</th>
                  <th>{t("deanColLast")}</th>
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => {
                    const sp = speed(r);
                    return (
                      <tr key={r.staff} className="click" onClick={() => nav(`/dean/staff/${encodeURIComponent(r.staff)}`)}>
                        <td className="num">{i + 1}</td>
                        <td><span className={`speed ${sp}`} title={t(sp === "fast" ? "deanSpeedFast" : sp === "ok" ? "deanSpeedOk" : sp === "slow" ? "deanSpeedSlow" : "deanNoData")} />
                          <Link to={`/dean/staff/${encodeURIComponent(r.staff)}`} onClick={(e) => e.stopPropagation()}><bdi dir="ltr">{r.staff}</bdi></Link>
                          {!r.has_login && <span className="badge closed">{t("deanNoLogin")}</span>}</td>
                        <td dir="ltr" className="muted">{r.groups.join(", ") || "—"}</td>
                        <td className="num">{r.students}</td>
                        <td className="num">{r.received}</td>
                        <td className="num">{hoursLabel(r.avg_first_reply_hours, t)}</td>
                        <td className="num">{r.received ? `${pct(r.answered_48h, r.received)}%` : "—"}</td>
                        <td className="num">{r.open_now}</td>
                        <td className={`num${r.overdue_now ? " danger" : ""}`}>{r.overdue_now}</td>
                        <td className="num">{r.office_slots}{r.office_slots ? <small className="muted"> · {r.office_booked}</small> : ""}</td>
                        <td className="muted">{r.last_reply_at ? fmtDate(r.last_reply_at, lang) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="hint legend"><span className="speed fast" />{t("deanSpeedFast")} <span className="speed ok" />{t("deanSpeedOk")} <span className="speed slow" />{t("deanSpeedSlow")}</p>
          </section>

          <div className="stats-grid">
            <section className="card"><h3>{t("deanTopCourses")}</h3>
              {st.by_course.length ? <Bars unit={t("statsRequests")} rows={topCourses(st.by_course, (k) => t(kindOf(k).label))} /> : <p className="muted">{t("statsEmpty")}</p>}</section>
            <section className="card"><h3>{t("deanOfficeHours")}</h3>
              {staff.some((r) => r.office_slots) ? <Bars unit={t("deanSlots")} rows={staff.filter((r) => r.office_slots).sort((a, b) => b.office_slots - a.office_slots)
                .map((r) => ({ label: r.staff, n: r.office_slots, extra: `${r.office_booked} ${t("deanBookings")}` }))} /> : <p className="muted">{t("statsEmpty")}</p>}</section>
            <section className="card"><h3>{t("deanByCohort")}</h3>
              <Bars unit={t("deanSignedIn")} rows={ov.by_cohort.map((c) => ({ label: c.cohort, n: c.signed_in, extra: `${c.signed_in} / ${c.n} (${pct(c.signed_in, c.n)}%)` }))} /></section>
            <section className="card"><h3>{t("deanByGroup")}</h3>
              <Bars unit={t("deanSignedIn")} rows={ov.by_group.map((g) => ({ label: g.group, n: g.signed_in, extra: `${g.signed_in} / ${g.n} · ${g.advisors.join("، ")}` }))} /></section>
          </div>

          <p className="hint">{t("deanRetentionNote")}</p>
          <button className="btn ghost" onClick={() => setMore(!more)} aria-expanded={more}><Icon name="chart" />{t("deanFullStats")}</button>
          {more && <AdminStats />}
        </>
      )}
    </div>
  );
}
