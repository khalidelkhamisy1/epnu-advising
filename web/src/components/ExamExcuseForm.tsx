import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import Icon from "./Icon";
import { useConfirmSend } from "./ConfirmSend";
import type { Draft } from "../draft";

// Exam excuse (0023, owner 2026-11-13): per course the exam type and date; one reason for the request.
// Medical: the form only tells the student what the report must include (official Republic-eagle stamp).
// Several excuses in one request (owner, 2026-11-14): one card per course, the course picked from a drop-down list;
// a course already in another card is greyed out, so each card is a different course.
export type ExamType = "midterm" | "practical" | "final";
export const EXAM_TYPES: { k: ExamType; label: Key }[] = [
  { k: "midterm", label: "examMidterm" }, { k: "practical", label: "examPractical" }, { k: "final", label: "examFinal" },
];
type Reason = "medical" | "other";
interface Row { course: string; type: ExamType; date: string }

const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const shift = (days: number) => iso(new Date(Date.now() + days * 864e5));

export default function ExamExcuseForm({ onSent, initial }: { onSent: (id?: number) => void; initial?: Draft }) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<string[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [reason, setReason] = useState<Reason | null>(initial?.reason ?? null);
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmSend, confirmSheet] = useConfirmSend();
  const min = shift(-180), max = shift(60);

  useEffect(() => {
    supabase.from("student_courses").select("courses(name)").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      const names = (data ?? []).map((r: any) => r.courses?.name as string).filter(Boolean).sort();
      setCourses(names);
      const prev = (initial?.excuse ?? []).filter((r) => names.includes(r.course));   // editing (0049)
      setRows(prev.length ? prev : [{ course: "", type: "midterm", date: "" }]);
    });
  }, []);

  const usedElsewhere = (c: string, i: number) => rows.some((r, j) => j !== i && r.course === c);
  // a new card starts with the exam type of the last one: excuses in one exam period usually share it
  const addCard = () => setRows((rs) => [...rs, { course: "", type: rs[rs.length - 1]?.type ?? "midterm", date: "" }]);
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!rows.length || rows.some((r) => !r.course)) return setErr(t("excusePickCourse"));
    if (rows.some((r) => !r.date)) return setErr(t("examDatePick"));
    if (rows.some((r) => r.date < min || r.date > max)) return setErr(t("examDateRange"));
    if (new Set(rows.map((r) => `${r.course}|${r.type}`)).size !== rows.length) return setErr(t("examRowRepeated"));
    if (!reason) return setErr(t("excuseReasonPick"));
    if (!body.trim()) return setErr(t(reason === "other" ? "otherReasonNeeded" : "medicalDetailsNeeded"));
    const lines = rows.map((r) => [r.course, t(EXAM_TYPES.find((x) => x.k === r.type)!.label), r.date]);
    if (!(await confirmSend({ lines, body: body.trim() }))) return;
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.rpc("start_exam_excuse", {
      p_items: rows.map((r) => ({ course: r.course, exam_type: r.type, exam_date: r.date })),
      p_reason: reason, p_body: body.trim(),
    });
    setBusy(false);
    if (error) return setErr(t("error"));          // keep what the student chose and typed
    const several = new Set(rows.map((r) => r.course)).size > 1;          // 0033: one conversation per course
    onSent(typeof data === "number" && !several ? data : undefined);
  }

  if (courses === null) return err ? <div className="error" role="alert">{err}</div> : <div className="skeleton" style={{ height: 180 }} />;
  if (!courses.length) return <p className="notice">{t("noRegistered")} <Link to="/my-courses">{t("navMyCourses")}</Link></p>;
  return (
    <form onSubmit={send} className="stack">
      <div className="callout warn" role="note">
        <Icon name="alert" size={20} />
        <p><b>{t("excuseStrongTitle")}</b> {t("excuseStrongBody")}</p>
      </div>

      {rows.map((r, i) => (
        <fieldset key={i} className="req-row excuse-card" style={{ margin: 0 }}>
          <div className="req-row-head">
            <b className="excuse-n">{t("excuseN")} {i + 1}</b>
            {rows.length > 1 && (
              <button type="button" className="icon-btn" aria-label={t("removeRow")}
                onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}><Icon name="x" size={18} /></button>
            )}
          </div>
          <label>{t("absenceCourse")}
            <select value={r.course} onChange={(e) => { set(i, { course: e.target.value }); setErr(""); }} dir="ltr" required>
              <option value="" disabled>{t("pickCourse")}</option>
              {courses.map((c) => <option key={c} value={c} disabled={usedElsewhere(c, i)}>{c}</option>)}
            </select>
          </label>
          <div className="stack" style={{ gap: 6 }}>
            <span className="field-label" id={`etype-${i}`}>{t("examType")}</span>
            <div className="segmented" role="group" aria-labelledby={`etype-${i}`}>
              {EXAM_TYPES.map((x) => (
                <button type="button" key={x.k} aria-pressed={r.type === x.k} onClick={() => set(i, { type: x.k })}>{t(x.label)}</button>
              ))}
            </div>
          </div>
          <label>{t("examDate")}
            <input type="date" dir="ltr" required min={min} max={max} value={r.date} onChange={(e) => set(i, { date: e.target.value })} />
          </label>
        </fieldset>
      ))}
      {rows.length < Math.min(courses.length, 20) && (
        <button type="button" className="btn block" onClick={addCard}><Icon name="plus" />{t("excuseAddCourse")}</button>
      )}

      <div className="stack" style={{ gap: 8 }}>
        <span className="field-label" id="reason">{t("excuseReason")}</span>
        <div className="reason-pick" role="radiogroup" aria-labelledby="reason">
          {(["medical", "other"] as Reason[]).map((x) => (
            <button type="button" key={x} role="radio" aria-checked={reason === x} className="reason-opt" onClick={() => { setReason(x); setErr(""); }}>
              <span className="reason-ico"><Icon name={x === "medical" ? "medical" : "note"} size={20} /></span>
              <span className="reason-text"><b>{t(x === "medical" ? "reasonMedical" : "reasonOther")}</b>
                <span>{t(x === "medical" ? "reasonMedicalDesc" : "reasonOtherDesc")}</span></span>
            </button>
          ))}
        </div>
      </div>

      {reason === "medical" && (
        <div className="callout danger" role="note">
          <Icon name="stamp" size={22} />
          <div>
            <p><b>{t("medicalReportTitle")}</b></p>
            <ul className="report-list">
              {(["reportItemName", "reportItemDate", "reportItemDiagnosis", "reportItemStamp"] as const).map((k) => <li key={k}>{t(k)}</li>)}
            </ul>
            <p>{t("medicalReportBody")}</p>
          </div>
        </div>
      )}

      {reason && (
        <label>{t(reason === "medical" ? "medicalDetails" : "otherReason")}
          <textarea value={body} maxLength={5000} rows={4} onChange={(e) => setBody(e.target.value)} required dir="auto"
            placeholder={t(reason === "medical" ? "medicalDetailsPh" : "otherReasonPh")} />
        </label>
      )}
      {err && <div className="error" role="alert">{err}</div>}
      <div className="sticky-actions"><button className="btn primary lg block" disabled={busy}><Icon name="send" />{t("sendRequest")}</button></div>
      {confirmSheet}
    </form>
  );
}
