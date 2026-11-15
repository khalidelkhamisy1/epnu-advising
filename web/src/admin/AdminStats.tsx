import { useEffect, useState } from "react";
import Icon from "../components/Icon";
import { Key, useI18n } from "../i18n";
import { kindOf } from "../kinds";
import { supabase } from "../supabase";

// Admin statistics and the semester advising report (step 16, 0020). Numbers come from request_log, which keeps a
// small row per request after the 30-day cleanup. Bars are one series each (one hue, no legend); every bar list
// is also a readable table (label, bar, number), so nothing depends on colour.

interface Stats {
  total: number; replied: number; avg_reply_hours: number | null; open_now: number; overdue_48h: number; overdue_72h: number;
  by_kind: Record<string, number>;
  by_group: { group: string; n: number; avg_reply_hours: number | null }[];
  by_week: { week: string; n: number }[];
  by_course: { course: string; kind: string; n: number }[];
  by_advisor: { staff: string; n: number; avg_reply_hours: number | null }[];
  overdue_by_advisor: { staff: string; n: number }[];
}
interface LogRow {
  thread_id: number; student_id: string; group_code: string | null; kind: string; courses: string[];
  created_at: string; first_reply_at: string | null; first_reply_by: string | null; closed_at: string | null;
  repliers?: string[]; closed_by?: string | null;   // 0030
}

/** Start of the current semester: September (fall) or February (spring). */
function semesterStart(d = new Date()) {
  const y = d.getFullYear(), m = d.getMonth() + 1;
  if (m >= 9) return `${y}-09-01`;
  if (m === 1) return `${y - 1}-09-01`;
  return `${y}-02-01`;
}
// Days are Cairo days (verifier S2): the range starts and ends at Cairo midnight, not UTC midnight, and the report
// shows Cairo dates, so a request sent at 1 a.m. Cairo time counts on its own day. Summer time follows Intl.
const cairoDay = (d: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date(d));
const today = () => cairoDay(new Date());
const nextDay = (d: string) => new Date(new Date(d + "T00:00:00Z").getTime() + 864e5).toISOString().slice(0, 10);
const cairoOffset = (at: Date) =>      // hours ahead of UTC in Cairo at that instant (2 or 3)
  (Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(at)) - at.getUTCHours() + 24) % 24;
/** First instant of Cairo day d (YYYY-MM-DD), as UTC ISO. On a summer-time change day the day does not start at a
 *  plain 00:00 (spring: 00:00 is skipped; autumn: 23:00-24:00 of the day before repeats), so try the offsets of the
 *  day before and of the day itself and keep the earliest instant that already falls on day d in Cairo. */
function cairoStart(d: string) {
  const noon = Date.parse(d + "T12:00:00Z");
  const offs = new Set([cairoOffset(new Date(noon - 864e5)), cairoOffset(new Date(noon))]);
  const starts = [...offs].map((o) => Date.parse(d + "T00:00:00Z") - o * 3600e3).filter((x) => cairoDay(new Date(x)) === d);
  return new Date(Math.min(...starts)).toISOString();
}

