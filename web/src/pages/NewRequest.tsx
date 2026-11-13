import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Icon, { IconName } from "../components/Icon";
import RequestForm from "../components/RequestForm";
import { Key, useI18n } from "../i18n";
import { supabase } from "../supabase";
import MyCourses from "./MyCourses";

type Kind = "question" | "absence" | "regrade";
const TYPES: { k: Kind; icon: IconName; label: Key; desc: Key }[] = [
  { k: "absence", icon: "absence", label: "kindAbsence", desc: "typeAbsenceDesc" },
  { k: "regrade", icon: "regrade", label: "kindRegrade", desc: "typeRegradeDesc" },
  { k: "question", icon: "question", label: "kindQuestion", desc: "typeQuestionDesc" },
];

/** New request in two steps: 1) what kind (three large cards), 2) that kind's short form.
 *  Absence / regrade need registered courses: the course picker shows here the first time (owner, 2026-11-13). */
export default function NewRequest() {
  const { kind } = useParams();
  const { t } = useI18n();
  const nav = useNavigate();
  const k = TYPES.find((x) => x.k === kind)?.k;
  const [hasCourses, setHasCourses] = useState<boolean | null>(null);

  useEffect(() => {
    if (k !== "absence" && k !== "regrade") return;
    supabase.from("student_courses").select("course_id", { count: "exact", head: true })
      .then(({ count, error }) => setHasCourses(error ? true : !!count));
  }, [k]);

  const sent = (id?: number) => nav(id ? `/thread/${id}` : "/requests", { replace: true, state: { sent: true } });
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
      {k === "question" ? <QuestionForm onSent={sent} />
        : hasCourses === null ? <div className="skeleton" style={{ height: 160 }} />
        : !hasCourses ? (
          <>
            <p className="notice">{t("pickCoursesFirst")}</p>
            <MyCourses embedded onSaved={() => setHasCourses(true)} />
          </>
        ) : <RequestForm kind={k} onSent={sent} />}
    </div>
  );
}

function QuestionForm({ onSent }: { onSent: (id?: number) => void }) {
  const { t } = useI18n();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return;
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
    </form>
  );
}
