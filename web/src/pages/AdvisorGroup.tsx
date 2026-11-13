import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { useAuth } from "../auth";
import { fmtDate, useI18n } from "../i18n";
import { myGroupCodes, supabase } from "../supabase";

interface Stu { id: string; name: string | null; group_code: string; active: boolean }
interface Ann { id: number; group_code: string; title: string; body: string; created_at: string; author: string }

// Scoped to this advisor's own groups via myGroupCodes(staff_name); the admin's RLS sees every group.
export default function AdvisorGroup() {
  const { t, lang } = useI18n();
  const { session, profile } = useAuth();
  const [students, setStudents] = useState<Stu[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [anns, setAnns] = useState<Ann[]>([]);
  const [q, setQ] = useState("");
  const [flags, setFlags] = useState<Map<string, string | null>>(new Map());   // follow-up flags (0019)
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [group, setGroup] = useState("");
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [err, setErr] = useState("");

  async function load() {
    const gs = await myGroupCodes(profile?.staff_name);
    const [s, a, f] = await Promise.all([
      supabase.from("students").select("id, name, group_code, active").in("group_code", gs).order("id"),
      supabase.from("announcements").select("*").in("group_code", gs).order("created_at", { ascending: false }).limit(20),
      supabase.from("student_flags").select("student_id, note"),
    ]);
    if (!f.error) setFlags(new Map(((f.data as { student_id: string; note: string | null }[]) ?? []).map((r) => [r.student_id, r.note])));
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
    const base = onlyFlagged ? students.filter((s) => flags.has(s.id)) : students;
    return k ? base.filter((s) => s.id.toLowerCase().includes(k) || (s.name ?? "").toLowerCase().includes(k)) : base;
  }, [q, students, flags, onlyFlagged]);
  const flaggedHere = useMemo(() => students.filter((s) => flags.has(s.id)).length, [students, flags]);   // only my listed students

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
        <div className="section-head">
          <h2>{t("students")} <span className="muted num">({students.length})</span></h2>
          <span className="muted" dir="ltr">{groups.join(" · ")}</span>
        </div>
        <div className="search-field">
          <span className="ico"><Icon name="search" size={18} /></span>
          <input type="search" placeholder={t("search")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {flaggedHere > 0 && (
          <div className="chips"><button className="chip" aria-pressed={onlyFlagged} onClick={() => setOnlyFlagged((v) => !v)}>
            <Icon name="flag" size={16} />{t("needsFollowUp")} ({flaggedHere})</button></div>
        )}
        {shown.length === 0 ? <p className="muted">{t("notFound")}</p> : (
          <ul className="list student-list">
            {shown.map((s) => (
              <li key={s.id} className={s.active ? "" : "inactive"}>
                <Link to={`/group/${s.id}`} className="list-link">
                  <div className="list-main">
                    <span className="list-title wrap" dir="auto">{s.name ?? "—"}</span>
                    <span className="list-sub"><span dir="ltr" className="num">{s.id}</span>
                      {groups.length > 1 && <> · <span dir="ltr">{s.group_code}</span></>}</span>
                    {flags.has(s.id) && <span className="badge late flag-badge" title={flags.get(s.id) ?? ""}><Icon name="flag" size={14} />{t("needsFollowUp")}</span>}
                  </div>
                  <Icon name="chevron" size={18} className="chev" />
                </Link>
              </li>
            ))}
          </ul>
        )}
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
