import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import { EXAM_TYPES, ExamType } from "./ExamExcuseForm";
import Icon, { IconName } from "./Icon";
import { useConfirmSend } from "./ConfirmSend";
import type { Draft } from "../draft";

// Course problem (0028, owner 2026-11-14): one registered course, one problem. Reaches the group's advisors and the
// course coordinator. Missing content / explanation: lecture or section and its number. Exam: the exam type.
// Activity: a question about the course activity (coursework), the message only.
export type Issue = "missing_content" | "exam" | "explanation" | "activity";
export const ISSUES: { k: Issue; icon: IconName; label: Key; desc: Key; body: Key; ph: Key }[] = [
  { k: "missing_content", icon: "book", label: "issueMissing", desc: "issueMissingDesc", body: "issueMissingBody", ph: "issueMissingPh" },
  { k: "explanation", icon: "question", label: "issueExplain", desc: "issueExplainDesc", body: "issueExplainBody", ph: "issueExplainPh" },
  { k: "exam", icon: "examExcuse", label: "issueExam", desc: "issueExamDesc", body: "issueExamBody", ph: "issueExamPh" },
  { k: "activity", icon: "note", label: "issueActivity", desc: "issueActivityDesc", body: "issueActivityBody", ph: "issueActivityPh" },
];
type Session = "lecture" | "section";
const NUMBERS = Array.from({ length: 15 }, (_, i) => i + 1);   // same grid as the absence weeks (0029: several at once)

export default function CourseIssueForm({ onSent, initial }: { onSent: (id?: number) => void; initial?: Draft }) {
  const { t } = useI18n();
  const prev = initial?.issue;                 // editing (0049)
  const [courses, setCourses] = useState<string[] | null>(null);
  const [course, setCourse] = useState("");
  const [issue, setIssue] = useState<Issue | null>((prev?.issue as Issue) ?? null);
  const [session, setSession] = useState<Session>(prev?.session ?? "lecture");
  const [nos, setNos] = useState<number[]>(prev?.nos ?? []);
  const toggleNo = (n: number) => setNos((xs) => (xs.includes(n) ? xs.filter((x) => x !== n) : [...xs, n].sort((a, b) => a - b)));
  const [exam, setExam] = useState<ExamType>(prev?.exam ?? "midterm");
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmSend, confirmSheet] = useConfirmSend();
  const needsSession = issue === "missing_content" || issue === "explanation";

  useEffect(() => {
    supabase.from("student_courses").select("courses(name)").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      const names = (data ?? []).map((r: any) => r.courses?.name as string).filter(Boolean).sort();
      setCourses(names);
      setCourse(prev && names.includes(prev.course) ? prev.course : names[0] ?? "");
    });
  }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!issue) return setErr(t("issuePick"));
    if (needsSession && !nos.length) return setErr(t("issueNumberPick"));
    if (!body.trim()) return setErr(t("issueBodyNeeded"));
    const what = t(ISSUES.find((x) => x.k === issue)!.label);
    if (!(await confirmSend({ lines: [[course, what]], body: body.trim() }))) return;
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.rpc("start_course_issue", {
      p_course: course, p_issue: issue,
      p_session_type: needsSession ? session : null, p_session_nos: needsSession ? nos : null,
      p_exam_type: issue === "exam" ? exam : null, p_body: body.trim(),
    });
    setBusy(false);
    if (error) return setErr(t("error"));          // keep what the student chose and typed
    onSent(typeof data === "number" ? data : undefined);
  }

  if (courses === null) return err ? <div className="error" role="alert">{err}</div> : <div className="skeleton" style={{ height: 180 }} />;
  if (!courses.length) return <p className="notice">{t("noRegistered")} <Link to="/my-courses">{t("navMyCourses")}</Link></p>;
  const cur = ISSUES.find((x) => x.k === issue);
  return (
    <form onSubmit={send} className="stack">
      <p className="hint">{t("issueWho")}</p>
      <label>{t("absenceCourse")}
        <select value={course} onChange={(e) => setCourse(e.target.value)} dir="ltr">
          {courses.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>

      <div className="stack" style={{ gap: 8 }}>
        <span className="field-label" id="issue">{t("issueWhat")}</span>
        <div className="reason-pick issue-pick" role="radiogroup" aria-labelledby="issue">
          {ISSUES.map((x) => (
            <button type="button" key={x.k} role="radio" aria-checked={issue === x.k} className="reason-opt" onClick={() => { setIssue(x.k); setErr(""); }}>
              <span className="reason-ico"><Icon name={x.icon} size={20} /></span>
              <span className="reason-text"><b>{t(x.label)}</b><span>{t(x.desc)}</span></span>
            </button>
          ))}
        </div>
      </div>

      {needsSession && (
        <>
          <div className="stack" style={{ gap: 6 }}>
            <span className="field-label" id="sess">{t("issueIn")}</span>
            <div className="segmented" role="group" aria-labelledby="sess">
              {(["lecture", "section"] as Session[]).map((s) => (
                <button type="button" key={s} aria-pressed={session === s} onClick={() => setSession(s)}>{t(s === "lecture" ? "lecture" : "sectionType")}</button>
              ))}
            </div>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <span className="field-label" id="nos">{t(session === "lecture" ? "issueLectureNos" : "issueSectionNos")}
              {nos.length ? <span className="num"> · <bdi dir="ltr">{nos.join(", ")}</bdi></span> : ""}</span>
            <span className="hint">{t(session === "lecture" ? "issueLecturesHint" : "issueSectionsHint")}</span>
            <div className="week-grid" role="group" aria-labelledby="nos">
              {NUMBERS.map((n) => <button type="button" key={n} aria-pressed={nos.includes(n)} onClick={() => toggleNo(n)}>{n}</button>)}
            </div>
          </div>
        </>
      )}

      {issue === "exam" && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="field-label" id="etype">{t("examType")}</span>
          <div className="segmented" role="group" aria-labelledby="etype">
            {EXAM_TYPES.map((x) => (
              <button type="button" key={x.k} aria-pressed={exam === x.k} onClick={() => setExam(x.k)}>{t(x.label)}</button>
            ))}
          </div>
        </div>
      )}

      {cur && (
        <label>{t(cur.body)}
          <textarea value={body} maxLength={4800} rows={5} onChange={(e) => setBody(e.target.value)} required dir="auto" placeholder={t(cur.ph)} />
        </label>
      )}
      {err && <div className="error" role="alert">{err}</div>}
      <div className="sticky-actions"><button className="btn primary lg block" disabled={busy}><Icon name="send" />{t("sendRequest")}</button></div>
      {confirmSheet}
    </form>
  );
}
