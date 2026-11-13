import { FormEvent, useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

// Admin only (RLS: student_private is readable by the admin alone). This is the one place national_id / phone appear.
interface Row { id: string; name: string | null; email: string | null; cohort: string; group_code: string | null; active: boolean }
interface Priv { national_id: string | null; phone: string | null }

export default function AdminStudents() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [sel, setSel] = useState<Row | null>(null);
  const [priv, setPriv] = useState<Priv | null>(null);
  const [groups, setGroups] = useState<string[]>([]);
  const [target, setTarget] = useState("");
  const [newPw, setNewPw] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [staffLogin, setStaffLogin] = useState("");

  useEffect(() => {
    supabase.from("groups").select("code").order("code").then(({ data }) => setGroups(((data as { code: string }[]) ?? []).map((g) => g.code)));
  }, []);

  useEffect(() => {
    const k = q.trim();
    if (k.length < 2) return setRows([]);
    const timer = setTimeout(async () => {
      const safe = k.replace(/[%,()]/g, "");
      const { data } = await supabase.from("students").select("id, name, email, cohort, group_code, active")
        .or(`id.ilike.%${safe}%,name.ilike.%${safe}%`).order("id").limit(50);
      setRows((data as Row[]) ?? []);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  async function open(r: Row) {
    setSel(r);
    setTarget(r.group_code ?? "");
    setMsg(null);
    const { data } = await supabase.from("student_private").select("national_id, phone").eq("student_id", r.id).maybeSingle();
    setPriv((data as Priv) ?? null);
  }

  async function refresh(id: string) {
    const { data } = await supabase.from("students").select("id, name, email, cohort, group_code, active").eq("id", id).maybeSingle();
    if (data) {
      setSel(data as Row);
      setRows((rs) => rs.map((x) => (x.id === id ? (data as Row) : x)));
    }
  }

  const done = (error: unknown, okText = t("saved")) => setMsg(error ? { ok: false, text: t("error") } : { ok: true, text: okText });

  async function move() {
    if (!sel || !target || target === sel.group_code) return;
    const { error } = await supabase.from("students").update({ group_code: target }).eq("id", sel.id);
    done(error);
    refresh(sel.id);
  }

  async function toggleActive() {
    if (!sel) return;
    if (!window.confirm(sel.active ? t("deactivate") + "?" : t("activate") + "?")) return;
    const { error } = await supabase.rpc("admin_set_student_active", { p_student_id: sel.id, p_active: !sel.active });
    done(error);
    refresh(sel.id);
  }

  async function reset(login: string, password: string | null) {
    const { error } = await supabase.rpc("admin_reset_password", { p_login: login, p_password: password });
    done(error, t("resetDone"));
    setNewPw("");
  }

  async function resetStaff(e: FormEvent) {
    e.preventDefault();
    if (newPw.length < 8) return setMsg({ ok: false, text: t("tooShort") });
    await reset(staffLogin, newPw);
  }

  return (
    <div className="grid">
      <section className="card">
        <h3>{t("adminStudents")}</h3>
        <input className="search" placeholder={t("search")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        {q.trim().length < 2 ? <p className="hint">{t("typeToSearch")}</p> : (
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id}>
                <button className={`list-link linklike${r.active ? "" : " inactive"}`} onClick={() => open(r)}>
                  <span className="list-title"><span dir="ltr">{r.id}</span> · {r.name ?? "—"}</span>
                  <span className="list-meta">{r.group_code}{!r.active && <> · {t("inactive")}</>}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        {!sel ? (
          <form onSubmit={resetStaff} className="stack">
            <h3>{t("resetTo")}</h3>
            <label>{t("staffLogin")}<input value={staffLogin} onChange={(e) => setStaffLogin(e.target.value)} dir="ltr" required /></label>
            <label>{t("newPassword")}<input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} dir="ltr" autoComplete="new-password" /></label>
            <button className="btn primary">{t("resetTo")}</button>
            {msg && <div className={msg.ok ? "ok" : "error"} role="alert">{msg.text}</div>}
          </form>
        ) : (
          <div className="stack">
            <div className="row between">
              <h3>{sel.name ?? sel.id}</h3>
              <button className="btn ghost small" onClick={() => { setSel(null); setMsg(null); }}>{t("back")}</button>
            </div>
            <table className="table"><tbody>
              <tr><th>ID</th><td dir="ltr">{sel.id}</td></tr>
              <tr><th>{t("group")}</th><td>{sel.group_code} · {sel.cohort}</td></tr>
              <tr><th>Email</th><td dir="ltr">{sel.email ?? "—"}</td></tr>
              <tr><th>{t("nationalId")}</th><td dir="ltr">{priv?.national_id ?? "—"}</td></tr>
              <tr><th>{t("mobile")}</th><td dir="ltr">{priv?.phone ?? "—"}</td></tr>
              <tr><th>{t("active")}</th><td>{sel.active ? t("active") : t("inactive")}</td></tr>
            </tbody></table>
            <div className="row">
              <label className="grow">{t("moveTo")}
                <select value={target} onChange={(e) => setTarget(e.target.value)}>{groups.map((g) => <option key={g}>{g}</option>)}</select>
              </label>
              <button className="btn ghost" onClick={move} disabled={target === sel.group_code}>{t("move")}</button>
            </div>
            <div className="row">
              <button className="btn ghost" onClick={toggleActive}>{sel.active ? t("deactivate") : t("activate")}</button>
              <button className="btn ghost" disabled={!priv?.national_id}
                onClick={() => window.confirm(t("resetToNid") + "?") && reset(sel.id, null)}>{t("resetToNid")}</button>
            </div>
            {msg && <div className={msg.ok ? "ok" : "error"} role="alert">{msg.text}</div>}
          </div>
        )}
      </section>
    </div>
  );
}
