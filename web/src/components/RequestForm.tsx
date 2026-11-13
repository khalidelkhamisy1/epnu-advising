import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { supabase } from "../supabase";

type SessionType = "lecture" | "section" | "lab";
interface Row { course: string; type: SessionType; week: number }
const WEEKS = Array.from({ length: 15 }, (_, i) => i + 1);
const TYPES: SessionType[] = ["lecture", "section", "lab"];

/** Absence (course + type + week rows) or midterm regrade (course rows) + one comment -> one thread.
 *  Courses are the student's registered ones (0013); the server checks them again. */
export default function RequestForm({ kind, onSent }: { kind: "absence" | "regrade"; onSent: () => void }) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<string[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fresh = (names: string[]): Row[] => (names.length ? [{ course: names[0], type: "lecture", week: 1 }] : []);

  useEffect(() => {
    setErr("");
    supabase.from("student_courses").select("courses(name)").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      const names = (data ?? []).map((r: any) => r.courses?.name as string).filter(Boolean).sort();
      setCourses(names);
      setRows(fresh(names));
    });
  }, [kind]);

  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const key = (r: Row) => (kind === "absence" ? `${r.course}|${r.type}|${r.week}` : r.course);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!rows.length || !body.trim()) return;
    if (new Set(rows.map(key)).size !== rows.length) return setErr(t("duplicateRow"));
    setBusy(true);
    setErr("");
    const { error } = kind === "absence"
      ? await supabase.rpc("start_absence", { p_items: rows, p_body: body.trim() })
      : await supabase.rpc("start_regrade", { p_courses: rows.map((r) => r.course), p_body: body.trim() });
    if (error) setErr(t("error"));          // keep what the student chose and typed
    else {
      setBody("");
      setRows(fresh(courses ?? []));
      onSent();
    }
    setBusy(false);
  }

  if (courses === null) return err ? <div className="error" role="alert">{err}</div> : <p className="muted">{t("loading")}</p>;
  if (!courses.length) return <p className="muted">{t("noRegistered")} <Link to="/my-courses">{t("navMyCourses")}</Link></p>;
  const max = kind === "absence" ? 30 : 20;
  return (
    <form onSubmit={send} className="stack">
      {rows.map((r, i) => (
        <div key={i} className={`absence-row${kind === "regrade" ? " single" : ""}`}>
          <label>{t("absenceCourse")}
            <select value={r.course} onChange={(e) => set(i, { course: e.target.value })}>
              {courses.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          {kind === "absence" && (
            <>
              <label>{t("absenceType")}
                <select value={r.type} onChange={(e) => set(i, { type: e.target.value as SessionType })}>
                  {TYPES.map((ty) => <option key={ty} value={ty}>{t(ty)}</option>)}
                </select>
              </label>
              <label>{t("absenceWeek")}
                <select value={r.week} onChange={(e) => set(i, { week: Number(e.target.value) })}>
                  {WEEKS.map((w) => <option key={w} value={w}>{w}</option>)}
                </select>
              </label>
            </>
          )}
          {rows.length > 1 && (
            <button type="button" className="btn ghost small" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
              {t("removeRow")}
            </button>
          )}
        </div>
      ))}
      {rows.length < max && (
        <button type="button" className="btn ghost small"
          onClick={() => setRows((rs) => [...rs, { ...rs[rs.length - 1] }])}>{t("addRow")}</button>
      )}
      <label>{t(kind === "absence" ? "absenceComment" : "regradeComment")}
        <textarea value={body} maxLength={5000} rows={3} onChange={(e) => setBody(e.target.value)} required dir="auto" />
      </label>
      {err && <div className="error" role="alert">{err}</div>}
      <button className="btn primary" disabled={busy}>{t("send")}</button>
    </form>
  );
}
