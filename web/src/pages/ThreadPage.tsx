import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import { AbsenceDecisionBadge, StatusBadge, TypeTag } from "../components/Layout";
import { ISSUES, Issue } from "../components/CourseIssueForm";
import { EXAM_TYPES, ExamType } from "../components/ExamExcuseForm";
import SavedReplies from "../components/SavedReplies";
import ForwardSheet from "../components/ForwardSheet";
import { kindOf, NEW_KINDS } from "../kinds";
import type { Draft } from "../draft";
import { useAuth } from "../auth";
import { fmtTime, Key, TZ, useI18n } from "../i18n";
import { Message, myGroupCodes, supabase, Thread } from "../supabase";
import { markRead, subjectText } from "../threads";
import { usePoll } from "../usePoll";

interface AbsenceItem { course: string; session_type: "lecture" | "section" | "lab"; week: number }
interface CourseItem { course: string; exam_type: ExamType | null; exam_date: string | null; clash_group: number | null;
  issue: Issue | null; session_type: "lecture" | "section" | null; session_nos: number[] | null }

/** A request as a conversation (WhatsApp is the bar): sticky header, folded request details, day-grouped bubbles,
 *  sticky composer. Staff close or reopen (0016); staff mark "Done" and the student closes an answered thread (0047). Opening the thread marks it read. */
export default function ThreadPage() {
  const { id } = useParams();
  return <ThreadConversation key={id} id={id} />;
}

