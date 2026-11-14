import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import Icon from "./Icon";

// Exam excuse (0023, owner 2026-11-13): per course the exam type and date; one reason for the request.
// Medical: the form only tells the student what the report must include (official Republic-eagle stamp).
// Courses (owner, 2026-11-14): tap the courses as chips; each picked course gets its own card (exam type + date),
// and a card can be repeated for a second exam of the same course.
export type ExamType = "midterm" | "practical" | "final";
export const EXAM_TYPES: { k: ExamType; label: Key }[] = [
  { k: "midterm", label: "examMidterm" }, { k: "practical", label: "examPractical" }, { k: "final", label: "examFinal" },
];
type Reason = "medical" | "other";
interface Row { course: string; type: ExamType; date: string }

const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const shift = (days: number) => iso(new Date(Date.now() + days * 864e5));

export default function ExamExcuseForm({ onSent }: { onSent: (id?: number) => void }) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<string[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [reason, setReason] = useState<Reason | null>(null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const min = shift(-180), max = shift(60);

  useEffect(() => {
    supabase.from("student_courses").select("courses(name)").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      const names = (data ?? []).map((r: any) => r.courses?.name as string).filter(Boolean).sort();
      setCourses(names);
      setRows([]);
    });
  }, []);

  const picked = (c: string) => rows.some((r) => r.course === c);
  // a new card starts with the exam type of the last card: several courses missed in one exam period share it
  const toggleCourse = (c: string) => {
    setErr("");
    setRows((rs) => (rs.some((r) => r.course === c) ? rs.filter((r) => r.course !== c)
      : [...rs, { course: c, type: rs[rs.length - 1]?.type ?? "midterm", date: "" }]));
  };
  const addExam = (i: number) => setRows((rs) => {
    const used = rs.filter((r) => r.course === rs[i].course).map((r) => r.type);
    const type = EXAM_TYPES.find((x) => !used.includes(x.k))?.k;
    return type ? [...rs.slice(0, i + 1), { course: rs[i].course, type, date: "" }, ...rs.slice(i + 1)] : rs;
  });
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!rows.length) return setErr(t("excusePickCourse"));
    if (rows.some((r) => !r.date)) return setErr(t("examDatePick"));
    if (rows.some((r) => r.date < min || r.date > max)) return setErr(t("examDateRange"));
    if (new Set(rows.map((r) => `${r.course}|${r.type}`)).size !== rows.length) return setErr(t("examRowRepeated"));
    if (!reason) return setErr(t("excuseReasonPick"));
    if (!body.trim()) return setErr(t(reason === "other" ? "otherReasonNeeded" : "medicalDetailsNeeded"));
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.rpc("start_exam_excuse", {
      p_items: rows.map((r) => ({ course: r.course, exam_type: r.type, exam_date: r.date })),
      p_reason: reason, p_body: body.trim(),
    });
    setBusy(false);
    if (error) return setErr(t("error"));          // keep what the student chose and typed
    onSent(typeof data === "number" ? data : undefined);
  }

  if (courses === null) return err ? <div className="error" role="alert">{err}</div> : <div className="skeleton" style={{ height: 180 }} />;
  if (!courses.length) return <p className="notice">{t("noRegistered")} <Link to="/my-courses">{t("navMyCourses")}</Link></p>;
  return (
    <form onSubmit={send} className="stack">
      <div className="callout warn" role="note">
        <Icon name="alert" size={20} />
        <p><b>{t("excuseStrongTitle")}</b> {t("excuseStrongBody")}</p>
      </div>

      <div className="stack" style={{ gap: 6 }}>
        <span className="field-label" id="ex-courses">{t("excuseCourses")}
          {rows.length > 0 && <span className="num"> · {new Set(rows.map((r) => r.course)).size}</span>}</span>
        <span className="hint">{t("excuseCoursesHint")}</span>
        <div className="chips wrap course-chips" role="group" aria-labelledby="ex-courses">
          {courses.map((c) => (
            <button type="button" key={c} className="chip" aria-pressed={picked(c)} onClick={() => toggleCourse(c)}>
              {picked(c) && <Icon name="check" size={16} />}<bdi dir="ltr">{c}</bdi>
            </button>
          ))}
        </div>
      </div>

      {rows.map((r, i) => {
        const nth = rows.slice(0, i).filter((x) => x.course === r.course).length;     // 0 = first exam of this course
        const more = rows.filter((x) => x.course === r.course).length < EXAM_TYPES.length;
        const lastOfCourse = !rows.slice(i + 1).some((x) => x.course === r.course);
        return (
          <fieldset key={`${r.course}|${i}`} className="req-row excuse-card" style={{ margin: 0 }}>
            <div className="req-row-head">
              <b className="excuse-course"><bdi>{r.course}</bdi></b>
              {nth > 0 && <span className="badge closed">{t("excuseAnotherExam")}</span>}
              <button type="button" className="icon-btn" aria-label={t("removeRow")}
                onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}><Icon name="x" size={18} /></button>
            </div>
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
            {more && lastOfCourse && (
              <button type="button" className="btn ghost small" style={{ alignSelf: "flex-start" }} onClick={() => addExam(i)}>
                <Icon name="plus" size={16} />{t("excuseAddExam")}
              </button>
            )}
          </fieldset>
        );
      })}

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
    </form>
  );
}
