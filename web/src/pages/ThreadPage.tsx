import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { StatusBadge } from "../components/Layout";
import { useAuth } from "../auth";
import { fmtDate, useI18n } from "../i18n";
import { Message, supabase, Thread } from "../supabase";

interface AbsenceItem { course: string; session_type: "lecture" | "section" | "lab"; week: number }

export default function ThreadPage() {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const { session, profile } = useAuth();
  const [thread, setThread] = useState<Thread | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [absence, setAbsence] = useState<AbsenceItem[]>([]);
  const [regrade, setRegrade] = useState<string[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);               // poll and send can overlap: only the newest load writes
  const isStudent = profile?.role === "student";

  async function load() {
    const my = ++seq.current;
    const tid = Number(id);
    const [th, m, ab, rg] = await Promise.all([
      supabase.from("threads").select("*, students(name)").eq("id", tid).maybeSingle(),
      supabase.from("messages").select("*").eq("thread_id", tid).order("created_at"),
      supabase.from("absence_items").select("course, session_type, week").eq("thread_id", tid).order("week").order("course"),
      supabase.from("regrade_items").select("course").eq("thread_id", tid).order("course"),
    ]);
    if (my !== seq.current) return;
    if (th.error || m.error || ab.error || rg.error) return setState((s) => (s === "ok" ? s : "error"));
    if (!th.data) return setState("missing");
    setThread(th.data as Thread);
    setMsgs((m.data as Message[]) ?? []);
    setAbsence((ab.data as AbsenceItem[]) ?? []);
    setRegrade(((rg.data as { course: string }[]) ?? []).map((r) => r.course));
    setState("ok");
  }

  useEffect(() => {
    setState("loading");
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 5000);
    return () => clearInterval(timer);
  }, [id]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" }); // braces: newer browsers return a Promise here, React needs void
  }, [msgs.length]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setErr("");
    const { error } = await supabase.from("messages").insert({ thread_id: Number(id), body: body.trim() });
    if (error) setErr(t("error"));
    else setBody("");
    await load();
    setBusy(false);
  }

  async function setStatus(status: Thread["status"]) {
    if (status === "closed" && isStudent && !window.confirm(t("confirmClose"))) return;
    const { error } = await supabase.from("threads").update({ status }).eq("id", Number(id));
    if (error) setErr(t("error"));
    await load();
  }

  const back = <Link to="/" className="btn ghost small">{t("back")}</Link>;
  if (state === "loading") return <div className="card">{t("loading")}</div>;
  if (state === "missing") return <div className="card stack">{back}<p>{t("notFound")}</p></div>;
  if (state === "error" || !thread)
    return (
      <div className="card stack">
        {back}
        <div className="error" role="alert">{t("error")}</div>
        <button className="btn primary" onClick={load}>{t("retry")}</button>
      </div>
    );
  const who = (m: Message) => (m.sender === session?.user.id ? t("me") : isStudent ? t("advisor") : t("student"));

  return (
    <div className="card wide thread">
      <div className="thread-head">
        {back}
        <div>
          <h2 dir="auto">{thread.subject}</h2>
          <p className="muted">
            {!isStudent && <>{thread.students?.name} · {thread.student_id} · </>}
            <StatusBadge status={thread.status} />
          </p>
        </div>
        <div className="row">
          {thread.status !== "closed" && <button className="btn ghost small" onClick={() => setStatus("closed")}>{t("closeThread")}</button>}
          {!isStudent && thread.status === "closed" && <button className="btn ghost small" onClick={() => setStatus("open")}>{t("reopen")}</button>}
        </div>
      </div>
      {absence.length > 0 && (
        <div className="table-wrap">
          <h3>{t("absenceRows")}</h3>
          <table className="table">
            <thead><tr><th>{t("absenceCourse")}</th><th>{t("absenceType")}</th><th>{t("absenceWeek")}</th></tr></thead>
            <tbody>
              {absence.map((a) => (
                <tr key={`${a.course}|${a.session_type}|${a.week}`}><td>{a.course}</td><td>{t(a.session_type)}</td><td>{a.week}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {regrade.length > 0 && (
        <div>
          <h3>{t("regradeRows")}</h3>
          <ul className="plain">{regrade.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      )}
      <div className="messages" aria-live="polite">
        {msgs.map((m) => (
          <div key={m.id} className={`bubble ${m.sender === session?.user.id ? "mine" : "theirs"}`}>
            <div className="bubble-meta">{who(m)} · {fmtDate(m.created_at, lang)}</div>
            <div className="bubble-body" dir="auto">{m.body}</div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {thread.status === "closed" ? <p className="muted">{t("closedNote")}</p> : (
        <form onSubmit={send} className="composer">
          <textarea value={body} rows={3} maxLength={5000} onChange={(e) => setBody(e.target.value)}
            placeholder={t("message")} aria-label={t("reply")} dir="auto" />
          <button className="btn primary" disabled={busy}>{t("send")}</button>
        </form>
      )}
      {err && <div className="error" role="alert">{err}</div>}
    </div>
  );
}