function ThreadConversation({ id }: { id: string | undefined }) {
  const { t, lang } = useI18n();
  const { session, profile } = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const [thread, setThread] = useState<Thread | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [absence, setAbsence] = useState<AbsenceItem[]>([]);
  const [regrade, setRegrade] = useState<string[]>([]);
  const [excuse, setExcuse] = useState<CourseItem[]>([]);
  const [issue, setIssue] = useState<CourseItem | null>(null);   // course problem (0028)
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [menu, setMenu] = useState(false);
  const [fwd, setFwd] = useState(false);          // forward sheet (0048)
  const [myGroups, setMyGroups] = useState<string[]>([]);
  const [involved, setInvolved] = useState(false);   // I reached this request as its coordinator (0018)
  const [toast, setToast] = useState(!!(loc.state as { sent?: boolean } | null)?.sent);
  const endRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);               // poll and send can overlap: only the newest load writes
  const seenCount = useRef(-1);
  const itemsFor = useRef<number | null>(null);   // which thread the details were read for        // mark read once per new message, outside any state updater
  const isStudent = profile?.role === "student";
  const examLabel = (k: ExamType) => t(EXAM_TYPES.find((e) => e.k === k)!.label);
  const shortDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short" });
  // exam excuse rows (0023) and clash cards (0024) both live in regrade_items
  const clashCards = [...excuse.filter((x) => x.clash_group).reduce((m, x) => m.set(x.clash_group!, [...(m.get(x.clash_group!) ?? []), x]), new Map<number, CourseItem[]>())]
    .sort((a, b) => a[0] - b[0]);
  const isAdmin = profile?.role === "admin";
  const me = session?.user.id;

  async function load() {
    const my = ++seq.current;
    const tid = Number(id);
    // the request's details never change after sending: read them once per thread, then poll only status + messages
    const firstLoad = itemsFor.current !== tid;
    const [th, m, ab, rg] = await Promise.all([
      supabase.from("threads").select("*, students(name, group_code)").eq("id", tid).maybeSingle(),
      supabase.from("messages").select("*").eq("thread_id", tid).order("created_at"),
      firstLoad ? supabase.from("absence_items").select("course, session_type, week").eq("thread_id", tid).order("week").order("course") : null,
      firstLoad ? supabase.from("regrade_items").select("course, exam_type, exam_date, clash_group, issue, session_type, session_nos").eq("thread_id", tid).order("clash_group").order("course").order("exam_date") : null,
    ]);
    if (my !== seq.current) return;
    if (th.error || m.error || ab?.error || rg?.error) return setState((s) => (s === "ok" ? s : "error"));
    if (!th.data) return setState("missing");
    const list = (m.data as Message[]) ?? [];
    setThread(th.data as Thread);
    if (list.length !== seenCount.current) { seenCount.current = list.length; markRead(tid); }
    setMsgs(list);
    if (ab && rg) {
      itemsFor.current = tid;
      setAbsence((ab.data as AbsenceItem[]) ?? []);
      const items = (rg.data as CourseItem[]) ?? [];
      setRegrade([...new Set(items.map((r) => r.course))]);
      setExcuse(items.filter((r) => r.exam_type && !r.issue));   // excuse rows and clash cards; clash cards are grouped below
      setIssue(items.find((r) => r.issue) ?? null);
    }
    setState("ok");
  }

  useEffect(() => { setState("loading"); setMsgs([]); seenCount.current = -1; load(); }, [id]);
  usePoll(load);
  useEffect(() => { if (!isStudent) myGroupCodes(profile?.staff_name).then(setMyGroups); }, [profile?.staff_name, isStudent]);
  useEffect(() => {          // own thread_staff rows only are readable (0018)
    setInvolved(false);
    if (isStudent || !profile?.staff_name) return;
    supabase.from("thread_staff").select("via").eq("thread_id", Number(id)).eq("staff_name", profile.staff_name)
      .then(({ data }) => setInvolved(!!data?.length));
  }, [id, profile?.staff_name, isStudent]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);
  useEffect(() => { if (toast) { const h = setTimeout(() => setToast(false), 4000); return () => clearTimeout(h); } }, [toast]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setErr("");
    const { error } = await supabase.from("messages").insert({ thread_id: Number(id), body: body.trim() });
    if (error) setErr(t("error"));
    else setBody("");
    await load();
    setBusy(false);
  }

  async function setStatus(status: Thread["status"]) {
    setMenu(false);
    if (status === "closed" && !window.confirm(t("confirmEnd"))) return;
    const { error } = await supabase.from("threads").update({ status }).eq("id", Number(id));
    if (error) setErr(t("error"));
    await load();
  }

  // 0047: staff "Done" / undo, student "Solved, thanks"; both run on the server, which checks who and when
  async function markDone(done: boolean) {
    const { error } = await supabase.rpc("mark_thread_done", { p_thread_id: Number(id), p_done: done });
    if (error) setErr(t("error"));
    await load();
  }
  // 0049: the student edits (same form, filled in; sending replaces this request) or deletes it, before any staff reply
  async function deleteMine() {
    if (!window.confirm(t("confirmDeleteMine"))) return;
    const { error } = await supabase.rpc("student_delete_thread", { p_thread_id: Number(id) });
    if (error) { setErr(t("error")); return load(); }
    nav("/requests", { replace: true });
  }
  function editMine() {
    if (!thread) return;
    const first = msgs.find((m) => !m.sender_role)?.body ?? "";
    const body = thread.kind === "support" && first.includes("\n\n") ? first.slice(first.indexOf("\n\n") + 2) : first;
    const byRow = new Map<string, { course: string; type: AbsenceItem["session_type"]; weeks: number[] }>();
    absence.forEach((a) => {
      const k = `${a.course}|${a.session_type}`;
      const r = byRow.get(k) ?? { course: a.course, type: a.session_type, weeks: [] };
      r.weeks.push(a.week);
      byRow.set(k, r);
    });
    const draft: Draft = {
      replaces: thread.id, body, subject: thread.kind ? undefined : thread.subject,
      absence: [...byRow.values()].map((r) => ({ ...r, weeks: r.weeks.sort((a, b) => a - b) })),
      courses: regrade,
      excuse: excuse.filter((x) => !x.clash_group).map((x) => ({ course: x.course, type: x.exam_type!, date: x.exam_date ?? "" })),
      reason: thread.excuse_reason ?? undefined,
      clash: clashCards.map(([, two]) => ({ a: two[0].course, b: two[1]?.course ?? "", type: two[0].exam_type!, date: two[0].exam_date ?? "" })),
      issue: issue ? { course: issue.course, issue: issue.issue!, session: (issue.session_type as "lecture" | "section") ?? undefined,
                       nos: issue.session_nos ?? undefined, exam: issue.exam_type ?? undefined } : undefined,
    };
    nav(`/new/${thread.kind ?? "question"}`, { state: { draft } });
  }

  async function studentClose() {
    if (!window.confirm(t("confirmSolved"))) return;
    const { error } = await supabase.rpc("student_close_thread", { p_thread_id: Number(id) });
    if (error) setErr(t("error"));
    await load();
  }

  // admin: any message (0017); staff: their own message only (0032); the server refuses everyone else
  async function deleteMessage(mid: number, own = false) {
    if (!window.confirm(t(own ? "confirmDeleteOwn" : "confirmDeleteMessage"))) return;
    const { data, error } = await supabase.from("messages").delete().eq("id", mid).select("id");
    if (error || !data?.length) setErr(t("error"));
    await load();
  }

  async function deleteThread() {
    setMenu(false);
    if (!window.confirm(t("confirmDeleteThread"))) return;
    const { data, error } = await supabase.from("threads").delete().eq("id", Number(id)).select("id");
    if (error || !data?.length) return setErr(t("error"));
    nav("/", { replace: true });
  }

  const backTo = isStudent ? "/requests" : "/";
  const back = <Link to={backTo} className="icon-btn" aria-label={t("back")}><Icon name="back" className="back-ico" /></Link>;
  if (state === "loading")
    return <div className="thread-page"><div className="skeleton" style={{ height: 56 }} /><div className="skeleton" style={{ height: 240 }} /></div>;
  if (state === "missing") return <div className="page"><div className="page-head">{back}</div><div className="empty"><b>{t("notFound")}</b></div></div>;
  if (state === "error" || !thread)
    return (
      <div className="page">
        <div className="page-head">{back}</div>
        <div className="error" role="alert">{t("error")}</div>
        <button className="btn primary" onClick={load}>{t("retry")}</button>
      </div>
    );

  const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
  const today = day(new Date().toISOString());
  const yest = day(new Date(Date.now() - 864e5).toISOString());
  const dayLabel = (iso: string) => {
    const d = day(iso);
    return d === today ? t("today") : d === yest ? t("yesterday")
      : new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", timeZone: TZ });
  };
  // 0030: every staff message says who wrote it and in which role; student messages say "student" to staff
  const FWD_ROLE: Record<string, Key> = { coordinator: "roleCoordinator", attendance: "roleAttendance", section: "roleSection" };
  const ROLE: Record<string, Key> ={ advisor: "roleAdvisor", coordinator: "roleCoordinator", attendance: "roleAttendance", section: "roleSection", admin: "roleAdmin" };
  const who = (m: Message) => m.sender_role
    ? <>{m.sender_name && <bdi dir="ltr">{m.sender_name}</bdi>}<span className="bubble-role">{t(ROLE[m.sender_role])}</span></>
    : t("student");
  // advisor / admin close and reopen; the involved coordinator may end it too (0030), not reopen
  const canManage = isAdmin || (!isStudent && myGroups.includes(thread.students?.group_code ?? ""));
  const canEnd = !isStudent && thread.status !== "closed" && (canManage || involved);
  const canDecideAbsence = canManage && thread.kind === "absence" && thread.status !== "closed"
    && thread.absence_decision === null && absence.length === 1;
  const title = isStudent ? subjectText(thread, lang) : (thread.students?.name ?? thread.student_id);

  return (
    <div className="thread-page">
      <header className="thread-head">
        {back}
        <div className="grow">
          <h2 dir="auto">{title}</h2>
          <div className="meta"><TypeTag kind={thread.kind} />{!isStudent && <span dir="auto">{thread.student_id}</span>}<StatusBadge status={thread.status} /></div>
        </div>
        {canManage && (thread.status === "closed" || isAdmin) && (
          <div className="menu-wrap">
            <button className="icon-btn" aria-label={t("options")} aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon name="more" /></button>
            {menu && (
              <div className="menu" role="menu">
                {thread.status === "closed" && <button role="menuitem" onClick={() => setStatus("open")}><Icon name="clock" size={18} />{t("reopen")}</button>}
                {isAdmin && <button role="menuitem" className="danger" onClick={deleteThread}><Icon name="trash" size={18} />{t("deleteThread")}</button>}
              </div>
            )}
          </div>
        )}
      </header>

      {(absence.length > 0 || regrade.length > 0) && (
        <details className="details" open>
          <summary><Icon name={kindOf(thread.kind).icon} size={18} />{t("details")}</summary>
          <ul className="detail-rows">
            {absence.map((a) => (
              <li key={`${a.course}|${a.session_type}|${a.week}`}><b dir="ltr">{a.course}</b>
                <span className="badge closed">{t(a.session_type === "section" ? "sectionType" : (a.session_type as Key))}</span><span className="badge closed num">{t("absenceWeek")} {a.week}</span></li>
            ))}
            {thread.kind === "exam_excuse" && thread.excuse_reason && (
              <li className="excuse-reason"><span>{t("excuseReasonLabel")}</span>
                <span className={`badge ${thread.excuse_reason === "medical" ? "late" : "closed"}`}>
                  <Icon name={thread.excuse_reason === "medical" ? "medical" : "note"} size={14} />{t(thread.excuse_reason === "medical" ? "reasonMedical" : "reasonOther")}</span>
                {thread.excuse_reason === "medical" && !isStudent && <span className="hint">{t("medicalReportCheck")}</span>}</li>
            )}
            {issue ? (
              <li className="issue-row"><b dir="ltr">{issue.course}</b>
                <span className="badge late"><Icon name={ISSUES.find((x) => x.k === issue.issue)!.icon} size={14} />{t(ISSUES.find((x) => x.k === issue.issue)!.label)}</span>
                {issue.session_type && <span className="badge closed num">{t(issue.session_type === "lecture" ? "lecture" : "sectionType")} <bdi>{issue.session_nos?.join("، ")}</bdi></span>}
                {issue.exam_type && <span className="badge closed">{examLabel(issue.exam_type)}</span>}</li>
            )
            : clashCards.length > 0 ? clashCards.map(([g, two]) => (
              // 0024: one block per clash card: number, exam type, date, then the two courses
              <li key={g} className="clash-pair">
                <span className="clash-card-head"><b>{t("clashN")} {g}</b>
                  {two[0].exam_type && <span className="badge closed">{examLabel(two[0].exam_type)}</span>}
                  {two[0].exam_date && <span className="badge closed num">{shortDate(two[0].exam_date)}</span>}</span>
                {two.map((x, i) => <span key={x.course} style={{ display: "contents" }}>{i > 0 && <span className="clash-link"><span className="clash-link-ico"><Icon name="clash" size={14} /></span>{t("clashSameTime")}</span>}<b><bdi>{x.course}</bdi></b></span>)}
              </li>
            ))
            : thread.kind === "exam_excuse" && excuse.length > 0 ? excuse.map((x) => (
              <li key={`${x.course}|${x.exam_type}`}><b dir="ltr">{x.course}</b>
                <span className="badge closed">{examLabel(x.exam_type!)}</span>
                {x.exam_date && <span className="badge closed num">{shortDate(x.exam_date)}</span>}</li>
            ))
            : thread.kind === "exam_clash" && regrade.length > 1
              ? <li className="clash-pair">{regrade.map((c, i) => <span key={c} style={{ display: "contents" }}>{i > 0 && <span className="clash-link"><span className="clash-link-ico"><Icon name="clash" size={14} /></span>{t("clashSameTime")}</span>}<b><bdi>{c}</bdi></b></span>)}</li>
              : regrade.map((c) => <li key={c}><b dir="ltr">{c}</b></li>)}
          </ul>
        </details>
      )}

      {thread.forwarded_to && (
        <p className="notice" role="note"><Icon name="forward" size={16} /> {isStudent ? t("forwardedStudent") : t("forwardedStaff")}{" "}
          <b><bdi dir="ltr">{thread.forwarded_to}</bdi></b> ({t(FWD_ROLE[thread.forwarded_via ?? "coordinator"])})
          {!isStudent && thread.forwarded_by && <> · {t("forwardedBy")} <bdi dir="ltr">{thread.forwarded_by}</bdi></>}</p>
      )}

      {thread.absence_decision ? (
        <section className="card stack">
          <div className="row between"><strong>{t("absenceDecision")}</strong><AbsenceDecisionBadge decision={thread.absence_decision} /></div>
          <p dir="auto">{thread.absence_decision_reason}</p>
        </section>
      ) : canDecideAbsence && <AbsenceDecisionForm key={thread.id} threadId={thread.id} onSaved={load} />}

      <div className="messages" aria-live="polite">
        {msgs.map((m, i) => {
          const mine = m.sender === me;
          const newDay = i === 0 || day(msgs[i - 1].created_at) !== day(m.created_at);
          return (
            <div key={m.id} style={{ display: "contents" }}>
              {newDay && <span className="day-sep">{dayLabel(m.created_at)}</span>}
              <div className={`bubble ${mine ? "mine" : "theirs"}`}>
                {!mine && <div className="bubble-who">{who(m)}</div>}
                <div dir="auto">{m.body}</div>
                <div className="bubble-meta">
                  {(isAdmin || (mine && !isStudent)) && <button type="button" className="bubble-del" onClick={() => deleteMessage(m.id, mine)} aria-label={t("deleteMessage")}><Icon name="trash" size={16} /></button>}
                  <time>{fmtTime(m.created_at, lang)}</time>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {err && <div className="error" role="alert">{err}</div>}
      {canManage && thread.status !== "closed" && (
        <div className="end-bar">
          <span className="hint">{t("forwardHint")}</span>
          <button type="button" className="btn ghost small" onClick={() => setFwd(true)}><Icon name="forward" size={18} />{t("forward")}</button>
        </div>
      )}
      {fwd && <ForwardSheet threadId={thread.id} course={absence[0]?.course ?? regrade[0] ?? issue?.course}
        onClose={() => setFwd(false)} onDone={() => { setFwd(false); load(); }} />}
      {canEnd && (
        <div className="end-bar">
          <span className="hint">{t(thread.done_at ? "doneNote" : thread.status === "answered" ? "markDoneHint" : "endChatHint")}</span>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {thread.done_at
              ? <button type="button" className="btn ghost small" onClick={() => markDone(false)}>{t("undoDone")}</button>
              : thread.status === "answered" && <button type="button" className="btn end-btn" onClick={() => markDone(true)}><Icon name="check" size={18} />{t("markDone")}</button>}
            <button type="button" className={thread.status === "answered" ? "btn ghost small" : "btn end-btn"} onClick={() => setStatus("closed")}>
              {thread.status !== "answered" && <Icon name="check" size={18} />}{t("endChat")}</button>
          </div>
        </div>
      )}
      {isStudent && thread.status !== "closed" && !msgs.some((m) => m.sender_role) && (
        <div className="end-bar">
          <span className="hint">{t("editHint")}</span>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {NEW_KINDS.some((x) => x.k === (thread.kind ?? "question")) &&
              <button type="button" className="btn ghost small" onClick={editMine}><Icon name="regrade" size={18} />{t("editRequest")}</button>}
            <button type="button" className="btn ghost small danger" onClick={deleteMine}><Icon name="trash" size={18} />{t("deleteRequest")}</button>
          </div>
        </div>
      )}
      {isStudent && thread.status === "answered" && (
        <div className="end-bar">
          <span className="hint">{t("solvedHint")}</span>
          <button type="button" className="btn end-btn" onClick={studentClose}><Icon name="check" size={18} />{t("solvedThanks")}</button>
        </div>
      )}
      {isStudent && thread.done_at && thread.status !== "closed" && (
        <p className="notice">{t("doneStudentNote")} <Link to="/new">{t("newRequest")}</Link></p>
      )}
      {thread.status === "closed" ? (
        <p className="closed-note notice">{!isStudent ? t("closedNote") : thread.closed_by === "Student" ? t("closedByYou") : t("closedByAdvisor")}
          {thread.closed_by && <> · {t("closedBy")}: <bdi dir="ltr">{thread.closed_by === "Student" ? t("student") : thread.closed_by}</bdi></>}</p>
      ) : (
        <form onSubmit={send} className="composer">
          {!isStudent && <SavedReplies draft={body} onPick={(x) => setBody((b) => (b.trim() ? `${b.trim()}
${x}` : x))} />}
          <textarea value={body} rows={1} maxLength={5000} onChange={(e) => setBody(e.target.value)} dir="auto"
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send(); }}
            placeholder={t("writeMessage")} aria-label={t("reply")} />
          <button className="send-btn" disabled={busy || !body.trim()} aria-label={t("send")}><Icon name="send" size={20} /></button>
        </form>
      )}
      {toast && <div className="toast" role="status" onClick={() => setToast(false)}>{t("sentOk")}</div>}
    </div>
  );
}

function AbsenceDecisionForm({ threadId, onSaved }: { threadId: number; onSaved: () => Promise<void> }) {
  const { t } = useI18n();
  const [decision, setDecision] = useState<"accepted" | "rejected" | "">("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy || !decision || !reason.trim() || !window.confirm(t("absenceDecisionConfirm"))) return;
    setBusy(true);
    setFailed(false);
    const { error } = await supabase.rpc("decide_absence", { p_thread_id: threadId, p_decision: decision, p_reason: reason.trim() });
    setFailed(!!error);
    await onSaved();
    setBusy(false);
  }

  return (
    <details className="details">
      <summary>{t("absenceDecision")}</summary>
      <form className="card stack" onSubmit={save}>
        <label>{t("absenceDecision")}
          <select value={decision} required onChange={(e) => {
            const value = e.target.value;
            setDecision(value === "accepted" || value === "rejected" ? value : "");
          }}>
            <option value="">—</option>
            <option value="accepted">{t("absenceAccepted")}</option>
            <option value="rejected">{t("absenceRejected")}</option>
          </select>
        </label>
        <label>{t("absenceDecisionReason")}
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} dir="auto" maxLength={500} required />
        </label>
        {failed && <div className="error" role="alert">{t("error")}</div>}
        <button className="btn primary" disabled={busy || !decision || !reason.trim()}>{t("absenceDecisionSave")}</button>
      </form>
    </details>
  );
}