function Bars({ rows, unit }: { rows: { label: string; n: number; extra?: string }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${r.n} ${unit}${r.extra ? ` · ${r.extra}` : ""}`}>
          <span className="bar-label"><bdi>{r.label}</bdi></span>
          <span className="bar-track"><span className="bar-fill" style={{ width: `${(r.n / max) * 100}%` }} /></span>
          <span className="bar-n num">{r.n}</span>
          {r.extra && <span className="bar-extra muted">{r.extra}</span>}
        </li>
      ))}
    </ul>
  );
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;          // no formula injection in Excel
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export default function AdminStats() {
  const { t } = useI18n();
  const [from, setFrom] = useState(semesterStart());
  const [to, setTo] = useState(today());
  const [st, setSt] = useState<Stats | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function load() {
    setState("loading");
    const { data, error } = await supabase.rpc("admin_stats", { p_from: cairoStart(from), p_to: cairoStart(nextDay(to)) });
    if (error || !data) return setState("error");
    setSt(data as Stats);
    setState("ok");
  }
  useEffect(() => { load(); }, [from, to]);

  const hours = (h: number | null) => (h === null || h === undefined ? "—"
    : h < 1 ? `${Math.max(1, Math.round(h * 60))} ${t("statsMinutes")}` : `${h} ${t("statsHours")}`);

  async function report() {
    setBusy(true);
    setNote("");
    try {
      const rows: LogRow[] = [];
      for (let off = 0; ; off += 1000) {
        const { data, error } = await supabase.from("request_log").select("*")
          .gte("created_at", cairoStart(from)).lt("created_at", cairoStart(nextDay(to))).order("created_at").range(off, off + 999);
        if (error) throw error;
        rows.push(...((data as LogRow[]) ?? []));
        if (!data || data.length < 1000) break;
      }
      const names = new Map<string, string>();
      const ids = [...new Set(rows.map((r) => r.student_id))];
      for (let i = 0; i < ids.length; i += 150) {
        const { data } = await supabase.from("students").select("id, name").in("id", ids.slice(i, i + 150));
        for (const s of (data ?? []) as { id: string; name: string | null }[]) names.set(s.id, s.name ?? "");
      }
      const kindName = (k: string) => `${t(kindOf(k).label)}`;
      const lines: string[] = [];
      lines.push(["Academic advising report", `${from} to ${to}`].map(cell).join(","));
      if (st) {
        lines.push(["Total requests", st.total].map(cell).join(","));
        lines.push(["Replied", st.replied].map(cell).join(","));
        lines.push(["Average hours to first reply", st.avg_reply_hours ?? ""].map(cell).join(","));
        for (const [k, n] of Object.entries(st.by_kind)) lines.push([`Type: ${kindName(k)}`, n].map(cell).join(","));
        for (const a of st.by_advisor) lines.push([`Advisor: ${a.staff}`, a.n, `avg h ${a.avg_reply_hours ?? ""}`].map(cell).join(","));
      }
      lines.push("");
      lines.push(["Request", "Date", "Student ID", "Name", "Group", "Type", "Courses", "First reply", "Hours to first reply", "Replied by", "All who replied", "Closed", "Closed by"].join(","));
      for (const r of rows) {
        const h = r.first_reply_at ? ((new Date(r.first_reply_at).getTime() - new Date(r.created_at).getTime()) / 3600e3).toFixed(1) : "";
        lines.push([r.thread_id, cairoDay(r.created_at), r.student_id, names.get(r.student_id) ?? "", r.group_code ?? "",
          kindName(r.kind), r.courses.join(" | "), (r.first_reply_at ? cairoDay(r.first_reply_at) : ""), h, r.first_reply_by ?? "",
          (r.repliers ?? []).join(" | "), (r.closed_at ? cairoDay(r.closed_at) : ""), r.closed_by ?? ""].map(cell).join(","));
      }
      if (!rows.length) setNote(t("statsEmpty"));
      const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `advising-report-${from}-to-${to}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {
      setNote(t("error"));
    }
    setBusy(false);
  }

  // courses: one bar per course (all types added up), the type split as text
  const courses = (() => {
    const m = new Map<string, { n: number; parts: string[] }>();
    for (const c of st?.by_course ?? []) {
      const x = m.get(c.course) ?? { n: 0, parts: [] };
      x.n += c.n;
      x.parts.push(`${t(kindOf(c.kind).label)} ${c.n}`);
      m.set(c.course, x);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 15)
      .map(([course, x]) => ({ label: course, n: x.n, extra: x.parts.join("، ") }));
  })();
  const tiles: { k: Key; v: string | number; warn?: boolean }[] = st ? [
    { k: "statsTotal", v: st.total }, { k: "statsReplied", v: st.replied }, { k: "statsAvgReply", v: hours(st.avg_reply_hours) },
    { k: "statsOpenNow", v: st.open_now }, { k: "statsOverdue48", v: st.overdue_48h, warn: st.overdue_48h > 0 },
    { k: "statsOverdue72", v: st.overdue_72h, warn: st.overdue_72h > 0 },
  ] : [];

  return (
    <div className="stack">
      <div className="row stats-range">
        <label>{t("statsFrom")}<input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label>{t("statsTo")}<input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        <button className="btn primary" onClick={report} disabled={busy || state !== "ok"}><Icon name="download" />{t("semesterReport")}</button>
      </div>
      {note && <p className="notice">{note}</p>}
      {state === "loading" && <div className="skeleton" style={{ height: 200 }} />}
      {state === "error" && <div className="stack"><div className="error" role="alert">{t("error")}</div><button className="btn" onClick={load}>{t("retry")}</button></div>}
      {state === "ok" && st && (
        <>
          <div className="stat-tiles">
            {tiles.map((x) => (
              <div key={x.k} className={`stat-tile${x.warn ? " warn" : ""}`}><span>{t(x.k)}</span><b className="num">{x.v}</b></div>
            ))}
          </div>
          {st.total === 0 ? <p className="muted">{t("statsEmpty")}</p> : (
            <div className="stats-grid">
              <section className="card"><h3>{t("statsByKind")}</h3>
                <Bars unit={t("statsRequests")} rows={Object.entries(st.by_kind).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ label: t(kindOf(k).label), n }))} /></section>
              <section className="card"><h3>{t("statsByWeek")}</h3>
                <Bars unit={t("statsRequests")} rows={st.by_week.map((w) => ({ label: w.week, n: w.n }))} /></section>
              <section className="card wide"><h3>{t("statsByCourse")}</h3><Bars unit={t("statsRequests")} rows={courses} /></section>
              <section className="card"><h3>{t("statsByAdvisor")}</h3>
                <Bars unit={t("statsRequests")} rows={st.by_advisor.map((a) => ({ label: a.staff, n: a.n, extra: hours(a.avg_reply_hours) }))} /></section>
              <section className="card"><h3>{t("statsByGroup")}</h3>
                <Bars unit={t("statsRequests")} rows={st.by_group.map((g) => ({ label: g.group, n: g.n, extra: hours(g.avg_reply_hours) }))} /></section>
              {st.overdue_by_advisor.length > 0 && (
                <section className="card"><h3>{t("statsOverdueByAdvisor")}</h3>
                  <Bars unit={t("statsRequests")} rows={st.overdue_by_advisor.map((a) => ({ label: a.staff, n: a.n }))} /></section>
              )}
            </div>
          )}
          <p className="hint">{t("statsNote")}</p>
        </>
      )}
    </div>
  );
}
