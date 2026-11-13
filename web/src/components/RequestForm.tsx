import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import { COMMENT_LABEL, CourseKind } from "../kinds";
import Icon from "./Icon";

type SessionType = "lecture" | "section" | "lab";
interface Row { course: string; type: SessionType; weeks: number[] }   // several weeks per course (owner, 2026-11-13)
const WEEKS = Array.from({ length: 15 }, (_, i) => i + 1);
const TYPES: SessionType[] = ["lecture", "section", "lab"];

/** Absence (course + type + week rows) or a course request (regrade, exam excuse, exam clash, withdrawal: course rows)
 *  + one comment -> one thread. Courses are the student's registered ones (0013); the server checks them again. */
export default function RequestForm({ kind, onSent }: { kind: "absence" | CourseKind; onSent: (id?: number) => void }) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<string[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const blank = (c: string): Row => ({ course: c, type: "lecture", weeks: [] });

  useEffect(() => {
    supabase.from("student_courses").select("courses(name)").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      const names = (data ?? []).map((r: any) => r.courses?.name as string).filter(Boolean).sort();
      setCourses(names);
      // a clash needs two courses: start with two rows (0019)
      setRows(!names.length ? [] : kind === "exam_clash" ? [blank(""), blank("")] : [blank(names[0])]);   // clash: the student picks both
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
    } else if (kind === "exam_clash" && (rows.length < 2 || rows.some((r) => !r.course))) return setErr(t("clashPickBoth"));
    else if (new Set(rows.map((r) => r.course)).size !== rows.length) return setErr(t("duplicateRow"));
    setBusy(true);
    setErr("");
    const { data, error } = kind === "absence"
      ? await supabase.rpc("start_absence", { p_items: items, p_body: body.trim() })
      : await supabase.rpc("start_course_request", { p_kind: kind, p_courses: rows.map((r) => r.course), p_body: body.trim() });
    setBusy(false);
    if (error) return setErr(t("error"));          // keep what the student chose and typed
    onSent(typeof data === "number" ? data : undefined);
  }

  if (courses === null) return err ? <div className="error" role="alert">{err}</div> : <div className="skeleton" style={{ height: 180 }} />;
  if (!courses.length) return <p className="notice">{t("noRegistered")} <Link to="/my-courses">{t("navMyCourses")}</Link></p>;
  const max = kind === "absence" ? 30 : 20;
  return (
    <form onSubmit={send} className="stack">
      {kind === "exam_clash" ? (
        // one card: course A vs course B (owner, 2026-11-13)
        // two slots joined by a "same time" link; the student's registered courses fill them (owner, 2026-11-13)
        courses.length < 2 ? <p className="notice">{t("clashTwo")} <Link to="/my-courses">{t("navMyCourses")}</Link></p> : (
          <fieldset className="clash-card">
            <legend className="field-label">{t("clashPick")}</legend>
            <div className="clash-slots">
              {[0, 1].map((i) => {
                const c = rows[i]?.course;
                return (
                  <div key={i} style={{ display: "contents" }}>
                    {i === 1 && <div className="clash-link" aria-hidden="true"><span className="clash-link-ico"><Icon name="clash" size={16} /></span>{t("clashSameTime")}</div>}
                    <button type="button" className={`clash-slot${c ? " filled" : ""}`} onClick={() => c && set(i, { course: "" })}
                      aria-label={c ? `${t("removeRow")} ${c}` : t(i === 0 ? "clashCourseA" : "clashCourseB")}>
                      <span className="clash-slot-n">{i + 1}</span>
                      <span className="clash-slot-text">
                        <span className="clash-slot-label">{t(i === 0 ? "clashCourseA" : "clashCourseB")}</span>
                        {c ? <bdi className="clash-slot-name">{c}</bdi> : <span className="clash-slot-empty">{t("clashTapBelow")}</span>}
                      </span>
                      {c && <Icon name="x" size={16} />}
                    </button>
                  </div>
                );
              })}
            </div>
            <span className="field-label" id="clash-courses">{t("clashYourCourses")}</span>
            <div className="chip-pick" role="group" aria-labelledby="clash-courses">
              {courses.map((c) => {
                const at = rows.findIndex((r) => r.course === c);
                const full = rows[0]?.course && rows[1]?.course;
                return (
                  <button type="button" key={c} aria-pressed={at >= 0} disabled={at < 0 && !!full} dir="ltr"
                    onClick={() => (at >= 0 ? set(at, { course: "" }) : set(rows[0]?.course ? 1 : 0, { course: c }))}>
                    {at >= 0 && <span className="chip-n">{at + 1}</span>}{c}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )
      ) : rows.map((r, i) => (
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
                <span className="field-label" id={`week-${i}`}>{t("absenceWeeks")}{r.weeks.length ? <span className="num" dir="ltr"> · {r.weeks.join(", ")}</span> : ""}</span>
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
      {kind !== "exam_clash" && rows.length < max && (
        <button type="button" className="btn block" onClick={() => setRows((rs) => [...rs, { ...rs[rs.length - 1], weeks: [] }])}>
          <Icon name="plus" />{t("addRow")}
        </button>
      )}
      <label>{t(kind === "absence" ? "absenceComment" : COMMENT_LABEL[kind])}
        <textarea value={body} maxLength={5000} rows={4} onChange={(e) => setBody(e.target.value)} required dir="auto" />
      </label>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="sticky-actions"><button className="btn primary lg block" disabled={busy}><Icon name="send" />{t("sendRequest")}</button></div>
    </form>
  );
}
