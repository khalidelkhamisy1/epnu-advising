import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { cairoDay, cairoStart, nextDay, today } from "../cairoDates";
import Icon from "../components/Icon";
import { fmtDate, useI18n } from "../i18n";
import { kindOf } from "../kinds";
import { hoursLabel } from "./DeanHome";
import { getOverview, getStaff, getStats, Overview, pct, ranked, StaffRow, Stats, topCourses } from "./data";

// Step 18: a one-page report for printing or "Save as PDF" from the browser. Default range: the last 7 Cairo days.
const daysAgo = (n: number) => cairoDay(new Date(Date.now() - n * 864e5));

export default function DeanReport() {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(today());
  const [ov, setOv] = useState<Overview | null>(null);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [st, setSt] = useState<Stats | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    const a = cairoStart(from), b = cairoStart(nextDay(to));
    setOv(null);
    Promise.all([getOverview(), getStaff(a, b), getStats(a, b)]).then(([o, s, x]) => {
      if (o.error || s.error || x.error) return setErr(true);
      setOv(o.data as Overview); setStaff((s.data as StaffRow[]) ?? []); setSt(x.data as Stats);
    });
  }, [from, to]);

  const rows = ranked(staff);
  return (
    <div className="stack dean report">
      <div className="row between wrap no-print">
        <button className="btn ghost small" onClick={() => (window.history.length > 1 ? nav(-1) : nav("/"))}><Icon name="back" />{t("back")}</button>
        <div className="row stats-range">
          <label>{t("statsFrom")}<input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
          <label>{t("statsTo")}<input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        </div>
        <button className="btn primary" onClick={() => window.print()} disabled={!ov}><Icon name="download" />{t("deanPrint")}</button>
      </div>
      {err && <div className="error" role="alert">{t("error")}</div>}
      {!ov && !err && <div className="skeleton" style={{ height: 300 }} />}
      {ov && st && (
        <article className="report-page">
          <header className="report-head">
            <img src="/epnu-logo.webp" alt="" /><div><h2>{t("deanReportTitle")}</h2><p>{t("faculty")}</p>
              <p className="num">{fmtDate(cairoStart(from), lang)} — {fmtDate(cairoStart(to), lang)}</p></div><img src="/pharmacy-logo.webp" alt="" />
          </header>
          <section>
            <h3>{t("deanSummary")}</h3>
            <table className="report-kv"><tbody>
              <tr><th>{t("deanStudentsActive")}</th><td className="num">{ov.students_active}</td><th>{t("deanSignedIn")}</th><td className="num">{ov.signed_in} ({pct(ov.signed_in, ov.students_active)}%)</td></tr>
              <tr><th>{t("deanActive7")}</th><td className="num">{ov.active_7d}</td><th>{t("deanAdvisors")}</th><td className="num">{ov.advisors}</td></tr>
              <tr><th>{t("statsTotal")}</th><td className="num">{st.total}</td><th>{t("statsReplied")}</th><td className="num">{st.replied} ({pct(st.replied, st.total)}%)</td></tr>
              <tr><th>{t("statsAvgReply")}</th><td className="num">{hoursLabel(st.avg_reply_hours, t)}</td><th>{t("statsOverdue48")}</th><td className="num">{ov.overdue_48h}</td></tr>
            </tbody></table>
          </section>
          <section>
            <h3>{t("deanRanking")}</h3>
            <table className="dean-table"><thead><tr>
              <th>#</th><th>{t("deanColStaff")}</th><th className="num">{t("deanColReceived")}</th><th className="num">{t("deanColAvg")}</th>
              <th className="num">{t("deanCol48")}</th><th className="num">{t("deanColOverdue")}</th><th className="num">{t("deanColOffice")}</th></tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={r.staff}><td className="num">{i + 1}</td><td><bdi dir="ltr">{r.staff}</bdi></td><td className="num">{r.received}</td>
                  <td className="num">{hoursLabel(r.avg_first_reply_hours, t)}</td><td className="num">{r.received ? `${pct(r.answered_48h, r.received)}%` : "—"}</td>
                  <td className="num">{r.overdue_now}</td><td className="num">{r.office_slots} · {r.office_booked}</td></tr>))}</tbody></table>
          </section>
          <section className="report-two">
            <div><h3>{t("statsByKind")}</h3>
              <table className="report-kv"><tbody>{Object.entries(st.by_kind).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                <tr key={k}><th>{t(kindOf(k).label)}</th><td className="num">{n}</td></tr>))}</tbody></table></div>
            <div><h3>{t("deanTopCourses")}</h3>
              <table className="report-kv"><tbody>{topCourses(st.by_course, (k) => t(kindOf(k).label), 8).map((c) => (
                <tr key={c.label}><th><bdi dir="ltr">{c.label}</bdi></th><td className="num">{c.n}</td></tr>))}</tbody></table></div>
          </section>
          <footer className="report-foot">{t("deanGenerated")} {fmtDate(new Date().toISOString(), lang)} · {t("appName")}</footer>
        </article>
      )}
    </div>
  );
}
