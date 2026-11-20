import { useEffect, useState } from "react";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import Icon from "./Icon";

type Via = "coordinator" | "attendance" | "section";
interface Option { course: string; via: Via; staff: string }
const VIAS: { k: Via; label: Key }[] = [
  { k: "coordinator", label: "roleCoordinator" }, { k: "attendance", label: "roleAttendance" }, { k: "section", label: "roleSection" },
];

/** 0048: the group advisor (or admin) forwards a request: pick the course, then the role, then the person if several
 *  hold that duty. The server checks the duty again and replaces whoever the request reached before. */
export default function ForwardSheet({ threadId, course: start, onClose, onDone }:
  { threadId: number; course?: string; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const [opts, setOpts] = useState<Option[] | null>(null);
  const [course, setCourse] = useState("");
  const [via, setVia] = useState<Via | "">("");
  const [staff, setStaff] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("forward_options").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      const list = (data as Option[]) ?? [];
      setOpts(list);
      if (start && list.some((o) => o.course === start)) setCourse(start);
    });
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, []);

  const courses = [...new Set((opts ?? []).map((o) => o.course))];
  const forCourse = (opts ?? []).filter((o) => o.course === course);
  const people = forCourse.filter((o) => o.via === via).map((o) => o.staff);
  const pickCourse = (c: string) => { setCourse(c); setVia(""); setStaff(""); };
  const pickVia = (v: Via) => {
    setVia(v);
    const ps = forCourse.filter((o) => o.via === v).map((o) => o.staff);
    setStaff(ps.length === 1 ? ps[0] : "");
  };

  async function send() {
    if (!course || !via || !staff) return;
    setBusy(true);
    setErr("");
    const { error } = await supabase.rpc("forward_thread", { p_thread_id: threadId, p_course: course, p_via: via, p_staff: staff });
    setBusy(false);
    if (error) return setErr(t("error"));
    onDone();
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="install-sheet confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="fwd-title" onClick={(e) => e.stopPropagation()}>
        <span className="gate-hero"><Icon name="forward" size={28} /></span>
        <h2 id="fwd-title">{t("forwardTitle")}</h2>
        <p className="muted">{t("forwardHint")}</p>
        {opts === null ? (err ? <div className="error" role="alert">{err}</div> : <div className="skeleton" style={{ height: 120, width: "100%" }} />) : (
          <div className="stack" style={{ width: "100%" }}>
            <label>{t("absenceCourse")}
              <select value={course} onChange={(e) => pickCourse(e.target.value)} dir="ltr">
                <option value="">{t("forwardPickCourse")}</option>
                {courses.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            {course && (
              <div className="stack" style={{ gap: 6 }}>
                <span className="field-label" id="fwd-via">{t("forwardTo")}</span>
                <div className="segmented" role="group" aria-labelledby="fwd-via">
                  {VIAS.map((v) => (
                    <button type="button" key={v.k} aria-pressed={via === v.k} disabled={!forCourse.some((o) => o.via === v.k)}
                      onClick={() => pickVia(v.k)}>{t(v.label)}</button>
                  ))}
                </div>
              </div>
            )}
            {via && people.length > 1 && (
              <div className="chips wrap" role="group" aria-label={t("forwardPerson")}>
                {people.map((p) => <button type="button" key={p} className="chip" aria-pressed={staff === p} onClick={() => setStaff(p)}><bdi dir="ltr">{p}</bdi></button>)}
              </div>
            )}
            {via && people.length === 1 && <p className="notice"><bdi dir="ltr">{people[0]}</bdi></p>}
            {err && <div className="error" role="alert">{err}</div>}
          </div>
        )}
        <div className="install-actions">
          <button className="btn primary lg block" disabled={busy || !staff} onClick={send}><Icon name="forward" />{t("forwardSend")}</button>
          <button className="btn ghost block" onClick={onClose}>{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
