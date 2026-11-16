import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { cairoStart, nextDay, semesterStart, today } from "../cairoDates";
import Icon from "../components/Icon";
import { StatusBadge } from "../components/Layout";
import { fmtDate, useI18n } from "../i18n";
import { kindOf } from "../kinds";
import { hoursLabel } from "./DeanHome";
import { getStaff, getStaffThreads, pct, speed, StaffRow, StaffThread } from "./data";

// Step 18: one staff member's work and conversations (never psychological support; the server leaves them out).
export default function DeanStaff() {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const name = useParams().name ?? "";          // react-router already decodes the URL part
  const [row, setRow] = useState<StaffRow | null>(null);
  const [threads, setThreads] = useState<StaffThread[] | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    Promise.all([getStaff(cairoStart(semesterStart()), cairoStart(nextDay(today()))), getStaffThreads(name)]).then(([s, th]) => {
      if (s.error || th.error) return setErr(true);
      setRow(((s.data as StaffRow[]) ?? []).find((r) => r.staff === name) ?? null);
      setThreads((th.data as StaffThread[]) ?? []);
    });
  }, [name]);

  const hrs = (a: string, b: string | null) => (b ? Math.round(((new Date(b).getTime() - new Date(a).getTime()) / 3600e3) * 10) / 10 : null);
  return (
    <div className="stack dean">
      <button className="btn ghost small" onClick={() => (window.history.length > 1 ? nav(-1) : nav("/"))}><Icon name="back" />{t("back")}</button>
      <h2 className="dean-title"><bdi dir="ltr">{name}</bdi></h2>
      {err && <div className="error" role="alert">{t("error")}</div>}
      {row && (
        <div className="stat-tiles">
          <div className="stat-tile"><span>{t("deanColGroups")}</span><b dir="ltr">{row.groups.join(", ") || "—"}</b><small className="muted">{row.students} {t("deanColStudents")}</small></div>
          <div className="stat-tile"><span>{t("deanColReceived")}</span><b className="num">{row.received}</b><small className="muted">{t("deanSemester")}</small></div>
          <div className={`stat-tile ${speed(row)}`}><span>{t("deanColAvg")}</span><b className="num">{hoursLabel(row.avg_first_reply_hours, t)}</b></div>
          <div className="stat-tile"><span>{t("deanCol48")}</span><b className="num">{row.received ? `${pct(row.answered_48h, row.received)}%` : "—"}</b></div>
          <div className={`stat-tile${row.overdue_now ? " warn" : ""}`}><span>{t("deanColOverdue")}</span><b className="num">{row.overdue_now}</b><small className="muted">{row.open_now} {t("deanColOpen")}</small></div>
          <div className="stat-tile"><span>{t("deanOfficeHours")}</span><b className="num">{row.office_slots}</b><small className="muted">{row.office_booked} {t("deanBookings")}</small></div>
          <div className="stat-tile"><span>{t("deanLastSignIn")}</span><b>{row.last_sign_in_at ? fmtDate(row.last_sign_in_at, lang) : t(row.has_login ? "deanNever" : "deanNoLogin")}</b></div>
        </div>
      )}
      <section className="card stack">
        <h3>{t("deanConversations")}</h3>
        <p className="hint">{t("deanRetentionNote")}</p>
        {threads === null && !err && <div className="skeleton" style={{ height: 120 }} />}
        {threads?.length === 0 && <p className="muted">{t("deanNoThreads")}</p>}
        <ul className="list">
          {threads?.map((th) => {
            const k = kindOf(th.kind);
            const h = hrs(th.created_at, th.first_staff_reply_at);
            return (
              <li key={th.id}>
                <Link to={`/dean/thread/${th.id}`} className="list-link">
                  <span className="list-main"><span className="list-title" dir="auto">{th.subject}</span>
                    <span className="list-sub">{t(k.label)} · <bdi>{th.student_name ?? th.student_id}</bdi> · <bdi dir="ltr">{th.group ?? ""}</bdi></span>
                    <span className="list-sub">{th.staff_msgs} {t("deanReplies")}{h !== null ? ` · ${t("deanFirstReplyAfter")} ${h} ${t("hoursShort")}` : ""}</span></span>
                  <span className="list-meta"><StatusBadge status={th.status} /> {fmtDate(th.updated_at, lang)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
