import { FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import type { Draft } from "../draft";
import Icon from "../components/Icon";
import { useConfirmSend } from "../components/ConfirmSend";
import ExamClashForm from "../components/ExamClashForm";
import CourseIssueForm from "../components/CourseIssueForm";
import ExamExcuseForm from "../components/ExamExcuseForm";
import RequestForm from "../components/RequestForm";
import SupportForm from "../components/SupportForm";
import { useI18n } from "../i18n";
import { NEW_KINDS as TYPES } from "../kinds";
import { supabase } from "../supabase";
import MyCourses from "./MyCourses";

/** New request in two steps: 1) what kind (three large cards), 2) that kind's short form.
 *  Absence / regrade need registered courses: the course picker shows here the first time (owner, 2026-11-13). */
export default function NewRequest() {
  const { kind } = useParams();
  const { t } = useI18n();
  const nav = useNavigate();
  const k = TYPES.find((x) => x.k === kind)?.k;
  const [hasCourses, setHasCourses] = useState<boolean | null>(null);

  useEffect(() => {
    if (!k || k === "question" || k === "support") return;
    supabase.from("student_courses").select("course_id", { count: "exact", head: true })
      .then(({ count, error }) => setHasCourses(error ? true : !!count));
  }, [k]);

  // editing (0049): the form opens with what the student sent; after the new request goes, the old one is deleted
  const draft = (useLocation().state as { draft?: Draft } | null)?.draft;
  const sent = async (id?: number) => {
    if (draft) await supabase.rpc("student_delete_thread", { p_thread_id: draft.replaces });   // refused once staff replied: then it stays
    nav(id ? `/thread/${id}` : "/requests", { replace: true, state: { sent: true } });
  };
  const back = <Link to={k ? "/new" : "/"} className="icon-btn" aria-label={t("back")}><Icon name="back" className="back-ico" /></Link>;

  if (!k)
    return (
      <div className="page">
        <div className="page-head">{back}<h1>{t("newRequest")}</h1></div>
        <p className="muted">{t("chooseType")}</p>
        <div className="type-cards">
          {TYPES.map((x) => (
            <button key={x.k} className={`type-card ${x.k}`} onClick={() => nav(`/new/${x.k}`)}>
              <span className="ico"><Icon name={x.icon} size={26} /></span>
              <div className="grow"><b>{t(x.label)}</b><span>{t(x.desc)}</span></div>
              <Icon name="chevron" size={18} className="chev" />
            </button>
          ))}
        </div>
      </div>
    );

  const label = TYPES.find((x) => x.k === k)!.label;
  return (
    <div className="page">
      <div className="page-head">{back}<h1>{t(label)}</h1></div>
      {draft && <p className="notice" role="note"><Icon name="regrade" size={16} /> {t("editingNote")}</p>}
      {k === "question" ? <QuestionForm onSent={sent} initial={draft} />
        : k === "support" ? <SupportForm onSent={sent} initial={draft} />
        : hasCourses === null ? <div className="skeleton" style={{ height: 160 }} />
        : !hasCourses ? (
          <>
            <p className="notice">{t("pickCoursesFirst")}</p>
            <MyCourses embedded onSaved={() => setHasCourses(true)} />
          </>
        ) : k === "exam_excuse" ? <ExamExcuseForm onSent={sent} initial={draft} />
        : k === "exam_clash" ? <ExamClashForm onSent={sent} initial={draft} />
        : k === "course_issue" ? <CourseIssueForm onSent={sent} initial={draft} /> : <RequestForm kind={k} onSent={sent} initial={draft} />}
    </div>
  );
}

function QuestionForm({ onSent, initial }: { onSent: (id?: number) => void; initial?: Draft }) {
  const { t } = useI18n();
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmSend, confirmSheet] = useConfirmSend();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return;
    if (!(await confirmSend({ lines: [[subject.trim()]], body: body.trim() }))) return;
    setBusy(true);
    setErr("");
    // one transaction on the server (0006_start_thread): thread and first message, or neither
    const { data, error } = await supabase.rpc("start_thread", { p_subject: subject.trim(), p_body: body.trim() });
    setBusy(false);
    if (error) return setErr(t("error"));          // keep what the student typed
    onSent(typeof data === "number" ? data : undefined);
  }
  return (
    <form onSubmit={submit} className="stack">
      <label>{t("subject")}<input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} required dir="auto" /></label>
      <label>{t("message")}<textarea value={body} maxLength={5000} rows={6} onChange={(e) => setBody(e.target.value)} required dir="auto" /></label>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="sticky-actions"><button className="btn primary lg block" disabled={busy}><Icon name="send" />{t("sendRequest")}</button></div>
      {confirmSheet}
    </form>
  );
}
