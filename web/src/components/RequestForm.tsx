import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import { COMMENT_LABEL, CourseKind } from "../kinds";
import Icon from "./Icon";
import { useConfirmSend } from "./ConfirmSend";
import type { Draft } from "../draft";

type SessionType = "lecture" | "section" | "lab";
interface Row { course: string; type: SessionType; weeks: number[] }   // several weeks per course (owner, 2026-11-13)
const WEEKS = Array.from({ length: 15 }, (_, i) => i + 1);
const TYPES: SessionType[] = ["lecture", "section", "lab"];

/** Absence (course + type + week rows) or a plain course request (withdrawal; old regrade): course rows.
 *  Exam excuse and exam clash have their own forms (ExamExcuseForm, ExamClashForm).
 *  + one comment -> one thread. Courses are the student's registered ones (0013); the server checks them again. */
export default function RequestForm({ kind, onSent, initial }: { kind: "absence" | CourseKind; onSent: (id?: number) => void; initial?: Draft }) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<string[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmSend, confirmSheet] = useConfirmSend();
  const blank = (c: string): Row => ({ course: c, type: "lecture", weeks: [] });

  useEffect(() => {
    supabase.from("student_courses").select("courses(name)").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      const names = (data ?? []).map((r: any) => r.courses?.name as string).filter(Boolean).sort();
      setCourses(names);
      // editing (0049): the rows the student sent, for courses still registered
      const prev: Row[] = kind === "absence"
        ? (initial?.absence ?? []).filter((r) => names.includes(r.course)).map((r) => ({ ...r }))
        : (initial?.courses ?? []).filter((c) => names.includes(c)).map(blank);
      setRows(prev.length ? prev : names.length ? [blank(names[0])] : []);
    });
  }, [kind]);

  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const toggleWeek = (i: number, w: number) =>
    setRows((rs) => rs.map((r, j) => (j !== i ? r : { ...r, weeks: r.weeks.includes(w) ? r.weeks.filter((x) => x !== w) : [...r.weeks, w].sort((a, b) => a - b) })));
  // the server stores one (course, type, week) item per week
  const items = rows.flatMap((r) => r.weeks.map((week) => ({ course: r.course, type: r.type, week })));

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!rows.length || !body.trim()) return;
    if (kind === "absence") {
      if (rows.some((r) => !r.weeks.length)) return setErr(t("weekPick"));
      if (new Set(items.map((x) => `${x.course}|${x.type}|${x.week}`)).size !== items.length) return setErr(t("duplicateRow"));
      if (items.length > 30) return setErr(t("tooManyAbsences"));
    } else if (new Set(rows.map((r) => r.course)).size !== rows.length) return setErr(t("duplicateRow"));
    const lines = rows.map((r) => kind === "absence"
      ? [r.course, t(r.type === "section" ? "sectionType" : (r.type as Key)), `${t("absenceWeeks")}:`, r.weeks.join(", ")]
      : [r.course]);
    if (!(await confirmSend({ lines, body: body.trim() }))) return;
    setBusy(true);
    setErr("");
    const { data, error } = kind === "absence"
      ? await supabase.rpc("start_absence", { p_items: items, p_body: body.trim() })
      : await supabase.rpc("start_course_request", { p_kind: kind, p_courses: rows.map((r) => r.course), p_body: body.trim() });
    setBusy(false);
    if (error) return setErr(t("error"));          // keep what the student chose and typed
    // 0033: an absence in several courses becomes one conversation per course -> show the list
    const several = kind === "absence" && new Set(items.map((x) => x.course)).size > 1;
    onSent(typeof data === "number" && !several ? data : undefined);
  }

  if (courses === null) return err ? <div className="error" role="alert">{err}</div> : <div className="skeleton" style={{ height: 180 }} />;
  if (!courses.length) return <p className="notice">{t("noRegistered")} <Link to="/my-courses">{t("navMyCourses")}</Link></p>;
  const max = kind === "absence" ? 30 : 20;
  return (
    <form onSubmit={send} className="stack">
      {rows.map((r, i) => (
        <fieldset key={i} className="req-row" style={{ margin: 0 }}>
          <div className="req-row-head">
            <b>{t("rowN")} {i + 1}</b>
            {rows.length > 1 && (
              <button type="button" className="btn ghost small" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                <Icon name="x" size={16} />{t("removeRow")}
              </button>
            )}
          </div>
          <label>{t("absenceCourse")}
            <select value={r.course} onChange={(e) => set(i, { course: e.target.value })} dir="ltr">
              {courses.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          {kind === "absence" && (
            <>
              <div className="stack" style={{ gap: 6 }}>
                <span className="field-label" id={`type-${i}`}>{t("absenceType")}</span>
                <div className="segmented" role="group" aria-labelledby={`type-${i}`}>
                  {TYPES.map((ty) => (
                    <button type="button" key={ty} aria-pressed={r.type === ty} onClick={() => set(i, { type: ty })}>{t(ty === "section" ? "sectionType" : (ty as Key))}</button>
                  ))}
                </div>
              </div>
              <div className="stack" style={{ gap: 6 }}>
                <span className="field-label" id={`week-${i}`}>{t("absenceWeeks")}{r.weeks.length ? <span className="num"> · <bdi dir="ltr">{r.weeks.join(", ")}</bdi></span> : ""}</span>
                <span className="hint">{t("weeksHint")}</span>
                <div className="week-grid" role="group" aria-labelledby={`week-${i}`}>
                  {WEEKS.map((w) => (
                    <button type="button" key={w} aria-pressed={r.weeks.includes(w)} onClick={() => toggleWeek(i, w)}>{w}</button>
                  ))}
                </div>
              </div>
            </>
          )}
        </fieldset>
      ))}
      {rows.length < max && (
        <button type="button" className="btn block" onClick={() => setRows((rs) => [...rs, { ...rs[rs.length - 1], weeks: [] }])}>
          <Icon name="plus" />{t("addRow")}
        </button>
      )}
      <label>{t(kind === "absence" ? "absenceComment" : COMMENT_LABEL[kind])}
        <textarea value={body} maxLength={5000} rows={4} onChange={(e) => setBody(e.target.value)} required dir="auto" />
      </label>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="sticky-actions"><button className="btn primary lg block" disabled={busy}><Icon name="send" />{t("sendRequest")}</button></div>
      {confirmSheet}
    </form>
  );
}
