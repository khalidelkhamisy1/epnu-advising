import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { fmtDate, useI18n } from "../i18n";
import { myGroupCodes, supabase } from "../supabase";

interface Stu { id: string; name: string | null; email: string | null; group_code: string; active: boolean }
interface Ann { id: number; group_code: string; title: string; body: string; created_at: string; author: string }

// Scoped to this advisor's own groups via myGroupCodes(staff_name); the admin's RLS sees every group.
export default function AdvisorGroup() {
  const { t, lang } = useI18n();
  const { session, profile } = useAuth();
  const [students, setStudents] = useState<Stu[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [anns, setAnns] = useState<Ann[]>([]);
  const [q, setQ] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [group, setGroup] = useState("");
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [err, setErr] = useState("");

  async function load() {
    const gs = await myGroupCodes(profile?.staff_name);
    const [s, a] = await Promise.all([
      supabase.from("students").select("id, name, email, group_code, active").in("group_code", gs).order("id"),
      supabase.from("announcements").select("*").in("group_code", gs).order("created_at", { ascending: false }).limit(20),
    ]);
    if (s.error || a.error) return setState("error");
    const list = (s.data as Stu[]) ?? [];
    setStudents(list);
    setGroups(gs);
    setGroup((g) => g || gs[0] || "");
    setAnns((a.data as Ann[]) ?? []);
    setState("ok");
  }
  useEffect(() => { load(); }, [profile?.staff_name]);

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? students.filter((s) => s.id.toLowerCase().includes(k) || (s.name ?? "").toLowerCase().includes(k)) : students;
  }, [q, students]);

  async function postAnn(e: FormEvent) {
    e.preventDefault();
    setErr("");
    const { error } = await supabase.from("announcements").insert({ group_code: group, title: title.trim(), body: body.trim() });
    if (error) return setErr(t("error"));
    setTitle("");
    setBody("");
    load();
  }

  async function delAnn(id: number) {
    if (!window.confirm(t("confirmDelete"))) return;
    const { error } = await supabase.from("announcements").delete().eq("id", id);
    if (error) setErr(t("error"));
    load();
  }

  if (state === "loading") return <div className="card">{t("loading")}</div>;
  if (state === "error") return <div className="card stack"><div className="error" role="alert">{t("error")}</div>
    <button className="btn primary" onClick={load}>{t("retry")}</button></div>;

  return (
    <div className="grid">
      <section className="card wide">
        <div className="thread-head">
          <h2>{t("students")} · {groups.join(", ")} <span className="muted">({students.length})</span></h2>
          <input className="search" placeholder={t("search")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>ID</th><th>{t("students")}</th><th>Email</th></tr></thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id} className={s.active ? "" : "inactive"}>
                  <td dir="ltr"><Link to={`/group/${s.id}`}>{s.id}</Link></td>
                  <td><Link to={`/group/${s.id}`}>{s.name ?? "—"}</Link></td>
                  <td dir="ltr" className="muted">{s.email ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h3>{t("newAnnouncement")}</h3>
        <form onSubmit={postAnn} className="stack">
          {groups.length > 1 && (
            <label>{t("group")}
              <select value={group} onChange={(e) => setGroup(e.target.value)}>
                {groups.map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
          )}
          <label>{t("title")}<input value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} /></label>
          <label>{t("message")}<textarea value={body} maxLength={5000} rows={4} required onChange={(e) => setBody(e.target.value)} /></label>
          {err && <div className="error" role="alert">{err}</div>}
          <button className="btn primary" disabled={!group}>{t("post")}</button>
        </form>
      </section>

      <section className="card">
        <h3>{t("announcements")}</h3>
        {anns.length === 0 ? <p className="muted">{t("noAnnouncements")}</p> : anns.map((a) => (
          <article key={a.id} className="ann">
            <div className="row between">
              <strong dir="auto">{a.title}</strong>
              {a.author === session?.user.id && <button className="btn ghost small" onClick={() => delAnn(a.id)}>{t("delete")}</button>}
            </div>
            <span className="muted">{a.group_code} · {fmtDate(a.created_at, lang)}</span>
            <p dir="auto">{a.body}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
