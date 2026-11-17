import { useEffect, useState } from "react";
import Icon from "../components/Icon";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

interface Counts { students: number; devices: number; sent_today: number; sent_now: number }

/** Admin: one push to every active student with no registered course (0043). Text is the admin's own; once per student a day. */
export default function CoursesReminder() {
  const { t } = useI18n();
  const [title, setTitle] = useState(t("remindDefaultTitle"));
  const [body, setBody] = useState(t("remindDefaultBody"));
  const [c, setC] = useState<Counts | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function call(send: boolean) {
    const { data, error } = await supabase.rpc("admin_courses_reminder", { p_title: title, p_body: body, p_send: send });
    if (error) { setMsg({ ok: false, text: t("error") }); return null; }
    setC(data as Counts);
    return data as Counts;
  }
  useEffect(() => { call(false); }, []);

  async function send() {
    if (!c || !window.confirm(`${t("remindConfirm")} (${c.devices})`)) return;
    setBusy(true); setMsg(null);
    const r = await call(true);
    setBusy(false);
    if (r) setMsg({ ok: true, text: `${t("remindSent")} ${r.sent_now}` });
  }

  return (
    <section className="card wide stack">
      <h3><Icon name="bell" size={18} /> {t("remindTitle")}</h3>
      <p className="hint">{t("remindHint")}</p>
      {c && (
        <div className="stat-tiles">
          <div className="stat-tile"><span>{t("remindStudents")}</span><b className="num">{c.students}</b></div>
          <div className="stat-tile"><span>{t("remindDevices")}</span><b className="num">{c.devices}</b></div>
          <div className="stat-tile"><span>{t("remindToday")}</span><b className="num">{c.sent_today}</b></div>
        </div>
      )}
      <label>{t("remindFieldTitle")}<input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>{t("remindFieldBody")}<textarea value={body} maxLength={300} rows={3} onChange={(e) => setBody(e.target.value)} /></label>
      {msg && <div className={msg.ok ? "ok" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}
      <button className="btn primary block" onClick={send} disabled={busy || !c || !c.devices || !title.trim() || !body.trim()}>
        <Icon name="bell" />{t("remindSend")}
      </button>
    </section>
  );
}
