import { FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import { StatusBadge, TypeTag } from "../components/Layout";
import { KINDS } from "../kinds";
import { useAuth } from "../auth";
import { fmtDate, fmtTime, useI18n } from "../i18n";
import { myGroupCodes, supabase, Thread } from "../supabase";

interface Stu { id: string; name: string | null; group_code: string; cohort: string; active: boolean }
interface Note { id: number; body: string; created_at: string; author: string }
interface Booking { id: number; office_hours: { starts_at: string; location: string | null; staff_name: string } | null }

export default function AdvisorStudent() {
  const { sid } = useParams();
  const { t, lang } = useI18n();
  const { session, profile } = useAuth();
  const [canFlag, setCanFlag] = useState(false);   // only the group's advisors and the admin may flag (0019)
  const [stu, setStu] = useState<Stu | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [body, setBody] = useState("");
  const [flag, setFlag] = useState<{ note: string | null } | null>(null);   // follow-up flag (0019)
  const [flagNote, setFlagNote] = useState("");
  const [err, setErr] = useState("");
  // profile extras (owner, 2026-11-13): registered courses, the group's advisors, upcoming office-hour bookings
  const [courses, setCourses] = useState<{ name: string; cohort: string }[]>([]);
  const [advisors, setAdvisors] = useState<string[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);

  async function load() {
    const [s, n, th, f, gs] = await Promise.all([
      supabase.from("students").select("id, name, group_code, cohort, active").eq("id", sid ?? "").maybeSingle(),
      supabase.from("student_notes").select("id, body, created_at, author").eq("student_id", sid ?? "").order("created_at", { ascending: false }),
      supabase.from("threads").select("*").eq("student_id", sid ?? "").order("updated_at", { ascending: false }),
      supabase.from("student_flags").select("note").eq("student_id", sid ?? "").maybeSingle(),
      myGroupCodes(profile?.staff_name),
    ]);
    if (!f.error) setFlag(f.data as { note: string | null } | null);
    if (s.data) {
      const [c, a, b] = await Promise.all([
        supabase.from("student_courses").select("courses(name, cohort)").eq("student_id", sid ?? ""),
        supabase.from("group_advisors").select("staff_name").eq("group_code", (s.data as Stu).group_code),
        // RLS: an advisor sees bookings on their own slots, the admin sees all
        supabase.from("bookings").select("id, office_hours!inner(starts_at, location, staff_name)").eq("student_id", sid ?? "")
          .gte("office_hours.starts_at", new Date().toISOString()),
      ]);
      if (!c.error) setCourses(((c.data ?? []) as any[]).map((r) => r.courses).filter(Boolean).sort((x, y) => x.name.localeCompare(y.name)));
      if (!a.error) setAdvisors(((a.data ?? []) as { staff_name: string }[]).map((r) => r.staff_name));
      if (!b.error) setBookings(((b.data ?? []) as unknown as Booking[]).sort((x, y) => (x.office_hours!.starts_at < y.office_hours!.starts_at ? -1 : 1)));
    }
    if (s.error || n.error || th.error) return setState("error");
    if (!s.data) return setState("missing");
    setStu(s.data as Stu);
    setCanFlag(profile?.role === "admin" || gs.includes((s.data as Stu).group_code));
    setNotes((n.data as Note[]) ?? []);
    setThreads((th.data as Thread[]) ?? []);
    setState("ok");
  }
  useEffect(() => { setState("loading"); load(); }, [sid, profile?.staff_name]);

  async function addNote(e: FormEvent) {
    e.preventDefault();
    setErr("");
    const { error } = await supabase.from("student_notes").insert({ student_id: sid, body: body.trim() });
    if (error) return setErr(t("error"));
    setBody("");
    load();
  }

  async function toggleFlag() {
    setErr("");
    const { error } = flag
      ? await supabase.from("student_flags").delete().eq("student_id", sid ?? "")
      : await supabase.from("student_flags").insert({ student_id: sid, note: flagNote.trim() || null });
    if (error) return setErr(t("error"));
    setFlagNote("");
    load();
  }

  async function delNote(id: number) {
    if (!window.confirm(t("confirmDelete"))) return;
    const { error } = await supabase.from("student_notes").delete().eq("id", id);
    if (error) setErr(t("error"));
    load();
  }

  const back = <Link to="/group" className="btn ghost small">{t("back")}</Link>;
  if (state === "loading") return <div className="card">{t("loading")}</div>;
  if (state === "missing") return <div className="card stack">{back}<p>{t("notFound")}</p></div>;
  if (state === "error" || !stu) return <div className="card stack">{back}<div className="error" role="alert">{t("error")}</div></div>;

  const open = threads.filter((x) => x.status === "open").length;
  const closedN = threads.filter((x) => x.status === "closed").length;
  const byKind = KINDS.map((k) => ({ k, n: threads.filter((x) => (x.kind ?? "question") === k.k).length })).filter((x) => x.n > 0);
  const initials = (stu.name ?? stu.id).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("");
  return (
    <div className="grid">
      <section className="card wide profile">
        {back}
        <div className="profile-head">
          <span className="avatar lg" aria-hidden="true">{initials}</span>
          <div className="grow">
            <h2>{stu.name ?? stu.id}</h2>
            <div className="info-chips">
              <span className="chip-static num" dir="ltr">{stu.id}</span>
              <span className="chip-static">{t("group")} <span dir="ltr">{stu.group_code}</span></span>
              <span className="chip-static">{t("cohort")} <span dir="ltr">{stu.cohort}</span></span>
              <span className={`badge ${stu.active ? "answered" : "closed"}`}>{t(stu.active ? "active" : "inactive")}</span>
            </div>
          </div>
        </div>
        {advisors.length > 0 && (
          <div className="profile-line"><span className="muted"><Icon name="users" size={16} />{t("groupAdvisors")}</span>
            <span className="info-chips">{advisors.map((a) => <span key={a} className="chip-static"><bdi>{a}</bdi></span>)}</span></div>
        )}
        {flag && !canFlag ? (
          <div className="flag-box"><span className="badge late"><Icon name="flag" size={14} />{t("needsFollowUp")}</span>
            {flag.note && <span dir="auto">{flag.note}</span>}</div>
        ) : !canFlag ? null : flag ? (
          <div className="flag-box">
            <span className="badge late"><Icon name="flag" size={14} />{t("needsFollowUp")}</span>
            {flag.note && <span dir="auto">{flag.note}</span>}
            <button className="btn ghost small" onClick={toggleFlag}>{t("unflagStudent")}</button>
          </div>
        ) : (
          <div className="flag-box">
            <input value={flagNote} maxLength={500} placeholder={t("flagNote")} aria-label={t("flagNote")} onChange={(e) => setFlagNote(e.target.value)} dir="auto" />
            <button className="btn small" onClick={toggleFlag}><Icon name="flag" size={16} />{t("flagStudent")}</button>
          </div>
        )}
      </section>

      <section className="card">
        <h3>{t("requestsSummary")}</h3>
        <div className="kpis three">
          <div className="kpi"><b>{threads.length}</b><span>{t("statsTotal")}</span></div>
          <div className="kpi"><b>{open}</b><span>{t("stOpenAdvisor")}</span></div>
          <div className="kpi"><b>{closedN}</b><span>{t("closed")}</span></div>
        </div>
        {byKind.length > 0 && (
          <div className="info-chips" style={{ marginTop: "var(--s3)" }}>
            {byKind.map(({ k, n }) => <span key={k.k} className="chip-static"><TypeTag kind={k.k} /> <b className="num">{n}</b></span>)}
          </div>
        )}
      </section>

      <section className="card">
        <div className="row between"><h3>{t("registeredCourses")}</h3><span className="badge closed num">{courses.length}</span></div>
        {courses.length === 0 ? <p className="muted">{t("noCoursesYet")}</p> : (
          <ul className="course-list">
            {courses.map((c) => (
              <li key={c.name}><Icon name="book" size={16} /><span className="grow"><bdi>{c.name}</bdi></span>
                {c.cohort !== stu.cohort && <span className="badge closed">{t("otherCohort")} <span dir="ltr">{c.cohort}</span></span>}</li>
            ))}
          </ul>
        )}
      </section>

      {bookings.length > 0 && (
        <section className="card">
          <h3>{t("upcomingBookings")}</h3>
          <ul className="course-list">
            {bookings.map((b) => (
              <li key={b.id}><Icon name="calendar" size={16} />
                <span>{fmtDate(b.office_hours!.starts_at, lang)} · <span className="num">{fmtTime(b.office_hours!.starts_at, lang)}</span>
                  {b.office_hours!.location && <span className="muted"> · {b.office_hours!.location}</span>}
                  {profile?.role === "admin" && <span className="muted"> · <bdi>{b.office_hours!.staff_name}</bdi></span>}</span></li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h3>{t("conversations")}</h3>
        {threads.length === 0 ? <p className="muted">{t("noThreads")}</p> : (
          <ul className="list">
            {threads.map((th) => (
              <li key={th.id}><Link to={`/thread/${th.id}`} className="list-link">
                <span className="list-main"><span className="list-title" dir="auto">{th.subject}</span><TypeTag kind={th.kind} /></span>
                <span className="list-meta"><StatusBadge status={th.status} /> {fmtDate(th.updated_at, lang)}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </section>
      <section className="card">
        <h3>{t("notes")}</h3>
        <form onSubmit={addNote} className="stack">
          <textarea value={body} rows={3} maxLength={5000} required aria-label={t("addNote")} onChange={(e) => setBody(e.target.value)} dir="auto" />
          {err && <div className="error" role="alert">{err}</div>}
          <button className="btn primary">{t("addNote")}</button>
        </form>
        {notes.length === 0 ? <p className="muted">{t("noNotes")}</p> : notes.map((n) => (
          <article key={n.id} className="ann">
            <div className="row between">
              <span className="muted">{fmtDate(n.created_at, lang)}</span>
              {n.author === session?.user.id && <button className="btn ghost small" onClick={() => delNote(n.id)}>{t("delete")}</button>}
            </div>
            <p dir="auto">{n.body}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
