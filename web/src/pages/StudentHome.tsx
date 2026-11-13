import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RequestForm from "../components/RequestForm";
import { StatusBadge } from "../components/Layout";
import { useAuth } from "../auth";
import { fmtDate, useI18n } from "../i18n";
import { supabase, Thread } from "../supabase";
import { usePoll } from "../usePoll";

interface Me { id: string; name: string | null; group_code: string | null; cohort: string }
interface Ann { id: number; title: string; body: string; created_at: string }

export default function StudentHome() {
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [advisors, setAdvisors] = useState<{ staff_name: string; title?: string }[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [anns, setAnns] = useState<Ann[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [kind, setKind] = useState<"question" | "absence" | "regrade">("question");

  async function load() {
    const sid = profile?.student_id;
    if (!sid) return;
    const { data: s } = await supabase.from("students").select("id, name, group_code, cohort").eq("id", sid).maybeSingle();
    setMe(s as Me);
    if (s?.group_code) {
      const { data: ga } = await supabase.from("group_advisors").select("staff_name, staff(title)").eq("group_code", s.group_code);
      setAdvisors((ga ?? []).map((r: any) => ({ staff_name: r.staff_name, title: r.staff?.title })));
      const { data: a } = await supabase.from("announcements").select("id, title, body, created_at")
        .eq("group_code", s.group_code).order("created_at", { ascending: false }).limit(10);
      setAnns((a as Ann[]) ?? []);
    }
    const { data: th } = await supabase.from("threads").select("*").order("updated_at", { ascending: false });
    setThreads((th as Thread[]) ?? []);
  }

  useEffect(() => { load(); }, [profile?.student_id]);
  usePoll(async () => {               // 5-second refresh of the thread list only (step 11)
    const { data } = await supabase.from("threads").select("*").order("updated_at", { ascending: false });
    if (data) setThreads(data as Thread[]);
  });

  async function ask(e: FormEvent) {
    e.preventDefault();
    if (!profile?.student_id || !subject.trim() || !body.trim()) return;
    setBusy(true);
    setErr("");
    // one transaction on the server (0006_start_thread): thread and first message, or neither
    const { error } = await supabase.rpc("start_thread", { p_subject: subject.trim(), p_body: body.trim() });
    if (error) setErr(t("error"));      // keep what the student typed
    else {
      setSubject("");
      setBody("");
      await load();
    }
    setBusy(false);
  }

  return (
    <div className="grid">
      <section className="card">
        <h2>{me?.name ?? me?.id}</h2>
        <p className="muted">{me?.id} · {t("group")} {me?.group_code} · {me?.cohort}</p>
        <h3>{t("myAdvisors")}</h3>
        <ul className="plain">
          {advisors.map((a) => <li key={a.staff_name}><strong>{a.staff_name}</strong> <span className="muted">{a.title}</span></li>)}
        </ul>
      </section>

      <section className="card">
        <h3>{t("newQuestion")}</h3>
        <div className="row" role="tablist">
          <button type="button" role="tab" aria-selected={kind === "question"} className={`btn small ${kind === "question" ? "primary" : "ghost"}`}
            onClick={() => setKind("question")}>{t("kindQuestion")}</button>
          <button type="button" role="tab" aria-selected={kind === "absence"} className={`btn small ${kind === "absence" ? "primary" : "ghost"}`}
            onClick={() => setKind("absence")}>{t("kindAbsence")}</button>
          <button type="button" role="tab" aria-selected={kind === "regrade"} className={`btn small ${kind === "regrade" ? "primary" : "ghost"}`}
            onClick={() => setKind("regrade")}>{t("kindRegrade")}</button>
        </div>
        {kind !== "question" ? <RequestForm key={kind} kind={kind} onSent={load} /> : (
        <form onSubmit={ask} className="stack">
          <label>{t("subject")}<input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} required /></label>
          <label>{t("message")}<textarea value={body} maxLength={5000} rows={4} onChange={(e) => setBody(e.target.value)} required /></label>
          {err && <div className="error" role="alert">{err}</div>}
          <button className="btn primary" disabled={busy}>{t("send")}</button>
        </form>
        )}
      </section>

      <section className="card wide">
        <h3>{t("myQuestions")}</h3>
        <p className="muted small-note">{t("retentionNote")}</p>
        {threads.length === 0 ? <p className="muted">{t("noThreads")}</p> : (
          <ul className="list">
            {threads.map((th) => (
              <li key={th.id}>
                <Link to={`/thread/${th.id}`} className="list-link">
                  <span className="list-title" dir="auto">{th.subject}</span>
                  <span className="list-meta"><StatusBadge status={th.status} /> {fmtDate(th.updated_at, lang)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card wide">
        <h3>{t("announcements")}</h3>
        {anns.length === 0 ? <p className="muted">{t("noAnnouncements")}</p> : anns.map((a) => (
          <article key={a.id} className="ann">
            <strong>{a.title}</strong> <span className="muted">{fmtDate(a.created_at, lang)}</span>
            <p dir="auto">{a.body}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
