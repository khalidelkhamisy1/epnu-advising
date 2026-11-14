import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import { EXAM_TYPES, ExamType } from "./ExamExcuseForm";
import Icon, { IconName } from "./Icon";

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
const NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1);

export default function CourseIssueForm({ onSent }: { onSent: (id?: number) => void }) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<string[] | null>(null);
  const [course, setCourse] = useState("");
  const [issue, setIssue] = useState<Issue | null>(null);
  const [session, setSession] = useState<Session>("lecture");
  const [no, setNo] = useState(0);
  const [exam, setExam] = useState<ExamType>("midterm");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const needsSession = issue === "missing_content" || issue === "explanation";

  useEffect(() => {
    supabase.from("student_courses").select("courses(name)").then(({ data, error }) => {
      if (error) return setErr(t("error"));
      const names = (data ?? []).map((r: any) => r.courses?.name as string).filter(Boolean).sort();
      setCourses(names);
      setCourse(names[0] ?? "");
    });
  }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!issue) return setErr(t("issuePick"));
    if (needsSession && !no) return setErr(t("issueNumberPick"));
    if (!body.trim()) return setErr(t("issueBodyNeeded"));
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.rpc("start_course_issue", {
      p_course: course, p_issue: issue,
      p_session_type: needsSession ? session : null, p_session_no: needsSession ? no : null,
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
        <div className="issue-where">
          <div className="stack" style={{ gap: 6 }}>
            <span className="field-label" id="sess">{t("issueIn")}</span>
            <div className="segmented" role="group" aria-labelledby="sess">
              {(["lecture", "section"] as Session[]).map((s) => (
                <button type="button" key={s} aria-pressed={session === s} onClick={() => setSession(s)}>{t(s === "lecture" ? "lecture" : "sectionType")}</button>
              ))}
            </div>
          </div>
          <label>{t(session === "lecture" ? "issueLectureNo" : "issueSectionNo")}
            <select value={no} onChange={(e) => setNo(Number(e.target.value))} required>
              <option value={0} disabled>{t("issueNumberPh")}</option>
              {NUMBERS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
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
    </form>
  );
}
