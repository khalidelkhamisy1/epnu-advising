import { FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { StatusBadge } from "../components/Layout";
import { useAuth } from "../auth";
import { fmtDate, useI18n } from "../i18n";
import { supabase, Thread } from "../supabase";

interface Stu { id: string; name: string | null; email: string | null; group_code: string; cohort: string; active: boolean }
interface Note { id: number; body: string; created_at: string; author: string }

export default function AdvisorStudent() {
  const { sid } = useParams();
  const { t, lang } = useI18n();
  const { session } = useAuth();
  const [stu, setStu] = useState<Stu | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [body, setBody] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const [s, n, th] = await Promise.all([
      supabase.from("students").select("id, name, email, group_code, cohort, active").eq("id", sid ?? "").maybeSingle(),
      supabase.from("student_notes").select("id, body, created_at, author").eq("student_id", sid ?? "").order("created_at", { ascending: false }),
      supabase.from("threads").select("*").eq("student_id", sid ?? "").order("updated_at", { ascending: false }),
    ]);
    if (s.error || n.error || th.error) return setState("error");
    if (!s.data) return setState("missing");
    setStu(s.data as Stu);
    setNotes((n.data as Note[]) ?? []);
    setThreads((th.data as Thread[]) ?? []);
    setState("ok");
  }
  useEffect(() => { setState("loading"); load(); }, [sid]);

  async function addNote(e: FormEvent) {
    e.preventDefault();
    setErr("");
    const { error } = await supabase.from("student_notes").insert({ student_id: sid, body: body.trim() });
    if (error) return setErr(t("error"));
    setBody("");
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

  return (
    <div className="grid">
      <section className="card wide">
        {back}
        <h2>{stu.name ?? stu.id}</h2>
        <p className="muted"><span dir="ltr">{stu.id}</span> · {t("group")} {stu.group_code} · {stu.cohort}
          {stu.email && <> · <span dir="ltr">{stu.email}</span></>}</p>
      </section>
      <section className="card">
        <h3>{t("conversations")}</h3>
        {threads.length === 0 ? <p className="muted">{t("noThreads")}</p> : (
          <ul className="list">
            {threads.map((th) => (
              <li key={th.id}><Link to={`/thread/${th.id}`} className="list-link">
                <span className="list-title" dir="auto">{th.subject}</span>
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
